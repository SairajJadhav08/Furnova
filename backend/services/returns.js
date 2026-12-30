import { transaction } from '../db.js'
import { Problem, checkFields, indiaDay, text } from '../util.js'

export const REASONS = { done: 'I don’t need it any more', job: 'My job moved', other: 'Something else' }

export function returns({ db, now, catalogue, billing, orders }) {
  const pick = (user, ids) => {
    if (!Array.isArray(ids) || !ids.length || ids.length > 60) throw new Problem(400, 'Choose at least one piece.')
    const items = [...new Set(ids)].map((id) => orders.rental(user, id))
    if (items.some((i) => !['Active', 'Return booked'].includes(i.status))) throw new Problem(409, 'One of these pieces isn’t being rented now.')
    if (new Set(items.map((i) => i.order_id)).size > 1) throw new Problem(400, 'Book pieces from different orders as separate pickups.')
    return items
  }
  function plan(user, body) {
    const items = pick(user, body.items)
    const date = text(body.date)
    const slot = text(body.slot)
    const reason = text(body.reason)
    const fields = {}
    const open = catalogue.checkSlot(date, slot, fields)
    if (!Object.hasOwn(REASONS, reason)) fields.reason = 'Choose a reason.'
    return { items, date, slot, reason, fields, open }
  }
  const quote = ({ items, date, reason }) => {
    const parts = items.map((i) => ({ id: i.id, name: i.name, ...billing.settlement(i, date, { jobMove: reason === 'job' }) }))
    const total = parts.reduce((s, p) => s + p.total, 0)
    return { items: parts, total, summary: billing.describe(total) }
  }

  return {
    // The final bill, shown before the customer confirms.
    quote(user, body) {
      const p = plan(user, body)
      delete p.fields.slot
      checkFields(p.fields)
      return quote(p)
    },
    // Also moves a pickup that is already booked: rent then runs to the new date.
    book: (user, body) => transaction(db, () => {
      const p = plan(user, body)
      checkFields(p.fields)
      const same = p.items.every((i) => i.return_on === p.date && i.return_slot === p.slot)
      if (!p.open && !same) throw new Problem(409, 'That slot just filled up. Choose another one.', { slot: 'This slot is full.' })
      const save = db.prepare("UPDATE order_items SET status = 'Return booked', return_on = ?, return_slot = ?, return_reason = ? WHERE id = ?")
      p.items.forEach((i) => save.run(p.date, p.slot, REASONS[p.reason], i.id))
      return quote(p)
    }),
    cancel: (user, ids) => transaction(db, () => {
      const items = pick(user, ids)
      if (items.some((i) => i.status !== 'Return booked')) throw new Problem(409, 'There is no pickup booked for this piece.')
      if (items.some((i) => i.return_on <= indiaDay(now()))) throw new Problem(409, 'The pickup date has come, so it can’t be cancelled. Ask us for help instead.')
      const save = db.prepare("UPDATE order_items SET status = 'Active', return_on = NULL, return_slot = NULL, return_reason = NULL WHERE id = ?")
      items.forEach((i) => save.run(i.id))
    }),

    // The team, at pickup. Rent stopped on the booked date even if the crew came later.
    collect: (id, body) => transaction(db, () => {
      const item = db.prepare('SELECT i.*, o.user_id FROM order_items i JOIN orders o ON o.id = i.order_id WHERE i.id = ?').get(Number(id) || 0)
      if (!item || item.status !== 'Return booked') throw new Problem(409, 'There is no pickup booked for this piece.')
      const damage = body.damage || 0
      const damageNote = text(body.damageNote).slice(0, 200)
      const fields = {}
      if (!Number.isInteger(damage) || damage < 0 || damage > 100000) fields.damage = 'Enter a whole number, 0 or more.'
      if (damage > 0 && damageNote.length < 5) fields.damageNote = 'Say what is damaged. The customer sees this.'
      checkFields(fields)
      const { lines, total } = billing.settlement(item, item.return_on, { jobMove: item.return_reason === REASONS.job && body.proofSeen === true, damage, damageNote })
      const bill = { userId: item.user_id, orderId: item.order_id, kind: 'Final bill', lines: lines.map((l) => ({ ...l, label: `${item.name}: ${l.label}` })) }
      db.prepare("UPDATE order_items SET status = 'Returned', returned_on = ? WHERE id = ?").run(indiaDay(now()), item.id)
      orders.restock(item.product_id)
      if (total < 0) billing.refund(bill)
      else if (lines.length) billing.charge({ ...bill, dueOn: indiaDay(now()) })
      orders.closeIfDone(item.order_id)
    }),
  }
}
