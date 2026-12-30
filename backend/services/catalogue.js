import { transaction } from '../db.js'
import {
  CATEGORIES, CREWS_PER_SLOT, DELIVERY_DAYS_SHOWN, FIRST_DELIVERY_IN_DAYS, GRADES, GST_RATE, ROOMS, SLOTS, TERMS,
} from '../seed.js'
import { Problem, addDays, checkFields, indiaDay, inr, isEmail, isPin, text } from '../util.js'

export const withGst = (n) => n + Math.round(n * GST_RATE)

export function catalogue({ db, now }) {
  const today = () => indiaDay(now())
  const products = () => db.prepare('SELECT * FROM products ORDER BY position').all().map(({ position, ...p }) => p)
  const offers = () => db.prepare('SELECT * FROM offers ORDER BY position').all().map((o) => ({
    code: o.code, title: o.title, detail: o.detail, percent: o.percent, max: o.max, minRent: o.min_rent, categories: JSON.parse(o.categories),
  }))
  const areaFor = (pin) => db.prepare('SELECT pin, name FROM areas WHERE pin = ?').get(pin)
  const rentFor = (productId, months) => {
    const term = TERMS.find((t) => t.months === months)
    const product = db.prepare('SELECT rent FROM products WHERE id = ?').get(productId)
    return term && product ? Math.round(product.rent * term.factor) : null
  }

  // Prices always come from the database, never from the browser.
  function price(items, code) {
    if (!Array.isArray(items) || !items.length || items.length > 60) throw new Problem(400, 'Add at least one item.')
    const byId = new Map(products().map((p) => [p.id, p]))
    const seen = new Set()
    const lines = items.map((item) => {
      const product = byId.get(item?.id)
      if (!product) throw new Problem(400, 'One of the items is no longer available.')
      if (!TERMS.some((t) => t.months === item.months)) throw new Problem(400, `Choose a valid rental term for ${product.name}.`)
      if (seen.has(product.id)) throw new Problem(400, `${product.name} is in the list twice.`)
      seen.add(product.id)
      return { id: product.id, name: product.name, category: product.category, months: item.months, rent: rentFor(product.id, item.months), discount: 0, inStock: product.stock > 0 }
    })
    const sum = (list, key) => list.reduce((s, l) => s + l[key], 0)
    const rent = sum(lines, 'rent')

    let coupon = null
    let couponError = ''
    const wanted = text(code).toUpperCase()
    if (wanted) {
      const offer = offers().find((o) => o.code === wanted)
      const eligible = offer ? lines.filter((l) => !offer.categories.length || offer.categories.includes(l.category)) : []
      if (!offer) couponError = 'We don’t recognise that code.'
      else if (rent < offer.minRent) couponError = `${offer.code} needs a monthly rent of ${inr(offer.minRent)} or more.`
      else if (!eligible.length) couponError = `${offer.code} doesn’t apply to these items.`
      else {
        coupon = offer.code
        const base = sum(eligible, 'rent')
        const total = Math.min(offer.max, Math.round((base * offer.percent) / 100))
        // Each item carries its own share, so sending one back refunds exactly what was paid for it.
        eligible.forEach((l) => { l.discount = Math.floor((total * l.rent) / base) })
        eligible.at(-1).discount += total - sum(eligible, 'discount')
      }
    }
    const discount = sum(lines, 'discount')
    return {
      lines, rent, gst: withGst(rent) - rent, monthly: withGst(rent), coupon, couponError, discount,
      firstMonth: withGst(rent - discount), depositUpTo: rent,
    }
  }

  // Deliveries, pickups and house moves share the same crews.
  function slotDays() {
    const booked = new Map(db.prepare(`
      SELECT day || '|' || slot AS k, COUNT(*) AS n FROM (
        SELECT delivery_date AS day, slot FROM orders WHERE status IN ('Requested', 'To pay', 'Confirmed')
        UNION ALL SELECT return_on, return_slot FROM order_items WHERE status = 'Return booked' GROUP BY order_id, return_on, return_slot
        UNION ALL SELECT move_date, move_slot FROM tickets WHERE kind = 'Move' AND status = 'Open'
      ) GROUP BY k`).all().map((r) => [r.k, r.n]))
    return Array.from({ length: DELIVERY_DAYS_SHOWN }, (_, i) => {
      const date = addDays(today(), FIRST_DELIVERY_IN_DAYS + i)
      return { date, slots: SLOTS.map((name) => ({ name, open: (booked.get(`${date}|${name}`) ?? 0) < CREWS_PER_SLOT })) }
    })
  }
  // Adds a message to `fields` when the date or slot can't be used. Returns whether the slot is open.
  function checkSlot(date, slot, fields, [dateField, slotField] = ['date', 'slot']) {
    const day = slotDays().find((d) => d.date === date)
    if (!day) fields[dateField] = 'Choose one of the available dates.'
    if (!SLOTS.includes(slot)) fields[slotField] = 'Choose a time slot.'
    return Boolean(day?.slots.find((s) => s.name === slot)?.open)
  }

  return {
    price, products, areaFor, rentFor, slotDays, checkSlot,

    all: () => ({
      gstRate: GST_RATE, terms: TERMS, categories: CATEGORIES, rooms: ROOMS, products: products(), offers: offers(),
      bundles: db.prepare('SELECT id, name, who, photo, items FROM bundles ORDER BY position').all().map((b) => ({ ...b, items: JSON.parse(b.items) })),
      areas: db.prepare('SELECT pin, name FROM areas ORDER BY position').all(),
      earliestDelivery: addDays(today(), FIRST_DELIVERY_IN_DAYS),
    }),
    product(id) {
      const product = products().find((p) => p.id === id)
      if (!product) throw new Problem(404, 'Product not found.')
      return product
    },
    checkPin(pin) {
      if (!isPin(pin)) throw new Problem(400, 'Enter a 6-digit PIN code, for example 560034.')
      const area = areaFor(pin)
      return { pin, served: Boolean(area), name: area?.name ?? null, earliestDelivery: area ? addDays(today(), FIRST_DELIVERY_IN_DAYS) : null }
    },
    joinWaitlist(body) {
      const email = text(body.email).toLowerCase()
      const pin = text(body.pin)
      const fields = {}
      if (!isEmail(email)) fields.email = 'Enter a valid email address.'
      if (!isPin(pin)) fields.pin = 'Enter a 6-digit PIN code.'
      checkFields(fields)
      db.prepare('INSERT OR IGNORE INTO waitlist VALUES (?, ?, ?)').run(email, pin, now().toISOString())
    },

    // The team can change these without touching the code. Rentals already booked keep their price.
    updateProduct(id, body) {
      const p = this.product(id)
      const next = { rent: body.rent ?? p.rent, stock: body.stock ?? p.stock, grade: body.grade ?? p.grade }
      const fields = {}
      if (!Number.isInteger(next.rent) || next.rent < 1 || next.rent > 100000) fields.rent = 'Enter a whole number above 0.'
      if (!Number.isInteger(next.stock) || next.stock < 0 || next.stock > 10000) fields.stock = 'Enter a whole number, 0 or more.'
      if (!GRADES.includes(next.grade)) fields.grade = 'Choose a condition.'
      checkFields(fields)
      db.prepare('UPDATE products SET rent = ?, stock = ?, grade = ? WHERE id = ?').run(next.rent, next.stock, next.grade, id)
    },

    // The cart and wishlist of a signed-in customer, so they follow them to another device.
    saved: (user) => ({
      list: db.prepare('SELECT product_id AS id, months FROM cart_items WHERE user_id = ? ORDER BY rowid').all(user.id),
      wishlist: db.prepare('SELECT product_id AS id FROM wishlist_items WHERE user_id = ? ORDER BY rowid').all(user.id).map((r) => r.id),
      coupon: user.coupon,
    }),
    save(user, body, { merge = false } = {}) {
      const known = new Set(products().map((p) => p.id))
      const cart = (Array.isArray(body.list) ? body.list : []).slice(0, 60).filter((l) => known.has(l?.id) && TERMS.some((t) => t.months === l.months))
      const wish = (Array.isArray(body.wishlist) ? body.wishlist : []).slice(0, 200).filter((id) => known.has(id))
      const coupon = text(body.coupon).toUpperCase().slice(0, 20)
      return transaction(db, () => {
        if (!merge) {
          db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id)
          db.prepare('DELETE FROM wishlist_items WHERE user_id = ?').run(user.id)
        }
        const add = db.prepare('INSERT INTO cart_items VALUES (?, ?, ?) ON CONFLICT DO UPDATE SET months = excluded.months')
        cart.forEach((l) => add.run(user.id, l.id, l.months))
        const like = db.prepare('INSERT OR IGNORE INTO wishlist_items VALUES (?, ?)')
        wish.forEach((id) => like.run(user.id, id))
        const code = merge ? coupon || user.coupon : coupon
        db.prepare('UPDATE users SET coupon = ? WHERE id = ?').run(code, user.id)
        return this.saved({ ...user, coupon: code })
      })
    },
  }
}
