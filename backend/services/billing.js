import { transaction } from '../db.js'
import { Problem, addMonths, daysBetween, indiaDay, inr, newNumber, showDay } from '../util.js'
import { withGst } from './catalogue.js'

const sum = (lines) => lines.reduce((s, l) => s + l.amount, 0)
export const METHODS = ['UPI', 'Card']

// The bill date after `date`, counted from the day the rent started, so a rental that began on the 31st doesn't drift.
const nextBillDate = (startsOn, date) => {
  let n = 1
  while (addMonths(startsOn, n) <= date) n++
  return { from: addMonths(startsOn, n - 1), to: addMonths(startsOn, n) }
}
const rentOn = (item, date) => (item.renewal_from && date >= item.renewal_from ? item.renewal_rent : item.rent)
// Rent before GST for part of one billing month
const rentBetween = (item, from, to) => {
  const month = nextBillDate(item.starts_on, from)
  return Math.round((rentOn(item, from) * daysBetween(from, to)) / daysBetween(month.from, month.to))
}

// No real payment provider is connected. A payment here is recorded as a test and no money moves.
// To take real money, call the provider from pay() and mark the bill paid only after it confirms.
export function billing({ db, now }) {
  const today = () => indiaDay(now())
  const billById = (id) => db.prepare('SELECT * FROM bills WHERE id = ?').get(id)
  const balance = (userId) => db.prepare('SELECT COALESCE(SUM(amount), 0) AS n FROM credits WHERE user_id = ?').get(userId).n
  const addCredit = (userId, amount, reason) => {
    if (amount) db.prepare('INSERT INTO credits (user_id, amount, reason, created_at) VALUES (?, ?, ?, ?)').run(userId, amount, reason, now().toISOString())
  }

  function insert({ userId, orderId, kind, lines, amount, status, dueOn }) {
    const { lastInsertRowid } = db.prepare('INSERT INTO bills (number, user_id, order_id, kind, lines, amount, status, due_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(newNumber('BL'), userId, orderId, kind, JSON.stringify(lines), amount, status, dueOn, now().toISOString())
    return billById(lastInsertRowid)
  }
  function markPaid(bill, method) {
    db.prepare("UPDATE bills SET status = 'Paid', method = ?, reference = ?, paid_at = ? WHERE id = ?").run(method, newNumber('TEST'), now().toISOString(), bill.id)
    if (bill.kind === 'First payment') db.prepare("UPDATE orders SET status = 'Confirmed' WHERE id = ? AND status = 'To pay'").run(bill.order_id)
  }
  // Credit pays bills on its own: first this order's, then the oldest.
  function useCredit(userId, orderId = 0) {
    for (const bill of db.prepare("SELECT * FROM bills WHERE user_id = ? AND status = 'Due' ORDER BY order_id = ? DESC, due_on, id").all(userId, orderId)) {
      const used = Math.min(balance(userId), bill.amount)
      if (used <= 0) return
      addCredit(userId, -used, `Used on ${bill.number}`)
      const lines = [...JSON.parse(bill.lines), { label: 'Credit', amount: -used, credit: true }]
      db.prepare('UPDATE bills SET lines = ?, amount = ? WHERE id = ?').run(JSON.stringify(lines), bill.amount - used, bill.id)
      if (used === bill.amount) markPaid(bill, 'Credit')
    }
  }
  function charge(bill) {
    const made = insert({ ...bill, amount: sum(bill.lines), status: 'Due' })
    useCredit(bill.userId, bill.orderId)
    return billById(made.id)
  }
  // lines add up to a negative number: what the customer gets back. Unpaid bills on the same order are settled first.
  function refund({ userId, orderId, kind, lines }) {
    const owed = -sum(lines)
    const unpaid = db.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM bills WHERE order_id = ? AND status = 'Due'").get(orderId).n
    const kept = Math.min(owed, unpaid)
    const all = kept ? [...lines, { label: 'Put towards your unpaid bills', amount: kept }] : lines
    const made = insert({ userId, orderId, kind, lines: all, amount: -(owed - kept), status: 'Refunded', dueOn: today() })
    db.prepare('UPDATE bills SET method = ?, reference = ?, paid_at = ? WHERE id = ?').run(owed > kept ? 'Test refund' : 'Credit', newNumber('TEST'), now().toISOString(), made.id)
    addCredit(userId, kept, `From ${made.number}`)
    useCredit(userId, orderId)
    return billById(made.id)
  }
  const creditUsed = (bill) => -sum(JSON.parse(bill.lines).filter((l) => l.credit))

  const view = (b) => ({
    number: b.number, kind: b.kind, lines: JSON.parse(b.lines), amount: b.amount, status: b.status, dueOn: b.due_on, method: b.method, reference: b.reference, paidAt: b.paid_at,
    order: db.prepare('SELECT number FROM orders WHERE id = ?').get(b.order_id).number,
    overdue: b.status === 'Due' && b.due_on < today(),
  })

  return {
    balance, addCredit, useCredit, charge, refund, view, creditUsed,
    forUser: (userId) => db.prepare("SELECT * FROM bills WHERE user_id = ? AND status <> 'Void' ORDER BY id DESC").all(userId).map(view),
    forOrder: (orderId) => db.prepare("SELECT * FROM bills WHERE order_id = ? AND status <> 'Void' ORDER BY id DESC").all(orderId).map(view),
    firstPayment: (orderId) => db.prepare("SELECT * FROM bills WHERE order_id = ? AND kind = 'First payment' AND status <> 'Void'").get(orderId),
    byNumber(user, number) {
      const bill = db.prepare('SELECT * FROM bills WHERE number = ? AND user_id = ?').get(number, user.id)
      if (!bill) throw new Problem(404, 'Bill not found.')
      return bill
    },
    // Cancels an unpaid bill and gives back any credit it had used.
    void(bill) {
      db.prepare("UPDATE bills SET status = 'Void' WHERE id = ?").run(bill.id)
      addCredit(bill.user_id, creditUsed(bill), `Back from ${bill.number}`)
    },
    pay(user, number, method) {
      if (!METHODS.includes(method)) throw new Problem(400, 'Choose UPI or card.')
      return transaction(db, () => {
        const bill = this.byNumber(user, number)
        if (bill.status === 'Paid') return view(bill) // a second click changes nothing
        if (bill.status !== 'Due') throw new Problem(409, 'This bill can’t be paid any more.')
        markPaid(bill, method)
        return view(billById(bill.id))
      })
    },

    // Rent is billed a month ahead. Once a return is booked, it is billed only up to the pickup date.
    billRent() {
      const due = db.prepare(`SELECT i.*, o.user_id, o.number FROM order_items i JOIN orders o ON o.id = i.order_id
        WHERE i.status IN ('Active', 'Return booked') AND i.paid_through <= ? AND (i.return_on IS NULL OR i.paid_through < i.return_on)
        ORDER BY i.paid_through, i.id`)
      for (let items = due.all(today()); items.length; items = due.all(today())) {
        const first = items[0]
        const group = items.filter((i) => i.order_id === first.order_id && i.paid_through === first.paid_through)
        const lines = group.map((i) => {
          const { to } = nextBillDate(i.starts_on, i.paid_through)
          const until = i.return_on && i.return_on < to ? i.return_on : to
          db.prepare('UPDATE order_items SET paid_through = ? WHERE id = ?').run(until, i.id)
          return { label: `${i.name}, ${showDay(i.paid_through)} to ${showDay(until)}`, amount: rentBetween(i, i.paid_through, until) }
        })
        const rent = sum(lines)
        const bill = charge({ userId: first.user_id, orderId: first.order_id, kind: 'Monthly rent', dueOn: first.paid_through, lines: [...lines, { label: 'GST', amount: withGst(rent) - rent }] })
        const { autopay } = db.prepare('SELECT autopay FROM users WHERE id = ?').get(first.user_id)
        if (autopay && bill.status === 'Due') markPaid(bill, 'Autopay')
      }
    },

    // What one item costs or gives back when it is collected on `date`.
    settlement(item, date, { jobMove = false, damage = 0, damageNote = '' } = {}) {
      const lines = []
      if (date < item.paid_through) lines.push({ label: `Rent and GST you don’t use, ${showDay(date)} to ${showDay(item.paid_through)}`, amount: -withGst(this.rentSpan(item, date, item.paid_through)) })
      if (date > item.paid_through) lines.push({ label: `Rent and GST, ${showDay(item.paid_through)} to ${showDay(date)}`, amount: withGst(this.rentSpan(item, item.paid_through, date)) })
      if (date < item.ends_on) lines.push({ label: jobMove ? 'Early return, no fee because your job moved' : 'Early return, one month’s rent', amount: jobMove ? 0 : rentOn(item, date) })
      if (damage) lines.push({ label: `Damage: ${damageNote}`, amount: damage })
      if (item.deposit) lines.push({ label: 'Deposit returned', amount: -item.deposit })
      return { lines, total: sum(lines) }
    },
    rentSpan(item, from, to) {
      let total = 0
      for (let at = from; at < to;) {
        const { to: end } = nextBillDate(item.starts_on, at)
        const until = end < to ? end : to
        total += rentBetween(item, at, until)
        at = until
      }
      return total
    },
    describe: (total) => (total < 0 ? `${inr(-total)} back to you` : total ? `${inr(total)} to pay` : 'Nothing to pay'),
  }
}
