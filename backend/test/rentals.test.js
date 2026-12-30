import assert from 'node:assert/strict'
import { test } from 'node:test'
import { start } from './helpers.js'

// Every test here moves the clock, so each one has its own server.
const world = (name, run, options) => test(name, async () => {
  const t = await start()
  try {
    const team = await t.admin()
    const user = await t.signUp()
    const order = await t.rent(user, team, options)
    // Sessions last 30 days and these tests cover months.
    t.db.exec("UPDATE sessions SET expires_at = '2099-01-01'")
    await run({ t, team, user, order, item: order.items[0], slots: async () => (await t.guest.get('/delivery-slots')).data })
  } finally { t.stop() }
})
const bills = async (user, kind) => (await user.account()).bills.filter((b) => b.kind === kind)
const total = (list) => list.reduce((s, b) => s + b.amount, 0)

world('rent is billed each month, once, and autopay pays it', async ({ t, user }) => {
  t.addDays(30) // 9 February: still covered by the first payment
  assert.equal((await bills(user, 'Monthly rent')).length, 0)
  t.addDays(1)
  t.daily(); t.daily()
  let [bill, ...rest] = await bills(user, 'Monthly rent')
  assert.deepEqual([rest.length, bill.amount, bill.status, bill.dueOn], [0, 766, 'Due', '2027-02-10'])
  await user.patch('/me', { autopay: true })
  t.addDays(59) // 10 April: two more months, even though nobody visited in between
  const all = await bills(user, 'Monthly rent')
  assert.deepEqual(all.map((b) => [b.dueOn, b.status, b.method]), [['2027-04-10', 'Paid', 'Autopay'], ['2027-03-10', 'Paid', 'Autopay'], ['2027-02-10', 'Due', null]])
  assert.equal(all[2].overdue, true)
})

world('leaving early costs one month’s rent and gives back unused rent and the deposit', async ({ t, team, user, item, slots }) => {
  t.addDays(4)
  const day = (await slots())[2] // 19 January; paid up to 10 February
  const ask = { items: [item.id], date: day.date, slot: day.slots[0].name, reason: 'done' }
  assert.equal(day.date, '2027-01-19')
  const quote = (await user.post('/returns/quote', ask)).data
  // 22 of 31 days unused: 649 * 22 / 31 = 461, + GST 83. Fee 649. Deposit 649.
  assert.deepEqual(quote.items[0].lines.map((l) => l.amount), [-544, 649, -649])
  assert.equal(quote.total, -544)
  assert.equal((await user.post('/returns/quote', { ...ask, reason: 'job' })).data.total, -544 - 649)
  assert.equal((await user.post('/returns', { ...ask, date: '2027-01-15' })).status, 400)
  assert.equal((await user.post('/returns', ask)).status, 201)
  const left = t.stock('oak-bed')
  t.addDays(10) // the crew comes 5 days late: the bill doesn't change
  assert.equal((await team.post(`/admin/items/${item.id}/collect`, {})).status, 200)
  assert.equal((await team.post(`/admin/items/${item.id}/collect`, {})).status, 409)
  const [final] = await bills(user, 'Final bill')
  assert.deepEqual([final.amount, final.status], [quote.total, 'Refunded'])
  assert.equal(t.stock('oak-bed'), left + 1)
  assert.equal((await user.account()).orders[0].status, 'Closed')
}, { deposit: true })

world('the job-move fee is dropped only when the team has seen proof', async ({ team, user, item, slots }) => {
  const day = (await slots())[0]
  await user.post('/returns', { items: [item.id], date: day.date, slot: day.slots[0].name, reason: 'job' })
  await team.post(`/admin/items/${item.id}/collect`, { proofSeen: false })
  assert.ok((await bills(user, 'Final bill'))[0].lines.some((l) => l.amount === 649))
})

world('postponing a pickup keeps rent running to the new date, and only to it', async ({ t, team, user, item, slots }) => {
  t.addDays(27) // 6 February; paid up to 10 February
  let days = await slots()
  const first = days.find((d) => d.date === '2027-02-12')
  await user.post('/returns', { items: [item.id], date: first.date, slot: first.slots[0].name, reason: 'done' })
  t.addDays(4) // 10 February: only two days are billed
  const [short] = await bills(user, 'Monthly rent')
  assert.equal(short.amount, 46 + 8) // 649 * 2 / 28, + GST
  days = await slots()
  const later = days.find((d) => d.date === '2027-02-20')
  const quote = (await user.post('/returns/quote', { items: [item.id], date: later.date, reason: 'done' })).data
  assert.equal(quote.items[0].lines[0].amount, 185 + 33) // 8 more days
  await user.post('/returns', { items: [item.id], date: later.date, slot: later.slots[0].name, reason: 'done' })
  t.addDays(12) // 22 February
  await team.post(`/admin/items/${item.id}/collect`, {})
  assert.equal(total(await bills(user, 'Monthly rent')), 54 + 218)
  assert.deepEqual((await bills(user, 'Final bill'))[0].lines.map((l) => l.amount), [649])
})

world('returning one piece leaves the other running', async ({ t, team, user, order, slots }) => {
  const [bed, desk] = order.items
  const day = (await slots())[0]
  await user.post('/returns', { items: [desk.id], date: day.date, slot: day.slots[0].name, reason: 'done' })
  t.addDays(3)
  await team.post(`/admin/items/${desk.id}/collect`, { damage: 200, damageNote: 'Deep scratch on the top' })
  t.addDays(30)
  const account = await user.account()
  assert.deepEqual([account.orders[0].status, ...account.orders[0].items.map((i) => i.status)], ['Active', 'Active', 'Returned'])
  assert.deepEqual((await bills(user, 'Monthly rent')).map((b) => b.lines.length), [2]) // the bed and GST
  assert.ok((await bills(user, 'Final bill'))[0].lines.some((l) => l.label.includes('Deep scratch') && l.amount === 200))
  assert.equal(account.orders[0].items[0].id, bed.id)
}, { items: [{ id: 'oak-bed', months: 12 }, { id: 'walnut-desk', months: 6 }] })

world('a refund settles unpaid bills first, so unpaid rent is never paid out', async ({ t, team, user, item, slots }) => {
  t.addDays(31)
  assert.equal((await bills(user, 'Monthly rent'))[0].status, 'Due') // 766 unpaid
  const day = (await slots())[0]
  await user.post('/returns', { items: [item.id], date: day.date, slot: day.slots[0].name, reason: 'job' })
  t.addDays(3)
  await team.post(`/admin/items/${item.id}/collect`, { proofSeen: true })
  const account = await user.account()
  const unused = Math.round((649 * 25) / 28)
  const back = unused + Math.round(unused * 0.18) + 649
  assert.deepEqual([account.bills.find((b) => b.kind === 'Monthly rent').status, account.credit], ['Paid', 0])
  assert.equal(account.bills.find((b) => b.kind === 'Final bill').amount, -(back - 766))
}, { deposit: true })

world('renewing changes the rent only from the new term, and only at the price agreed', async ({ t, team, user, item }) => {
  await team.patch('/admin/products/oak-bed', { rent: 700 })
  const options = (await user.get(`/rentals/${item.id}/renewals`)).data
  const year = options.find((o) => o.months === 12)
  assert.deepEqual([year.from, year.endsOn, year.rent], ['2027-04-10', '2028-04-10', 700])
  assert.equal((await user.post(`/rentals/${item.id}/renew`, { months: 12, rent: 1 })).status, 409)
  assert.equal((await user.post(`/rentals/${item.id}/renew`, { months: 12, rent: 700 })).status, 200)
  assert.equal((await user.post(`/rentals/${item.id}/renew`, { months: 12, rent: 700 })).status, 409)
  t.addDays(90)
  const rents = (await bills(user, 'Monthly rent')).map((b) => b.lines[0].amount)
  assert.deepEqual(rents, [700, 941, 941]) // 649 x 1.45 for the old 3-month term
}, { items: [{ id: 'oak-bed', months: 3 }] })

world('after the term, rent stays the same month by month and leaving is free', async ({ t, user, item, slots }) => {
  t.addDays(100) // 20 April, the term ended on 10 April
  assert.equal((await bills(user, 'Monthly rent'))[0].lines[0].amount, 941)
  const day = (await slots())[0]
  const quote = (await user.post('/returns/quote', { items: [item.id], date: day.date, reason: 'done' })).data
  assert.ok(quote.items[0].lines.every((l) => !l.label.includes('Early')))
}, { items: [{ id: 'oak-bed', months: 3 }] })

world('a pickup can be cancelled before its day', async ({ t, user, item, slots }) => {
  const day = (await slots())[0]
  const book = { items: [item.id], date: day.date, slot: day.slots[0].name, reason: 'done' }
  await user.post('/returns', book)
  assert.equal((await user.post('/returns/cancel', { items: [item.id] })).status, 200)
  assert.equal((await user.account()).orders[0].items[0].status, 'Active')
  await user.post('/returns', { ...book })
  t.addDays(3)
  assert.equal((await user.post('/returns/cancel', { items: [item.id] })).status, 409)
})

world('nobody can touch someone else’s rental', async ({ t, user, item, order, slots }) => {
  const other = await t.signUp()
  const day = (await slots())[0]
  assert.equal((await other.post('/returns', { items: [item.id], date: day.date, slot: day.slots[0].name, reason: 'done' })).status, 404)
  assert.equal((await other.get(`/rentals/${item.id}/renewals`)).status, 404)
  assert.equal((await other.post('/tickets', { kind: 'Repair', item: item.id, detail: 'It is broken' })).status, 404)
  assert.equal((await other.post('/tickets', { kind: 'Move', order: order.number, address: 'Somewhere else 12', pin: '560038', date: day.date, slot: day.slots[0].name })).status, 404)
  const { data: ticket } = await user.post('/tickets', { kind: 'Question', detail: 'When is my next bill?' })
  assert.equal((await other.post(`/tickets/${ticket.number}/messages`, { body: 'Let me in' })).status, 404)
})

world('a slow appliance repair earns credit, and the credit pays the next bill', async ({ t, team, user, item }) => {
  const { data: ticket } = await user.post('/tickets', { kind: 'Repair', item: item.id, detail: 'The fridge is not cooling' })
  assert.deepEqual([ticket.owner, ticket.status, Date.parse(ticket.dueAt) - t.clock.at], ['Asha Team', 'Open', 48 * 36e5])
  assert.equal((await user.post('/tickets', { kind: 'Repair', item: item.id, detail: 'Still not cooling' })).status, 409)
  await team.post(`/admin/tickets/${ticket.number}/messages`, { body: 'A technician is on the way.' })
  t.addDays(5) // three days past the deadline
  assert.equal((await user.account()).tickets[0].overdue, true)
  await team.post(`/admin/tickets/${ticket.number}/resolve`, { body: 'New compressor fitted.' })
  let account = await user.account()
  assert.equal(account.credit, Math.round((648 / 30) * 3)) // 549 + GST = 648
  assert.deepEqual(account.tickets[0].messages.map((m) => m.fromTeam), [false, true, true])
  assert.equal((await user.post(`/tickets/${ticket.number}/messages`, { body: 'Thank you!' })).status, 409)
  t.addDays(26)
  account = await user.account()
  assert.deepEqual([account.credit, account.bills[0].amount], [0, 648 - 65])
}, { items: [{ id: 'fridge', months: 12 }] })

world('one free move a year, and the address changes when it is done', async ({ t, team, user, order, slots }) => {
  const day = (await slots())[1]
  const move = { kind: 'Move', order: order.number, address: '7 New Lane, Indiranagar', pin: '560038', date: day.date, slot: day.slots[1].name }
  assert.equal((await user.post('/tickets', { ...move, pin: '400001' })).status, 400)
  const { data: ticket } = await user.post('/tickets', move)
  await team.post(`/admin/tickets/${ticket.number}/resolve`, { body: 'Moved and refitted.' })
  assert.equal((await user.account()).orders[0].pin, '560038')
  assert.equal((await user.post('/tickets', move)).status, 409)
  t.addDays(366)
  const later = (await slots())[1]
  assert.equal((await user.post('/tickets', { ...move, date: later.date })).status, 201)
})

world('a bill can be disputed, once at a time', async ({ user }) => {
  const [bill] = (await user.account()).bills
  const ask = { kind: 'Dispute', bill: bill.number, detail: 'This amount looks wrong' }
  assert.equal((await user.post('/tickets', ask)).data.bill, bill.number)
  assert.equal((await user.post('/tickets', ask)).status, 409)
  assert.equal((await user.post('/tickets', { kind: 'constructor', detail: 'Something odd' })).status, 400)
})

test('a late delivery earns ₹500 a day', async () => {
  const t = await start()
  const team = await t.admin()
  const user = await t.signUp()
  const days = (await t.guest.get('/delivery-slots')).data
  const { data: order } = await user.post('/orders', await t.orderBody({ deliveryDate: days[0].date }))
  await user.post('/me/id-check', { type: 'Passport', last4: '1234', name: 'Test Person' })
  await team.post(`/admin/id-checks/${(await team.get('/admin')).data.idChecks[0].id}`, { approve: true })
  await user.post(`/bills/${(await user.account()).bills[0].number}/pay`, { method: 'UPI' })
  t.addDays(5) // two days after the slot
  await team.post(`/admin/orders/${order.number}/delivered`)
  assert.equal((await user.account()).credit, 1000)
  t.stop()
})
