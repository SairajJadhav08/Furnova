import { randomInt, timingSafeEqual, createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { transaction } from './db.js'
import {
  CATEGORIES, CREWS_PER_SLOT, DELIVERY_DAYS_SHOWN, FIRST_DELIVERY_IN_DAYS, GST_RATE, ROOMS, SLOTS, TERMS,
} from './seed.js'

class Problem extends Error {
  constructor(status, message, fields) {
    super(message)
    Object.assign(this, { status, fields })
  }
}

const text = (v) => (typeof v === 'string' ? v.trim() : '')
const withGst = (n) => n + Math.round(n * GST_RATE)

// Dates are calendar days in India, whatever the server's own time zone is.
const indiaDay = (offset = 0) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
  return new Date(Date.parse(today) + offset * 864e5).toISOString().slice(0, 10)
}

// siteOrigins: other addresses whose pages may call this API. ipHeader: the header in which the host's proxy puts the visitor's IP.
export function createApp(db, { adminKey = '', siteDir = '', postLimit = 60, siteOrigins = [], ipHeader = '' } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin' })
    next()
  })
  app.use(express.json({ limit: '20kb' }))

  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store') // stock, slots and orders change all the time
    if (!siteOrigins.length) return next()
    res.vary('Origin')
    if (siteOrigins.includes(req.get('origin'))) {
      res.set({ 'Access-Control-Allow-Origin': req.get('origin'), 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' })
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })
  // Slows down guessing of order numbers and form spam.
  const limited = rateLimit({
    windowMs: 10 * 60 * 1000, limit: postLimit, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator((ipHeader && req.get(ipHeader)) || req.ip),
    handler: (req, res) => res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' }),
  })

  const products = () => db.prepare('SELECT * FROM products ORDER BY position').all().map(({ position, ...p }) => p)
  const offers = () => db.prepare('SELECT * FROM offers ORDER BY position').all().map((o) => ({
    code: o.code, title: o.title, detail: o.detail, percent: o.percent, max: o.max, minRent: o.min_rent, categories: JSON.parse(o.categories),
  }))
  const areaFor = (pin) => db.prepare('SELECT pin, name FROM areas WHERE pin = ?').get(pin)

  function price(items, code) {
    if (!Array.isArray(items) || !items.length || items.length > 60) throw new Problem(400, 'Add at least one item.')
    const byId = new Map(products().map((p) => [p.id, p]))
    const seen = new Set()
    const lines = items.map((item) => {
      const product = byId.get(item?.id)
      const term = TERMS.find((t) => t.months === item?.months)
      if (!product) throw new Problem(400, 'One of the items is no longer available.')
      if (!term) throw new Problem(400, `Choose a valid rental term for ${product.name}.`)
      if (seen.has(product.id)) throw new Problem(400, `${product.name} is in the list twice.`)
      seen.add(product.id)
      return { id: product.id, name: product.name, category: product.category, months: term.months, rent: Math.round(product.rent * term.factor), inStock: product.stock > 0 }
    })
    const rent = lines.reduce((s, l) => s + l.rent, 0)

    let discount = 0
    let coupon = null
    let couponError = ''
    const wanted = text(code).toUpperCase()
    if (wanted) {
      const offer = offers().find((o) => o.code === wanted)
      const base = offer && lines.filter((l) => !offer.categories.length || offer.categories.includes(l.category)).reduce((s, l) => s + l.rent, 0)
      if (!offer) couponError = 'We don’t recognise that code.'
      else if (rent < offer.minRent) couponError = `${offer.code} needs a monthly rent of ₹${offer.minRent.toLocaleString('en-IN')} or more.`
      else if (!base) couponError = `${offer.code} doesn’t apply to these items.`
      else {
        coupon = offer.code
        discount = Math.min(offer.max, Math.round((base * offer.percent) / 100))
      }
    }
    return {
      lines, rent, gst: withGst(rent) - rent, monthly: withGst(rent), coupon, couponError, discount,
      firstMonth: withGst(rent - discount), depositUpTo: rent,
    }
  }

  function deliveryDays() {
    const booked = new Map(db.prepare("SELECT delivery_date || '|' || slot AS k, COUNT(*) AS n FROM orders WHERE status <> 'Cancelled' GROUP BY k").all().map((r) => [r.k, r.n]))
    return Array.from({ length: DELIVERY_DAYS_SHOWN }, (_, i) => {
      const date = indiaDay(FIRST_DELIVERY_IN_DAYS + i)
      return { date, slots: SLOTS.map((name) => ({ name, open: (booked.get(`${date}|${name}`) ?? 0) < CREWS_PER_SLOT })) }
    })
  }

  // What a customer may see about their own order. Contact details are left out.
  const orderView = (o) => ({
    number: o.number, status: o.status, pin: o.pin, deliveryDate: o.delivery_date, slot: o.slot, coupon: o.coupon,
    rent: o.rent, gst: o.gst, discount: o.discount, firstMonth: o.first_month, monthly: o.monthly, createdAt: o.created_at,
    items: db.prepare('SELECT product_id AS id, name, months, rent FROM order_items WHERE order_id = ?').all(o.id),
  })
  function findOrder(number, phone) {
    const order = db.prepare('SELECT * FROM orders WHERE number = ? AND phone = ?').get(text(number).toUpperCase(), text(phone))
    if (!order) throw new Problem(404, 'No request matches that number and phone.')
    return order
  }

  api.get('/health', (req, res) => res.json({ ok: true }))

  api.get('/catalogue', (req, res) => {
    res.json({
      gstRate: GST_RATE, terms: TERMS, categories: CATEGORIES, rooms: ROOMS, products: products(), offers: offers(),
      bundles: db.prepare('SELECT id, name, who, photo, items FROM bundles ORDER BY position').all().map((b) => ({ ...b, items: JSON.parse(b.items) })),
      areas: db.prepare('SELECT pin, name FROM areas ORDER BY position').all(),
      earliestDelivery: indiaDay(FIRST_DELIVERY_IN_DAYS),
    })
  })

  api.get('/products/:id', (req, res) => {
    const product = products().find((p) => p.id === req.params.id)
    if (!product) throw new Problem(404, 'Product not found.')
    res.json(product)
  })

  api.get('/areas/:pin', (req, res) => {
    if (!/^[1-9]\d{5}$/.test(req.params.pin)) throw new Problem(400, 'Enter a 6-digit PIN code, for example 560034.')
    const area = areaFor(req.params.pin)
    res.json({ pin: req.params.pin, served: Boolean(area), name: area?.name ?? null, earliestDelivery: area ? indiaDay(FIRST_DELIVERY_IN_DAYS) : null })
  })

  api.get('/delivery-slots', (req, res) => res.json(deliveryDays()))

  api.post('/quote', (req, res) => res.json(price(req.body?.items, req.body?.coupon)))

  api.post('/orders', limited, (req, res) => {
    const b = req.body ?? {}
    const f = Object.fromEntries(['requestId', 'name', 'phone', 'email', 'address', 'pin', 'deliveryDate', 'slot'].map((k) => [k, text(b[k])]))
    f.email = f.email.toLowerCase()
    const fields = {}
    if (f.name.length < 2 || f.name.length > 80) fields.name = 'Enter your full name.'
    if (!/^[6-9]\d{9}$/.test(f.phone)) fields.phone = 'Enter a 10-digit Indian mobile number.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email) || f.email.length > 120) fields.email = 'Enter a valid email address.'
    if (f.address.length < 10 || f.address.length > 300) fields.address = 'Enter the full delivery address.'
    if (!areaFor(f.pin)) fields.pin = 'We don’t deliver to this PIN code yet.'
    const day = deliveryDays().find((d) => d.date === f.deliveryDate)
    if (!day) fields.deliveryDate = 'Choose one of the available dates.'
    if (!SLOTS.includes(f.slot)) fields.slot = 'Choose a delivery slot.'
    if (Object.keys(fields).length) throw new Problem(400, 'Check the highlighted details.', fields)
    if (!/^[\w-]{16,64}$/.test(f.requestId)) throw new Problem(400, 'Reload the page and try again.')

    const { order, created } = transaction(db, () => {
      // The same form sent twice returns the first order instead of making another.
      const earlier = db.prepare('SELECT * FROM orders WHERE request_id = ?').get(f.requestId)
      if (earlier) {
        if (earlier.phone !== f.phone) throw new Problem(409, 'Reload the page and try again.')
        return { order: earlier, created: false }
      }
      const q = price(b.items, b.coupon)
      if (q.couponError) throw new Problem(400, q.couponError)
      if (!deliveryDays().find((d) => d.date === f.deliveryDate).slots.find((s) => s.name === f.slot).open) {
        throw new Problem(409, 'That slot just filled up. Choose another one.', { slot: 'This slot is full.' })
      }
      const take = db.prepare('UPDATE products SET stock = stock - 1 WHERE id = ? AND stock > 0')
      const missing = q.lines.filter((l) => take.run(l.id).changes === 0)
      if (missing.length) throw new Problem(409, `Out of stock: ${missing.map((l) => l.name).join(', ')}. Remove it to continue.`)

      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      const number = `FN-${Array.from({ length: 8 }, () => letters[randomInt(letters.length)]).join('')}`
      const { lastInsertRowid: id } = db.prepare(`INSERT INTO orders
        (number, request_id, status, name, phone, email, address, pin, delivery_date, slot, coupon, rent, gst, discount, first_month, monthly, created_at)
        VALUES (?, ?, 'Requested', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(number, f.requestId, f.name, f.phone, f.email, f.address, f.pin, f.deliveryDate, f.slot, q.coupon, q.rent, q.gst, q.discount, q.firstMonth, q.monthly, new Date().toISOString())
      const line = db.prepare('INSERT INTO order_items VALUES (?, ?, ?, ?, ?)')
      q.lines.forEach((l) => line.run(id, l.id, l.name, l.months, l.rent))
      return { order: db.prepare('SELECT * FROM orders WHERE id = ?').get(id), created: true }
    })
    res.status(created ? 201 : 200).json(orderView(order))
  })

  api.post('/orders/find', limited, (req, res) => res.json(orderView(findOrder(req.body?.number, req.body?.phone))))

  api.post('/orders/cancel', limited, (req, res) => {
    const order = transaction(db, () => {
      const found = findOrder(req.body?.number, req.body?.phone)
      if (found.status !== 'Requested') throw new Problem(409, `This request is already ${found.status.toLowerCase()}.`)
      db.prepare("UPDATE orders SET status = 'Cancelled' WHERE id = ?").run(found.id)
      db.prepare('UPDATE products SET stock = stock + 1 WHERE id IN (SELECT product_id FROM order_items WHERE order_id = ?)').run(found.id)
      return { ...found, status: 'Cancelled' }
    })
    res.json(orderView(order))
  })

  api.post('/waitlist', limited, (req, res) => {
    const email = text(req.body?.email).toLowerCase()
    const pin = text(req.body?.pin)
    const fields = {}
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) fields.email = 'Enter a valid email address.'
    if (!/^[1-9]\d{5}$/.test(pin)) fields.pin = 'Enter a 6-digit PIN code.'
    if (Object.keys(fields).length) throw new Problem(400, Object.values(fields).join(' '), fields)
    db.prepare('INSERT OR IGNORE INTO waitlist VALUES (?, ?, ?)').run(email, pin, new Date().toISOString())
    res.status(201).json({ ok: true })
  })

  // Lists for the team. Off unless ADMIN_KEY is set when the server starts.
  const hash = (v) => createHash('sha256').update(v).digest()
  const admin = (req, res, next) => {
    if (!adminKey) throw new Problem(404, 'Not found.')
    if (!timingSafeEqual(hash(req.get('x-admin-key') ?? ''), hash(adminKey))) throw new Problem(401, 'Wrong admin key.')
    next()
  }
  api.get('/admin/orders', limited, admin, (req, res) => res.json(
    db.prepare('SELECT * FROM orders ORDER BY id DESC').all().map((o) => ({ ...orderView(o), name: o.name, phone: o.phone, email: o.email, address: o.address })),
  ))
  api.get('/admin/waitlist', limited, admin, (req, res) => res.json(db.prepare('SELECT * FROM waitlist ORDER BY created_at DESC').all()))

  api.use((req, res) => res.status(404).json({ error: 'Not found.' }))
  app.use('/api', api)

  // Serves the built website, so one address runs everything.
  if (siteDir && existsSync(join(siteDir, 'index.html'))) {
    app.use(express.static(siteDir))
    app.get('/{*page}', (req, res, next) => (/\.\w+$/.test(req.path) ? next() : res.sendFile(join(siteDir, 'index.html'))))
  }
  app.use((req, res) => res.status(404).send('Not found'))

  app.use((error, req, res, next) => {
    if (error instanceof Problem) return res.status(error.status).json({ error: error.message, fields: error.fields })
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: 'That request could not be read.' })
    console.error(error)
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' })
  })
  return app
}
