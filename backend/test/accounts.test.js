import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, test } from 'node:test'
import { createSms } from '../sms.js'
import { Problem } from '../util.js'
import { TEAM_PHONE, start } from './helpers.js'

let t
before(async () => { t = await start() })
after(() => t.stop())
const wrongFor = (code) => (code === '000000' ? '111111' : '000000')

test('a new customer: number, code, then name and email', async () => {
  const phone = '9811111111'
  assert.deepEqual((await t.guest.post('/auth/code', { phone })).data, { resendIn: 30, minutes: 5 })
  const text = t.texts.at(-1)
  assert.match(text.body, /^\d{6} is your Furnova code/)
  const { status, data } = await t.guest.post('/auth/verify', { phone, code: text.code })
  assert.deepEqual([status, data.user.phone, data.user.complete], [200, phone, false])
  const user = t.as(data.token)
  assert.equal((await user.post('/orders', await t.orderBody())).status, 403) // no order before the name and email
  assert.deepEqual(Object.keys((await user.patch('/me', { name: '', email: 'x' })).data.fields).sort(), ['email', 'name'])
  const me = (await user.patch('/me', { name: 'Mira Rao', email: 'Mira@Example.com' })).data
  assert.deepEqual([me.name, me.email, me.complete, me.isAdmin], ['Mira Rao', 'mira@example.com', true, false])
})

test('a returning customer gets the same account and isn’t asked again', async () => {
  const first = await t.signUp('Dev Nair', '9822222222')
  await first.post('/auth/logout')
  assert.equal((await first.get('/me')).status, 401)
  t.clock.at += 31_000
  const me = (await (await t.signIn('9822222222')).get('/me')).data
  assert.deepEqual([me.name, me.complete], ['Dev Nair', true])
  assert.equal(t.db.prepare("SELECT COUNT(*) AS n FROM users WHERE phone = '9822222222'").get().n, 1)
})

test('the code never appears in an answer, and is not stored as it is', async () => {
  const phone = '9833333333'
  const res = await t.guest.post('/auth/code', { phone })
  const { code } = t.texts.at(-1)
  assert.ok(!JSON.stringify(res.data).includes(code))
  assert.ok(!t.db.prepare('SELECT code_hash FROM codes WHERE phone = ?').get(phone).code_hash.includes(code))
  const user = t.as((await t.guest.post('/auth/verify', { phone, code })).data.token)
  assert.equal((await user.get('/me')).status, 200)
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE token_hash = ?').get(user.token).n, 0)
})

test('a code works once, and only for its own number', async () => {
  const phone = '9844444444'
  await t.guest.post('/auth/code', { phone })
  const { code } = t.texts.at(-1)
  assert.equal((await t.guest.post('/auth/verify', { phone: '9844444445', code })).status, 400)
  assert.equal((await t.guest.post('/auth/verify', { phone, code })).status, 200)
  assert.equal((await t.guest.post('/auth/verify', { phone, code })).status, 400)
})

test('five wrong codes block the right one too, until a new code is sent', async () => {
  const phone = '9855555555'
  await t.guest.post('/auth/code', { phone })
  const { code } = t.texts.at(-1)
  for (let i = 0; i < 5; i++) assert.equal((await t.guest.post('/auth/verify', { phone, code: wrongFor(code) })).status, 400)
  assert.equal((await t.guest.post('/auth/verify', { phone, code })).status, 429)
  t.clock.at += 31_000
  await t.guest.post('/auth/code', { phone })
  assert.equal((await t.guest.post('/auth/verify', { phone, code: t.lastCode(phone) })).status, 200)
})

test('a code stops working after five minutes, and when a newer one is sent', async () => {
  const phone = '9866666666'
  await t.guest.post('/auth/code', { phone })
  const old = t.lastCode(phone)
  t.clock.at += 31_000
  await t.guest.post('/auth/code', { phone })
  const fresh = t.lastCode(phone)
  if (old !== fresh) assert.equal((await t.guest.post('/auth/verify', { phone, code: old })).status, 400)
  t.clock.at += 5 * 60_000 + 1000
  assert.match((await t.guest.post('/auth/verify', { phone, code: fresh })).data.error, /expired/)
})

test('codes can’t be used to flood someone’s phone', async () => {
  const phone = '9877777777'
  const ask = async () => (await t.guest.post('/auth/code', { phone })).status
  assert.equal(await ask(), 200)
  assert.equal(await ask(), 429) // too soon
  for (let i = 0; i < 4; i++) { t.clock.at += 31_000; assert.equal(await ask(), 200) }
  t.clock.at += 31_000
  assert.equal(await ask(), 429) // five in an hour
  assert.equal(t.texts.filter((m) => m.phone === phone).length, 5)
  t.clock.at += 3600_000
  assert.equal(await ask(), 200)
})

test('only Indian mobile numbers', async () => {
  for (const phone of ['12345', '1234567890', '+15551234567', '98765432101']) {
    assert.ok((await t.guest.post('/auth/code', { phone })).data.fields.phone)
  }
})

test('when the text can’t be sent, the customer is told and the code is dropped', async () => {
  const s = await start({ sms: async () => { throw new Error('provider is down') } })
  const quiet = console.error
  console.error = () => {}
  const res = await s.guest.post('/auth/code', { phone: '9811111111' })
  console.error = quiet
  assert.equal(res.status, 502)
  assert.ok(!res.data.error.includes('provider'))
  assert.equal(s.db.prepare('SELECT COUNT(*) AS n FROM codes').get().n, 0)
  s.stop()
})

test('the phone app is asked correctly, and the live server never prints a code', async () => {
  // A stand-in for the app, answering over real HTTP
  const asked = []
  const app = createServer(async (req, res) => {
    let body = ''
    for await (const part of req) body += part
    asked.push({ method: req.method, url: req.url, type: req.headers['content-type'], body: JSON.parse(body) })
    res.writeHead(req.headers.authorization === `Basic ${Buffer.from('ME:secret').toString('base64')}` ? 202 : 401).end('{}')
  }).listen(0, '127.0.0.1')
  await new Promise((r) => app.once('listening', r))
  const url = `http://127.0.0.1:${app.address().port}/message`
  await createSms({ gateway: { user: 'ME', password: 'secret', url }, onRender: true })('9811111111', '123456 is your code', { minutes: 5 })
  assert.deepEqual(asked, [{ method: 'POST', url: '/message', type: 'application/json', body: { textMessage: { text: '123456 is your code' }, phoneNumbers: ['+919811111111'], ttl: 300, priority: 100 } }])
  await assert.rejects(createSms({ gateway: { user: 'ME', password: 'wrong', url }, onRender: true })('9811111111', 'x', { minutes: 5 }), /401, so check SMS_GATEWAY_USER/)
  app.close()

  const printed = []
  const none = { user: '', password: '', url }
  await assert.rejects(createSms({ gateway: none, onRender: true }, { print: (m) => printed.push(m) })('9811111111', '123456', { minutes: 5 }), Problem)
  assert.equal(printed.length, 0)
  await createSms({ gateway: none, onRender: false }, { print: (m) => printed.push(m) })('9811111111', '123456', { minutes: 5 })
  assert.match(printed[0], /123456/)
})

test('the whole site stops at 90 codes a day, to protect the SIM', async () => {
  const s = await start()
  const ask = async (n) => (await s.guest.post('/auth/code', { phone: `98${String(n).padStart(8, '0')}` })).status
  for (let i = 0; i < 90; i++) assert.equal(await ask(i), 200)
  assert.equal(await ask(90), 429)
  assert.equal(s.texts.length, 90)
  s.addDays(1.01)
  assert.equal(await ask(91), 200)
  s.stop()
})

test('a session ends after 30 days, or on every device at once', async () => {
  const s = await start()
  const user = await s.signUp('Test Person', '9811111111')
  s.addDays(29)
  assert.equal((await user.get('/me')).status, 200)
  const other = await s.signIn('9811111111')
  await other.post('/auth/logout', { everywhere: true })
  assert.equal((await user.get('/me')).status, 401)
  s.addDays(1)
  const last = await s.signIn('9811111111')
  s.addDays(31)
  assert.equal((await last.get('/me')).status, 401)
  s.stop()
})

test('the team page needs a team number', async () => {
  assert.equal((await (await t.signUp('Asha', TEAM_PHONE)).get('/admin')).status, 200)
  assert.equal((await (await t.signUp()).get('/admin')).status, 403)
  assert.equal((await t.guest.get('/admin')).status, 401)
})

test('the cart and wishlist follow the account', async () => {
  const user = await t.signUp()
  await user.put('/me/saved', { list: [{ id: 'oak-bed', months: 12 }], wishlist: ['fridge'], coupon: 'FIRST15' })
  const merged = (await user.post('/me/saved/merge', { list: [{ id: 'oak-bed', months: 6 }, { id: 'tv', months: 3 }, { id: 'nope', months: 3 }], wishlist: ['washer', 'fridge'], coupon: '' })).data
  assert.deepEqual(merged, { list: [{ id: 'oak-bed', months: 6 }, { id: 'tv', months: 3 }], wishlist: ['fridge', 'washer'], coupon: 'FIRST15' })
  assert.deepEqual((await user.put('/me/saved', { list: [], wishlist: [], coupon: '' })).data, { list: [], wishlist: [], coupon: '' })
})

test('a proven number picks up requests made with it before accounts existed', async () => {
  t.db.exec(`INSERT INTO orders (number, request_id, status, name, phone, email, address, pin, delivery_date, slot, rent, gst, discount, first_month, monthly, created_at)
    VALUES ('FN-GUEST', 'guest-request-0001', 'Requested', 'Old', '9888888888', 'old@example.com', 'x', '560034', '2027-02-20', '9 am to 12 pm', 649, 117, 0, 766, 766, 'now')`)
  assert.equal((await (await t.signUp()).account()).orders.length, 0)
  assert.equal((await (await t.signIn('9888888888')).account()).orders[0].number, 'FN-GUEST')
})
