import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../app.js'
import { openDb } from '../db.js'

let server, base, db, days
const call = async (path, body, headers = {}) => {
  const res = await fetch(base + path, body === undefined ? { headers } : { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  return { status: res.status, data: await res.json() }
}
let n = 0
const order = (extra = {}) => ({
  requestId: `test-request-${String(++n).padStart(6, '0')}`, name: 'Test Person', phone: '9876543210', email: 'test@example.com',
  address: '12 Example Street, Koramangala', pin: '560034', deliveryDate: days[n % 14].date, slot: days[0].slots[n % 3].name,
  items: [{ id: 'oak-bed', months: 12 }], ...extra,
})
const stock = (id) => db.prepare('SELECT stock FROM products WHERE id = ?').get(id).stock

before(async () => {
  db = openDb(':memory:')
  server = createApp(db, { adminKey: 'secret', postLimit: 1000 }).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}/api`
  days = (await call('/delivery-slots')).data
})
after(() => { server.close(); db.close() })

test('catalogue is complete and consistent', async () => {
  const { data } = await call('/catalogue')
  assert.equal(data.products.length, 26)
  const ids = new Set(data.products.map((p) => p.id))
  assert.ok(data.bundles.every((b) => b.items.every((i) => ids.has(i))))
  assert.ok(data.products.every((p) => data.categories.some((c) => c.id === p.category) && data.rooms.some((r) => r.id === p.room)))
})

test('PIN codes', async () => {
  assert.equal((await call('/areas/560034')).data.served, true)
  assert.equal((await call('/areas/400001')).data.served, false)
  assert.equal((await call('/areas/12')).status, 400)
})

test('quote adds rent, GST and term price', async () => {
  const { data } = await call('/quote', { items: [{ id: 'green-sofa', months: 3 }, { id: 'oak-bed', months: 12 }] })
  assert.deepEqual([data.rent, data.gst, data.monthly, data.discount], [1518, 273, 1791, 0])
})

test('coupons: valid, capped, below minimum, wrong category, unknown', async () => {
  const items = ['oak-bed', 'green-sofa', 'two-door-wardrobe', 'fridge', 'washer'].map((id) => ({ id, months: 12 }))
  const q = async (coupon, list = items) => (await call('/quote', { items: list, coupon })).data
  const flat = await q('flat20')
  assert.deepEqual([flat.coupon, flat.discount, flat.firstMonth], ['FLAT20', 569, 2686])
  assert.equal((await q('FIRST15', [...items, { id: 'ac', months: 3 }, { id: 'tv', months: 3 }])).discount, 750)
  assert.match((await q('FLAT20', items.slice(0, 1))).couponError, /2,500/)
  assert.match((await q('STUDY10')).couponError, /doesn’t apply/)
  assert.match((await q('NOPE')).couponError, /recognise/)
})

test('order is saved, stock drops, and price comes from the server', async () => {
  const left = stock('oak-bed')
  const res = await call('/orders', order({ rent: 1, monthly: 1 }))
  assert.equal(res.status, 201)
  assert.match(res.data.number, /^FN-[A-Z2-9]{8}$/)
  assert.equal(res.data.monthly, 766)
  assert.equal(stock('oak-bed'), left - 1)
  assert.equal(res.data.phone, undefined)
})

test('sending the same order twice makes one order', async () => {
  const body = order({ items: [{ id: 'tv', months: 12 }] })
  const [a, b] = await Promise.all([call('/orders', body), call('/orders', body)])
  assert.equal(a.data.number, b.data.number)
  assert.deepEqual([a.status, b.status].sort(), [200, 201])
  assert.equal(stock('tv'), 4)
  assert.equal((await call('/orders', { ...body, phone: '9123456789' })).status, 409)
})

test('bad details are refused with a message per field', async () => {
  const res = await call('/orders', order({ name: '', phone: '12345', email: 'x', address: 'a', pin: '400001', deliveryDate: '2020-01-01', slot: 'midnight' }))
  assert.equal(res.status, 400)
  assert.deepEqual(Object.keys(res.data.fields).sort(), ['address', 'deliveryDate', 'email', 'name', 'phone', 'pin', 'slot'])
  assert.equal((await call('/orders', order({ items: [] }))).status, 400)
  assert.equal((await call('/orders', order({ items: [{ id: 'oak-bed', months: 5 }] }))).status, 400)
  assert.equal((await call('/orders', order({ items: [{ id: 'fridge', months: 3 }, { id: 'fridge', months: 3 }] }))).status, 400)
})

test('the last unit goes to one customer, and a failed order changes nothing', async () => {
  db.prepare("UPDATE products SET stock = 1 WHERE id = 'bookshelf'").run()
  const washers = stock('washer')
  const items = [{ id: 'washer', months: 12 }, { id: 'bookshelf', months: 12 }]
  const results = await Promise.all([call('/orders', order({ items })), call('/orders', order({ items }))])
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
  assert.equal(stock('bookshelf'), 0)
  assert.equal(stock('washer'), washers - 1)
})

test('a slot closes when every crew is booked', async () => {
  const at = { deliveryDate: days[13].date, slot: days[13].slots[2].name, items: [{ id: 'shell-chair', months: 3 }] }
  db.prepare("UPDATE products SET stock = 50 WHERE id = 'shell-chair'").run()
  const codes = []
  for (let i = 0; i < 5; i++) codes.push((await call('/orders', order(at))).status)
  assert.equal(codes.at(-1), 409)
  assert.equal((await call('/delivery-slots')).data[13].slots[2].open, false)
})

test('find and cancel need the right phone, and cancelling returns stock once', async () => {
  const made = (await call('/orders', order({ items: [{ id: 'console', months: 6 }] }))).data
  assert.equal((await call('/orders/find', { number: made.number, phone: '9000000000' })).status, 404)
  assert.equal((await call('/orders/find', { number: made.number.toLowerCase(), phone: '9876543210' })).data.items[0].id, 'console')
  assert.equal((await call('/orders/cancel', { number: made.number, phone: '9876543210' })).data.status, 'Cancelled')
  assert.equal((await call('/orders/cancel', { number: made.number, phone: '9876543210' })).status, 409)
  assert.equal(stock('console'), 5)
})

test('waitlist saves once and checks input', async () => {
  assert.equal((await call('/waitlist', { email: 'A@example.com', pin: '400001' })).status, 201)
  assert.equal((await call('/waitlist', { email: 'a@example.com', pin: '400001' })).status, 201)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM waitlist').get().n, 1)
  assert.equal((await call('/waitlist', { email: 'nope', pin: '1' })).status, 400)
})

test('admin lists need the key', async () => {
  assert.equal((await call('/admin/orders')).status, 401)
  assert.equal((await call('/admin/orders', undefined, { 'x-admin-key': 'wrong' })).status, 401)
  assert.ok((await call('/admin/orders', undefined, { 'x-admin-key': 'secret' })).data.length > 0)
})

test('only the listed website may call the API from another address, and nothing is cached', async () => {
  const site = 'https://shop.example'
  const other = createApp(db, { siteOrigins: [site] }).listen(0, '127.0.0.1')
  await new Promise((r) => other.once('listening', r))
  const url = `http://127.0.0.1:${other.address().port}/api`
  try {
    const ok = await fetch(`${url}/catalogue`, { headers: { Origin: site } })
    assert.equal(ok.headers.get('access-control-allow-origin'), site)
    assert.equal(ok.headers.get('cache-control'), 'no-store')
    const preflight = await fetch(`${url}/orders`, { method: 'OPTIONS', headers: { Origin: site, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' } })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-headers'), 'Content-Type')
    const stranger = await fetch(`${url}/catalogue`, { headers: { Origin: 'https://evil.example' } })
    assert.equal(stranger.headers.get('access-control-allow-origin'), null)
  } finally { other.close() }
})

test('behind a proxy each visitor has their own limit', async () => {
  const statuses = async (options) => {
    const s = createApp(db, { postLimit: 1, ...options }).listen(0, '127.0.0.1')
    await new Promise((r) => s.once('listening', r))
    const out = []
    for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.1']) {
      const res = await fetch(`http://127.0.0.1:${s.address().port}/api/orders/find`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, 'X-Forwarded-For': ip }, body: '{}' })
      out.push(res.status)
    }
    s.close()
    return out
  }
  assert.deepEqual(await statuses({ ipHeader: 'cf-connecting-ip' }), [404, 404, 429])
  assert.deepEqual(await statuses({}), [404, 429, 429]) // the header is ignored unless it is switched on
})

test('broken input never crashes the server', async () => {
  assert.equal((await call('/orders', '{bad')).status, 400)
  assert.equal((await call('/quote', { items: [null] })).status, 400)
  assert.equal((await call('/orders/find', { number: {}, phone: [] })).status, 404)
  assert.equal((await call('/nothing')).status, 404)
  assert.equal((await call('/health')).data.ok, true)
})
