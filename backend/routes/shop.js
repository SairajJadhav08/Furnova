import express from 'express'

// Open to everyone, without signing in
export function shopRoutes({ catalogue }) {
  const r = express.Router()
  r.get('/health', (req, res) => res.json({ ok: true }))
  r.get('/catalogue', (req, res) => res.json(catalogue.all()))
  r.get('/products/:id', (req, res) => res.json(catalogue.product(req.params.id)))
  r.get('/areas/:pin', (req, res) => res.json(catalogue.checkPin(req.params.pin)))
  r.get('/delivery-slots', (req, res) => res.json(catalogue.slotDays()))
  r.post('/quote', (req, res) => res.json(catalogue.price(req.body?.items, req.body?.coupon)))
  r.post('/waitlist', (req, res) => {
    catalogue.joinWaitlist(req.body ?? {})
    res.status(201).json({ ok: true })
  })
  return r
}
