import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { migrate } from '../db.js'
import { addMonths } from '../util.js'
import { start } from './helpers.js'

let t
before(async () => { t = await start() })
after(() => t.stop())

test('catalogue is complete and consistent', async () => {
  const { data } = await t.guest.get('/catalogue')
  assert.equal(data.products.length, 26)
  const ids = new Set(data.products.map((p) => p.id))
  assert.ok(data.bundles.every((b) => b.items.every((i) => ids.has(i))))
  assert.ok(data.products.every((p) => data.categories.some((c) => c.id === p.category) && data.rooms.some((r) => r.id === p.room)))
})

test('PIN codes', async () => {
  assert.equal((await t.guest.get('/areas/560034')).data.served, true)
  assert.equal((await t.guest.get('/areas/400001')).data.served, false)
  assert.equal((await t.guest.get('/areas/12')).status, 400)
})

test('quote adds rent, GST and term price', async () => {
  const { data } = await t.guest.post('/quote', { items: [{ id: 'green-sofa', months: 3 }, { id: 'oak-bed', months: 12 }] })
  assert.deepEqual([data.rent, data.gst, data.monthly, data.discount], [1518, 273, 1791, 0])
})

test('coupons: valid, capped, below minimum, wrong category, unknown', async () => {
  const items = ['oak-bed', 'green-sofa', 'two-door-wardrobe', 'fridge', 'washer'].map((id) => ({ id, months: 12 }))
  const q = async (coupon, list = items) => (await t.guest.post('/quote', { items: list, coupon })).data
  const flat = await q('flat20')
  assert.deepEqual([flat.coupon, flat.discount, flat.firstMonth], ['FLAT20', 569, 2686])
  assert.equal(flat.lines.reduce((s, l) => s + l.discount, 0), 569) // shared out exactly
  assert.equal((await q('FIRST15', [...items, { id: 'ac', months: 3 }, { id: 'tv', months: 3 }])).discount, 750)
  assert.match((await q('FLAT20', items.slice(0, 1))).couponError, /2,500/)
  assert.match((await q('STUDY10')).couponError, /doesn’t apply/)
  assert.match((await q('NOPE')).couponError, /recognise/)
})

test('waitlist saves once and checks input', async () => {
  assert.equal((await t.guest.post('/waitlist', { email: 'A@example.com', pin: '400001' })).status, 201)
  assert.equal((await t.guest.post('/waitlist', { email: 'a@example.com', pin: '400001' })).status, 201)
  assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM waitlist').get().n, 1)
  assert.equal((await t.guest.post('/waitlist', { email: 'nope', pin: '1' })).status, 400)
})

test('broken input never crashes the server', async () => {
  const json = { headers: { 'Content-Type': 'application/json' } }
  assert.equal((await t.call('POST', '/quote', '{bad', json)).status, 400)
  assert.equal((await t.guest.post('/quote', { items: [null] })).status, 400)
  for (const body of [{ phone: {}, code: [] }, { phone: null }, {}]) {
    assert.equal((await t.guest.post('/auth/code', body)).status, 400)
    assert.equal((await t.guest.post('/auth/verify', body)).status, 400)
  }
  assert.equal((await t.guest.get('/nothing')).status, 401)
  assert.equal((await t.guest.get('/health')).data.ok, true)
})

test('only the listed website may call the API from another address, and nothing is cached', async () => {
  const site = 'https://shop.example'
  const other = await start({ siteOrigins: [site] })
  try {
    const ok = await fetch(`${other.base}/catalogue`, { headers: { Origin: site } })
    assert.equal(ok.headers.get('access-control-allow-origin'), site)
    assert.equal(ok.headers.get('cache-control'), 'no-store')
    const preflight = await fetch(`${other.base}/me`, { method: 'OPTIONS', headers: { Origin: site, 'Access-Control-Request-Method': 'PATCH', 'Access-Control-Request-Headers': 'authorization,content-type' } })
    assert.equal(preflight.status, 204)
    assert.match(preflight.headers.get('access-control-allow-headers'), /Authorization/)
    assert.match(preflight.headers.get('access-control-allow-methods'), /PATCH/)
    const stranger = await fetch(`${other.base}/catalogue`, { headers: { Origin: 'https://evil.example' } })
    assert.equal(stranger.headers.get('access-control-allow-origin'), null)
  } finally { other.stop() }
})

test('behind a proxy each visitor has their own limit', async () => {
  const statuses = async (ipHeader) => {
    const s = await start({ ipHeader, limits: { auth: 1, write: 100 } })
    const out = []
    for (const ip of ['203.0.113.1', '203.0.113.2', '203.0.113.1']) {
      out.push((await s.call('POST', '/auth/code', {}, { headers: { 'CF-Connecting-IP': ip, 'X-Forwarded-For': ip } })).status)
    }
    s.stop()
    return out
  }
  assert.deepEqual(await statuses('cf-connecting-ip'), [400, 400, 429])
  assert.deepEqual(await statuses(''), [400, 429, 429]) // the header is ignored unless it is switched on
})

test('a database from before accounts keeps its requests', () => {
  const db = new DatabaseSync(':memory:')
  migrate(db, 1)
  db.exec('PRAGMA user_version = 0') // the first version of the site never set a version number
  db.exec(`INSERT INTO orders VALUES (1, 'FN-OLD', 'old-request-000001', 'Requested', 'A', '9876543210', 'a@example.com', 'x', '560034', '2027-01-20', 's', NULL, 649, 117, 0, 766, 766, 'now');
    INSERT INTO order_items VALUES (1, 'oak-bed', 'Bed', 12, 649)`)
  migrate(db)
  assert.deepEqual({ ...db.prepare('SELECT order_id, name, rent, status FROM order_items').get() }, { order_id: 1, name: 'Bed', rent: 649, status: 'Reserved' })
  migrate(db) // running it again changes nothing
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM order_items').get().n, 1)
  db.close()
})

test('adding months never skips one', () => {
  assert.equal(addMonths('2027-01-31', 1), '2027-02-28')
  assert.equal(addMonths('2027-01-31', 2), '2027-03-31')
  assert.equal(addMonths('2026-12-15', 12), '2027-12-15')
})
