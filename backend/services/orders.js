import { transaction } from '../db.js'
import { LATE_DELIVERY_CREDIT, TERMS } from '../seed.js'
import { Problem, addDays, addMonths, checkFields, daysBetween, indiaDay, isPhone, newNumber, text } from '../util.js'
import { withGst } from './catalogue.js'

// An order goes: Requested (waiting for the ID check) > To pay > Confirmed > Delivered > Active > Closed.
// It can also end as Cancelled, or Expired when it wasn't paid by the day before delivery.
export function orders({ db, now, catalogue, billing, accounts }) {
  const today = () => indiaDay(now())
  const stamp = () => now().toISOString()
  const setStatus = (id, status) => db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id)
  const itemsOf = (orderId) => db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(orderId)
  const restock = (productId) => db.prepare('UPDATE products SET stock = stock + 1 WHERE id = ?').run(productId)

  const itemView = (i) => ({
    id: i.id, productId: i.product_id, name: i.name, months: i.months, rent: i.rent, status: i.status, deposit: i.deposit, startsOn: i.starts_on, endsOn: i.ends_on, paidThrough: i.paid_through,
    renewal: i.renewal_from ? { from: i.renewal_from, rent: i.renewal_rent } : null,
    pickup: i.return_on ? { date: i.return_on, slot: i.return_slot, reason: i.return_reason } : null, returnedOn: i.returned_on,
    photos: db.prepare('SELECT id, note, created_at AS createdAt FROM condition_photos WHERE item_id = ? ORDER BY id').all(i.id),
  })
  const view = (o) => ({
    number: o.number, status: o.status, address: o.address, pin: o.pin, deliveryDate: o.delivery_date, slot: o.slot, deliveredOn: o.delivered_on, coupon: o.coupon,
    rent: o.rent, gst: o.gst, discount: o.discount, deposit: o.deposit, firstMonth: o.first_month, monthly: o.monthly, createdAt: o.created_at,
    payBy: ['Requested', 'To pay'].includes(o.status) ? addDays(o.delivery_date, -1) : null,
    items: itemsOf(o.id).map(itemView),
  })
  const teamView = (o) => ({ ...view(o), name: o.name, phone: o.phone, email: o.email, bills: billing.forOrder(o.id) })
  const find = (number, user) => {
    const order = db.prepare('SELECT * FROM orders WHERE number = ?').get(text(number).toUpperCase())
    if (!order || (user && order.user_id !== user.id)) throw new Problem(404, 'Request not found.')
    return order
  }

  // The ID is verified, so the first payment can be asked for.
  function askForPayment(order, depositNeeded) {
    const deposit = depositNeeded ? order.rent : 0
    if (deposit) db.prepare('UPDATE order_items SET deposit = rent WHERE order_id = ?').run(order.id)
    db.prepare("UPDATE orders SET deposit = ?, status = 'To pay' WHERE id = ?").run(deposit, order.id)
    const taxed = order.rent - order.discount
    const lines = [{ label: 'First month’s rent', amount: order.rent }]
    if (order.discount) lines.push({ label: `Offer ${order.coupon}`, amount: -order.discount })
    lines.push({ label: 'GST', amount: withGst(taxed) - taxed }, { label: 'Delivery and fitting', amount: 0 })
    if (deposit) lines.push({ label: 'Refundable deposit', amount: deposit })
    billing.charge({ userId: order.user_id, orderId: order.id, kind: 'First payment', lines, dueOn: addDays(order.delivery_date, -1) })
  }

  function release(order, status) {
    setStatus(order.id, status)
    itemsOf(order.id).forEach((i) => restock(i.product_id))
    db.prepare('UPDATE order_items SET status = ? WHERE order_id = ?').run(status, order.id)
  }
  // Gives back money up to what was paid, and the rest as the credit it was paid with.
  function giveBack(order, amount, label) {
    const paid = billing.firstPayment(order.id)
    const already = -db.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM bills WHERE order_id = ? AND status = 'Refunded'").get(order.id).n
    const money = Math.min(amount, Math.max(0, (paid?.amount ?? 0) - already))
    if (money) billing.refund({ userId: order.user_id, orderId: order.id, kind: 'Refund', lines: [{ label, amount: -money }] })
    billing.addCredit(order.user_id, amount - money, label)
  }
  const closeIfDone = (orderId) => {
    if (itemsOf(orderId).every((i) => ['Returned', 'Rejected'].includes(i.status))) setStatus(orderId, 'Closed')
  }

  return {
    view, teamView, find, restock, closeIfDone, itemsOf,
    forUser: (userId) => db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(userId).map(view),
    forTeam: () => db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 300').all().map(teamView),

    // One of the customer's rented pieces
    rental(user, id) {
      const item = db.prepare('SELECT i.*, o.user_id, o.pin FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.id = ?').get(Number(id) || 0)
      if (!item || item.user_id !== user.id) throw new Problem(404, 'Rental not found.')
      return item
    },

    create(user, body) {
      if (!user.name || !user.email) throw new Problem(403, 'Add your name and email first.')
      const f = Object.fromEntries(['requestId', 'name', 'phone', 'address', 'pin', 'deliveryDate', 'slot'].map((k) => [k, text(body[k])]))
      const fields = {}
      if (f.name.length < 2 || f.name.length > 80) fields.name = 'Enter your full name.'
      if (!isPhone(f.phone)) fields.phone = 'Enter a 10-digit Indian mobile number.'
      if (f.address.length < 10 || f.address.length > 300) fields.address = 'Enter the full delivery address.'
      if (!catalogue.areaFor(f.pin)) fields.pin = 'We don’t deliver to this PIN code yet.'
      catalogue.checkSlot(f.deliveryDate, f.slot, fields, ['deliveryDate', 'slot'])
      checkFields(fields)
      if (!/^[\w-]{16,64}$/.test(f.requestId)) throw new Problem(400, 'Reload the page and try again.')

      return transaction(db, () => {
        // The same form sent twice returns the first order instead of making another.
        const earlier = db.prepare('SELECT * FROM orders WHERE request_id = ?').get(f.requestId)
        if (earlier) {
          if (earlier.user_id !== user.id) throw new Problem(409, 'Reload the page and try again.')
          return { order: view(earlier), created: false }
        }
        const q = catalogue.price(body.items, body.coupon)
        if (q.couponError) throw new Problem(400, q.couponError)
        if (!catalogue.checkSlot(f.deliveryDate, f.slot, {})) throw new Problem(409, 'That slot just filled up. Choose another one.', { slot: 'This slot is full.' })
        const take = db.prepare('UPDATE products SET stock = stock - 1 WHERE id = ? AND stock > 0')
        const missing = q.lines.filter((l) => take.run(l.id).changes === 0)
        if (missing.length) throw new Problem(409, `Out of stock: ${missing.map((l) => l.name).join(', ')}. Remove it to continue.`)

        const { lastInsertRowid: id } = db.prepare(`INSERT INTO orders
          (number, request_id, status, user_id, name, phone, email, address, pin, delivery_date, slot, coupon, rent, gst, discount, first_month, monthly, created_at)
          VALUES (?, ?, 'Requested', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(newNumber('FN'), f.requestId, user.id, f.name, f.phone, user.email, f.address, f.pin, f.deliveryDate, f.slot, q.coupon, q.rent, q.gst, q.discount, q.firstMonth, q.monthly, stamp())
        const line = db.prepare('INSERT INTO order_items (order_id, product_id, name, months, rent, discount) VALUES (?, ?, ?, ?, ?, ?)')
        q.lines.forEach((l) => line.run(id, l.id, l.name, l.months, l.rent, l.discount))
        db.prepare('INSERT INTO addresses (user_id, address, pin, used_at) VALUES (?, ?, ?, ?) ON CONFLICT DO UPDATE SET used_at = excluded.used_at').run(user.id, f.address, f.pin, stamp())
        db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(user.id)
        db.prepare("UPDATE users SET coupon = '' WHERE id = ?").run(user.id)

        const check = accounts.lastIdCheck(user.id)
        if (check?.status === 'Approved') askForPayment(db.prepare('SELECT * FROM orders WHERE id = ?').get(id), check.deposit_needed)
        return { order: view(db.prepare('SELECT * FROM orders WHERE id = ?').get(id)), created: true }
      })
    },

    // Free until the furniture is delivered. After that, items are returned instead.
    cancel: (order) => transaction(db, () => {
      if (!['Requested', 'To pay', 'Confirmed'].includes(order.status)) throw new Problem(409, `This request is already ${order.status.toLowerCase()}.`)
      const bill = billing.firstPayment(order.id)
      release(order, 'Cancelled')
      if (bill?.status === 'Due') billing.void(bill)
      if (bill?.status === 'Paid') giveBack(order, bill.amount + billing.creditUsed(bill), 'Cancelled before delivery')
    }),

    // Unpaid requests stop holding furniture and a crew once it is too late to deliver them.
    expireUnpaid: () => transaction(db, () => {
      for (const order of db.prepare("SELECT * FROM orders WHERE status IN ('Requested', 'To pay') AND delivery_date <= ?").all(today())) {
        const bill = billing.firstPayment(order.id)
        release(order, 'Expired')
        if (bill?.status === 'Due') billing.void(bill)
      }
    }),

    decideIdCheck: (admin, id, body) => transaction(db, () => {
      const check = db.prepare('SELECT * FROM id_checks WHERE id = ?').get(Number(id) || 0)
      if (!check) throw new Problem(404, 'ID check not found.')
      if (check.status !== 'Pending') throw new Problem(409, 'This ID check is already decided.')
      const reason = text(body.reason).slice(0, 300)
      if (!body.approve && reason.length < 5) throw new Problem(400, 'Tell the customer what to correct.', { reason: 'Say what didn’t match.' })
      db.prepare('UPDATE id_checks SET status = ?, reason = ?, deposit_needed = ?, decided_at = ?, decided_by = ? WHERE id = ?')
        .run(body.approve ? 'Approved' : 'Rejected', body.approve ? '' : reason, Number(Boolean(body.approve && body.deposit)), stamp(), admin.id, check.id)
      if (body.approve) {
        db.prepare("SELECT * FROM orders WHERE user_id = ? AND status = 'Requested' ORDER BY id").all(check.user_id).forEach((o) => askForPayment(o, Boolean(body.deposit)))
      }
    }),

    // The crew has brought the furniture. A late delivery earns credit for each day past the slot.
    delivered: (number) => transaction(db, () => {
      const order = find(number)
      if (order.status !== 'Confirmed') throw new Problem(409, 'Only a paid order can be delivered.')
      db.prepare("UPDATE orders SET status = 'Delivered', delivered_on = ? WHERE id = ?").run(today(), order.id)
      db.prepare("UPDATE order_items SET status = 'To check' WHERE order_id = ?").run(order.id)
      const late = daysBetween(order.delivery_date, today())
      if (late > 0) billing.addCredit(order.user_id, late * LATE_DELIVERY_CREDIT, `Delivered ${late} ${late === 1 ? 'day' : 'days'} late`)
    }),

    // The customer accepts or sends back each piece. Rent starts only on what is accepted.
    inspect: (user, number, decisions) => transaction(db, () => {
      const order = find(number, user)
      if (order.status !== 'Delivered') throw new Problem(409, order.status === 'Active' ? 'You already checked this delivery.' : 'This order hasn’t been delivered yet.')
      const items = itemsOf(order.id)
      if (!items.every((i) => ['accept', 'reject'].includes(decisions?.[i.id]))) throw new Problem(400, 'Choose accept or send back for every piece.')
      const rejected = items.filter((i) => decisions[i.id] === 'reject')
      for (const i of items) {
        if (decisions[i.id] === 'accept') {
          db.prepare("UPDATE order_items SET status = 'Active', starts_on = ?, ends_on = ?, paid_through = ? WHERE id = ?").run(today(), addMonths(today(), i.months), addMonths(today(), 1), i.id)
        } else {
          db.prepare("UPDATE order_items SET status = 'Rejected' WHERE id = ?").run(i.id)
          restock(i.product_id)
        }
      }
      setStatus(order.id, rejected.length === items.length ? 'Closed' : 'Active')
      if (rejected.length) {
        const bill = billing.firstPayment(order.id)
        const paid = bill.amount + billing.creditUsed(bill)
        const share = rejected.reduce((s, i) => s + withGst(i.rent - i.discount) + i.deposit, 0)
        giveBack(order, rejected.length === items.length ? paid : Math.min(paid, share), `Sent back at the door: ${rejected.map((i) => i.name).join(', ')}`)
      }
    }),

    renewalOptions(item) {
      if (item.status !== 'Active') throw new Problem(409, 'Only a piece you are renting can be renewed.')
      if (item.renewal_from > today()) throw new Problem(409, 'This piece is already renewed.')
      // After the term has ended the rental carries on month by month, so a new term starts on the next bill date.
      const from = item.ends_on > today() ? item.ends_on : item.paid_through
      return TERMS.map((t) => {
        const rent = catalogue.rentFor(item.product_id, t.months)
        return { months: t.months, from, endsOn: addMonths(from, t.months), rent, monthly: withGst(rent) }
      })
    },
    renew(item, months, agreedRent) {
      const option = this.renewalOptions(item).find((o) => o.months === months)
      if (!option) throw new Problem(400, 'Choose a term.')
      if (option.rent !== agreedRent) throw new Problem(409, 'The price has just changed. Look at the new one before you agree.')
      // An older renewal has started by now, so its rent becomes the current rent.
      const current = item.renewal_from ? item.renewal_rent : item.rent
      db.prepare('UPDATE order_items SET rent = ?, renewal_from = ?, renewal_rent = ?, ends_on = ? WHERE id = ?').run(current, option.from, option.rent, option.endsOn, item.id)
      return option
    },
  }
}
