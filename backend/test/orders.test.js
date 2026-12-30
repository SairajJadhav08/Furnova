import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { start } from './helpers.js'

let t, team
before(async () => { t = await start(); team = await t.admin() })
after(() => t.stop())
const verify = async (user, extra = {}) => {
  await user.post('/me/id-check', { type: 'PAN', last4: '234f', name: 'Test Person' })
  const check = (await team.get('/admin')).data.idChecks.find((c) => c.status === 'Pending')
  return team.post(`/admin/id-checks/${check.id}`, { approve: true, ...extra })
}

test('ordering needs an account', async () => {
  assert.equal((await t.guest.post('/orders', await t.orderBody())).status, 401)
})

test('order is saved, stock drops, price comes from the server, and the cart empties', async () => {
  const user = await t.signUp()
  await user.put('/me/saved', { list: [{ id: 'oak-bed', months: 12 }], wishlist: [], coupon: '' })
  const left = t.stock('oak-bed')
  const res = await user.post('/orders', await t.orderBody({ rent: 1, monthly: 1 }))
  assert.equal(res.status, 201)
  assert.match(res.data.number, /^FN-[A-Z2-9]{8}$/)
  assert.deepEqual([res.data.status, res.data.monthly], ['Requested', 766])
  assert.equal(t.stock('oak-bed'), left - 1)
  const account = await user.account()
  assert.equal(account.addresses.length, 1)
  assert.equal((await user.get('/me/saved')).data.list.length, 0)
})

test('sending the same order twice makes one order', async () => {
  const user = await t.signUp()
  const body = await t.orderBody({ items: [{ id: 'tv', months: 12 }] })
  const [a, b] = await Promise.all([user.post('/orders', body), user.post('/orders', body)])
  assert.equal(a.data.number, b.data.number)
  assert.deepEqual([a.status, b.status].sort(), [200, 201])
  assert.equal(t.stock('tv'), 4)
  assert.equal((await (await t.signUp()).post('/orders', body)).status, 409)
})

test('bad details are refused with a message per field', async () => {
  const user = await t.signUp()
  const res = await user.post('/orders', await t.orderBody({ name: '', phone: '12345', address: 'a', pin: '400001', deliveryDate: '2020-01-01', slot: 'midnight' }))
  assert.deepEqual(Object.keys(res.data.fields).sort(), ['address', 'deliveryDate', 'name', 'phone', 'pin', 'slot'])
  for (const items of [[], [{ id: 'oak-bed', months: 5 }], [{ id: 'fridge', months: 3 }, { id: 'fridge', months: 3 }]]) {
    assert.equal((await user.post('/orders', await t.orderBody({ items }))).status, 400)
  }
})

test('the last unit goes to one customer, and a failed order changes nothing', async () => {
  const user = await t.signUp()
  t.db.prepare("UPDATE products SET stock = 1 WHERE id = 'bookshelf'").run()
  const washers = t.stock('washer')
  const items = [{ id: 'washer', months: 12 }, { id: 'bookshelf', months: 12 }]
  const bodies = [await t.orderBody({ items }), await t.orderBody({ items })]
  const results = await Promise.all(bodies.map((b) => user.post('/orders', b)))
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
  assert.equal(t.stock('bookshelf'), 0)
  assert.equal(t.stock('washer'), washers - 1)
})

test('a slot closes when every crew is booked', async () => {
  const user = await t.signUp()
  const days = (await t.guest.get('/delivery-slots')).data
  t.db.prepare("UPDATE products SET stock = 50 WHERE id = 'shell-chair'").run()
  const at = { deliveryDate: days[13].date, slot: days[13].slots[2].name, items: [{ id: 'shell-chair', months: 3 }] }
  const codes = []
  for (let i = 0; i < 5; i++) codes.push((await user.post('/orders', await t.orderBody(at))).status)
  assert.equal(codes.at(-1), 409)
  assert.equal((await t.guest.get('/delivery-slots')).data[13].slots[2].open, false)
})

test('ID check, payment, delivery and door check, with one piece sent back', async () => {
  const user = await t.signUp()
  const items = [{ id: 'green-sofa', months: 12 }, { id: 'console', months: 6 }]
  const { data: order } = await user.post('/orders', await t.orderBody({ items, coupon: 'FIRST15' }))
  assert.equal((await user.account()).bills.length, 0) // no money before the ID check

  await user.post('/me/id-check', { type: 'PAN', last4: '234F', name: 'Test Person' })
  assert.equal((await user.post('/me/id-check', { type: 'PAN', last4: '234F', name: 'Test Person' })).status, 409)
  const pending = async () => (await team.get('/admin')).data.idChecks.find((c) => c.status === 'Pending')
  assert.equal((await team.post(`/admin/id-checks/${(await pending()).id}`, { approve: false })).status, 400) // needs a reason
  await team.post(`/admin/id-checks/${(await pending()).id}`, { approve: false, reason: 'The name is different' })
  assert.equal((await user.account()).user.idCheck.reason, 'The name is different')
  await user.post('/me/id-check', { type: 'PAN', last4: '234F', name: 'Right Name' }) // corrected
  await team.post(`/admin/id-checks/${(await pending()).id}`, { approve: true, deposit: true })

  let account = await user.account()
  const [bill] = account.bills
  // rent 599 + 359, 15% off = 144, GST on 814, deposit = one month's rent
  assert.deepEqual([bill.kind, bill.status, bill.amount], ['First payment', 'Due', 958 - 144 + 147 + 958])
  assert.equal(bill.lines.reduce((s, l) => s + l.amount, 0), bill.amount)
  assert.equal((await team.post(`/admin/orders/${order.number}/delivered`)).status, 409) // not paid yet
  assert.equal((await user.post(`/bills/${bill.number}/pay`, { method: 'Cash' })).status, 400)
  assert.equal((await (await t.signUp()).post(`/bills/${bill.number}/pay`, { method: 'UPI' })).status, 404)
  const paid = (await user.post(`/bills/${bill.number}/pay`, { method: 'UPI' })).data
  assert.match(paid.reference, /^TEST-/)
  assert.equal((await user.post(`/bills/${bill.number}/pay`, { method: 'Card' })).data.reference, paid.reference) // paying twice changes nothing

  await team.post(`/admin/orders/${order.number}/delivered`)
  account = await user.account()
  const [sofa, unit] = account.orders[0].items
  assert.equal((await user.post(`/orders/${order.number}/inspect`, { decisions: { [sofa.id]: 'accept' } })).status, 400) // every piece needs an answer
  const stock = t.stock('console')
  await user.post(`/orders/${order.number}/inspect`, { decisions: { [sofa.id]: 'accept', [unit.id]: 'reject' } })
  account = await user.account()
  const [a, b] = account.orders[0].items
  assert.deepEqual([a.status, a.startsOn, a.endsOn, a.paidThrough, b.status], ['Active', '2027-01-10', '2028-01-10', '2027-02-10', 'Rejected'])
  assert.equal(t.stock('console'), stock + 1)
  // console: 359 minus its 54 share of the discount = 305, + GST 55, + deposit 359
  assert.deepEqual([account.bills[0].kind, account.bills[0].amount, account.bills[0].status], ['Refund', -(305 + 55 + 359), 'Refunded'])
})

test('a verified customer can pay straight away', async () => {
  const user = await t.signUp()
  await verify(user)
  const { data } = await user.post('/orders', await t.orderBody({ items: [{ id: 'bedside', months: 12 }] }))
  assert.deepEqual([data.status, data.deposit], ['To pay', 0])
})

test('cancelling returns stock once and refunds a paid order in full', async () => {
  const user = await t.signUp()
  const left = t.stock('rust-sofa')
  const { data: order } = await user.post('/orders', await t.orderBody({ items: [{ id: 'rust-sofa', months: 6 }] }))
  assert.equal((await (await t.signUp()).post(`/orders/${order.number}/cancel`)).status, 404)
  await verify(user, { deposit: true })
  const [bill] = (await user.account()).bills
  await user.post(`/bills/${bill.number}/pay`, { method: 'Card' })
  assert.equal((await user.post(`/orders/${order.number}/cancel`)).status, 200)
  assert.equal((await user.post(`/orders/${order.number}/cancel`)).status, 409)
  const account = await user.account()
  assert.equal(account.orders[0].status, 'Cancelled')
  assert.equal(account.bills[0].amount, -bill.amount)
  assert.equal(t.stock('rust-sofa'), left)
})

test('an unpaid order lets go of its furniture when the delivery day comes', async () => {
  const s = await start()
  const user = await s.signUp()
  const days = (await s.guest.get('/delivery-slots')).data
  const { data } = await user.post('/orders', await s.orderBody({ deliveryDate: days[0].date }))
  assert.equal(data.payBy, '2027-01-12')
  s.addDays(2)
  assert.equal((await user.account()).orders[0].status, 'Requested')
  s.addDays(1)
  assert.equal((await user.account()).orders[0].status, 'Expired')
  assert.equal(s.stock('oak-bed'), 5)
  s.stop()
})

test('condition photos: only the renter and the team see them, and the record locks after delivery', async () => {
  const user = await t.signUp()
  const { data: order } = await user.post('/orders', await t.orderBody({ items: [{ id: 'yellow-chair', months: 3 }] }))
  const item = order.items[0].id
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(50)])
  const upload = (who, data) => t.call('POST', `/admin/items/${item}/photos?note=${encodeURIComponent('Small scratch')}`, data, { token: who.token, headers: { 'Content-Type': 'image/png' } })
  assert.equal((await upload(user, png)).status, 403)
  assert.equal((await upload(team, Buffer.from('<svg onload=alert(1)>'))).status, 400)
  assert.equal((await upload(team, png)).status, 201)
  const [photo] = (await user.account()).orders[0].items[0].photos
  assert.equal(photo.note, 'Small scratch')
  const seen = await user.get(`/photos/${photo.id}`)
  assert.deepEqual([seen.status, seen.headers.get('content-type'), seen.data.equals(png)], [200, 'image/png', true])
  assert.equal((await (await t.signUp()).get(`/photos/${photo.id}`)).status, 404)
  assert.equal((await t.guest.get(`/photos/${photo.id}`)).status, 401)
  t.db.prepare("UPDATE order_items SET status = 'Active' WHERE id = ?").run(item)
  assert.equal((await team.del(`/admin/photos/${photo.id}`)).status, 409)
})

test('the team can change rent and stock, within limits', async () => {
  assert.equal((await team.patch('/admin/products/ac', { rent: 1300, stock: 2 })).status, 200)
  assert.deepEqual([(await t.guest.get('/products/ac')).data.rent, t.stock('ac')], [1300, 2])
  assert.deepEqual(Object.keys((await team.patch('/admin/products/ac', { rent: -5, stock: 1.5, grade: 'Bad' })).data.fields).sort(), ['grade', 'rent', 'stock'])
  assert.equal((await (await t.signUp()).patch('/admin/products/ac', { rent: 1 })).status, 403)
})
