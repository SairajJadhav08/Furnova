import { createApp } from '../app.js'
import { openDb } from '../db.js'

export const TEAM_PHONE = '9000000000'

// A server with its own empty database and a clock the test can move.
export async function start({ siteOrigins = [], ipHeader = '', limits = { auth: 1000, write: 5000 }, sms } = {}) {
  const db = openDb(':memory:')
  const clock = { at: Date.parse('2027-01-10T06:00:00Z') }
  const texts = []
  const { app, daily } = createApp(db, {
    config: { siteOrigins, ipHeader, siteDir: '', adminPhones: [TEAM_PHONE] },
    sms: sms ?? (async (phone, body) => { texts.push({ phone, body, code: body.match(/\d{6}/)[0] }) }),
    now: () => new Date(clock.at), limits,
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  const base = `http://127.0.0.1:${server.address().port}/api`

  const call = async (method, path, body, { token, headers = {} } = {}) => {
    const raw = Buffer.isBuffer(body) || typeof body === 'string'
    const res = await fetch(base + path, {
      method, headers: { ...(body !== undefined && !raw && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }), ...headers },
      body: body === undefined || raw ? body : JSON.stringify(body),
    })
    const type = res.headers.get('content-type') ?? ''
    return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer()) }
  }
  const as = (token) => ({
    token, get: (path) => call('GET', path, undefined, { token }), post: (path, body = {}) => call('POST', path, body, { token }),
    put: (path, body) => call('PUT', path, body, { token }), patch: (path, body) => call('PATCH', path, body, { token }), del: (path) => call('DELETE', path, undefined, { token }),
    account: async () => (await call('GET', '/me/account', undefined, { token })).data,
  })
  let n = 0
  const t = {
    db, call, as, texts, clock, base, daily, guest: as(),
    stop: () => { server.close(); server.closeAllConnections(); db.close() },
    addDays: (days) => { clock.at += days * 864e5 },
    stock: (id) => db.prepare('SELECT stock FROM products WHERE id = ?').get(id).stock,
    lastCode: (phone) => texts.findLast((m) => m.phone === phone).code,
    async signIn(phone) {
      await call('POST', '/auth/code', { phone })
      const res = await call('POST', '/auth/verify', { phone, code: t.lastCode(phone) })
      if (res.status !== 200) throw new Error(JSON.stringify(res.data))
      return as(res.data.token)
    },
    async signUp(name = 'Test Person', phone = `98${String(++n).padStart(8, '0')}`) {
      const user = await t.signIn(phone)
      await user.patch('/me', { name, email: 'person@example.com' })
      return user
    },
    admin: () => t.signUp('Asha Team', TEAM_PHONE),
    async orderBody(extra = {}) {
      const days = (await call('GET', '/delivery-slots')).data
      n += 1
      return {
        requestId: `test-request-${String(n).padStart(6, '0')}`, name: 'Test Person', phone: '9876543210', address: '12 Example Street, Koramangala', pin: '560034',
        deliveryDate: days[n % 14].date, slot: days[0].slots[n % 3].name, items: [{ id: 'oak-bed', months: 12 }], ...extra,
      }
    },
    // Takes an order all the way to rented furniture.
    async rent(user, team, { items = [{ id: 'oak-bed', months: 12 }], deposit = false, coupon } = {}) {
      const { data: order } = await user.post('/orders', await t.orderBody({ items, coupon }))
      await user.post('/me/id-check', { type: 'PAN', last4: '234F', name: 'Test Person' })
      const check = (await team.get('/admin')).data.idChecks.find((c) => c.status === 'Pending')
      if (check) await team.post(`/admin/id-checks/${check.id}`, { approve: true, deposit })
      const bill = (await user.account()).bills.find((b) => b.order === order.number)
      await user.post(`/bills/${bill.number}/pay`, { method: 'UPI' })
      await team.post(`/admin/orders/${order.number}/delivered`)
      const fresh = (await user.account()).orders.find((o) => o.number === order.number)
      await user.post(`/orders/${order.number}/inspect`, { decisions: Object.fromEntries(fresh.items.map((i) => [i.id, 'accept'])) })
      return (await user.account()).orders.find((o) => o.number === order.number)
    },
  }
  return t
}
