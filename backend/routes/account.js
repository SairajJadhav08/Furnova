import express from 'express'

// Everything a signed-in customer can do. Each service checks that the order, bill or piece is theirs.
export function accountRoutes({ accounts, catalogue, orders, billing, returns, support, photos, signedIn }) {
  const r = express.Router()
  const done = (res, status = 200) => res.status(status).json({ ok: true })
  r.use(signedIn)

  r.get('/me', (req, res) => res.json(accounts.view(req.user)))
  r.patch('/me', (req, res) => res.json(accounts.updateProfile(req.user, req.body ?? {})))
  // One request gives the account page everything it shows.
  r.get('/me/account', (req, res) => res.json({
    user: accounts.view(req.user), credit: billing.balance(req.user.id), addresses: accounts.addresses(req.user),
    orders: orders.forUser(req.user.id), bills: billing.forUser(req.user.id), tickets: support.forUser(req.user.id),
  }))
  r.get('/me/addresses', (req, res) => res.json(accounts.addresses(req.user)))
  r.delete('/me/addresses/:id', (req, res) => { accounts.removeAddress(req.user, req.params.id); done(res) })
  r.get('/me/saved', (req, res) => res.json(catalogue.saved(req.user)))
  r.put('/me/saved', (req, res) => res.json(catalogue.save(req.user, req.body ?? {})))
  r.post('/me/saved/merge', (req, res) => res.json(catalogue.save(req.user, req.body ?? {}, { merge: true }))) // right after signing in
  r.post('/me/id-check', (req, res) => { accounts.submitIdCheck(req.user, req.body ?? {}); done(res, 201) })

  r.post('/orders', (req, res) => {
    const { order, created } = orders.create(req.user, req.body ?? {})
    res.status(created ? 201 : 200).json(order)
  })
  r.post('/orders/:number/cancel', (req, res) => { orders.cancel(orders.find(req.params.number, req.user)); done(res) })
  r.post('/orders/:number/inspect', (req, res) => { orders.inspect(req.user, req.params.number, req.body?.decisions); done(res) })
  r.post('/bills/:number/pay', (req, res) => res.json(billing.pay(req.user, req.params.number, req.body?.method)))

  r.get('/rentals/:id/renewals', (req, res) => res.json(orders.renewalOptions(orders.rental(req.user, req.params.id))))
  r.post('/rentals/:id/renew', (req, res) => res.json(orders.renew(orders.rental(req.user, req.params.id), req.body?.months, req.body?.rent)))
  r.post('/returns/quote', (req, res) => res.json(returns.quote(req.user, req.body ?? {})))
  r.post('/returns', (req, res) => res.status(201).json(returns.book(req.user, req.body ?? {})))
  r.post('/returns/cancel', (req, res) => { returns.cancel(req.user, req.body?.items); done(res) })

  r.post('/tickets', (req, res) => res.status(201).json(support.open(req.user, req.body ?? {})))
  r.post('/tickets/:number/messages', (req, res) => { support.reply(support.find(req.params.number, req.user), req.user.name, false, req.body?.body); done(res, 201) })
  r.get('/photos/:id', (req, res) => {
    const photo = photos.get(req.params.id, req.user, accounts.isAdmin(req.user))
    res.type(photo.type).send(Buffer.from(photo.data))
  })
  return r
}
