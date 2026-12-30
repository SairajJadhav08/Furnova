import express from 'express'

// The team's side: whoever signs in with a number listed in ADMIN_PHONES.
export function adminRoutes({ db, accounts, catalogue, orders, returns, support, photos, signedIn, adminOnly }) {
  const r = express.Router()
  const done = (res, status = 200) => res.status(status).json({ ok: true })
  r.use(signedIn, adminOnly)

  r.get('/', (req, res) => res.json({
    orders: orders.forTeam(), tickets: support.forTeam(), products: catalogue.products(),
    idChecks: db.prepare(`SELECT c.id, c.type, c.last4, c.name, c.status, c.reason, c.deposit_needed AS depositNeeded, c.created_at AS createdAt, u.name AS accountName, u.email, u.phone
      FROM id_checks c JOIN users u ON u.id = c.user_id ORDER BY c.status = 'Pending' DESC, c.id DESC LIMIT 200`).all(),
    waitlist: db.prepare('SELECT email, pin, created_at AS createdAt FROM waitlist ORDER BY created_at DESC LIMIT 500').all(),
  }))
  r.post('/id-checks/:id', (req, res) => { orders.decideIdCheck(req.user, req.params.id, req.body ?? {}); done(res) })
  r.post('/orders/:number/delivered', (req, res) => { orders.delivered(req.params.number); done(res) })
  r.post('/orders/:number/cancel', (req, res) => { orders.cancel(orders.find(req.params.number)); done(res) })
  r.post('/items/:id/photos', express.raw({ type: 'image/*', limit: '3mb' }), (req, res) => { photos.add(req.params.id, req.body, req.query.note); done(res, 201) })
  r.delete('/photos/:id', (req, res) => { photos.remove(req.params.id); done(res) })
  r.post('/items/:id/collect', (req, res) => { returns.collect(req.params.id, req.body ?? {}); done(res) })
  r.post('/tickets/:number/messages', (req, res) => { support.reply(support.find(req.params.number), req.user.name, true, req.body?.body); done(res, 201) })
  r.post('/tickets/:number/resolve', (req, res) => { support.resolve(req.user, req.params.number, req.body ?? {}); done(res) })
  r.patch('/products/:id', (req, res) => { catalogue.updateProduct(req.params.id, req.body ?? {}); done(res) })
  return r
}
