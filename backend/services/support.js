import { transaction } from '../db.js'
import { FREE_MOVES_A_YEAR, REPAIR_HOURS } from '../seed.js'
import { Problem, checkFields, newNumber, text } from '../util.js'
import { withGst } from './catalogue.js'

const HOUR = 36e5
const TEAM = 'Furnova team'

// Every request has a named person and a deadline.
export function support({ db, now, config, catalogue, billing, orders }) {
  const stamp = (plusMs = 0) => new Date(now().getTime() + plusMs).toISOString()
  const say = (ticketId, author, fromTeam, body) => db.prepare('INSERT INTO ticket_messages (ticket_id, author, from_team, body, created_at) VALUES (?, ?, ?, ?, ?)').run(ticketId, author, Number(fromTeam), body, stamp())
  const message = (body, field = 'detail') => {
    const m = text(body)
    if (m.length < 5 || m.length > 2000) throw new Problem(400, 'Check the highlighted details.', { [field]: m.length > 2000 ? 'Use 2,000 characters or fewer.' : 'Add a little more detail.' })
    return m
  }
  // The team member with the fewest open requests
  function owner() {
    const team = db.prepare("SELECT phone, name FROM users WHERE name <> ''").all().filter((u) => config.adminPhones.includes(u.phone))
    const open = (name) => db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE owner = ? AND status = 'Open'").get(name).n
    return team.map((u) => ({ name: u.name, open: open(u.name) })).sort((a, b) => a.open - b.open)[0]?.name ?? TEAM
  }

  const view = (t) => ({
    number: t.number, kind: t.kind, status: t.status, owner: t.owner, dueAt: t.due_at, createdAt: t.created_at, resolvedAt: t.resolved_at,
    overdue: t.status === 'Open' && t.due_at < stamp(),
    order: t.order_id ? db.prepare('SELECT number FROM orders WHERE id = ?').get(t.order_id).number : null,
    item: t.item_id ? db.prepare('SELECT name FROM order_items WHERE id = ?').get(t.item_id).name : null,
    bill: t.bill_id ? db.prepare('SELECT number FROM bills WHERE id = ?').get(t.bill_id).number : null,
    move: t.move_date ? { address: t.move_address, pin: t.move_pin, date: t.move_date, slot: t.move_slot } : null,
    messages: db.prepare('SELECT author, from_team AS fromTeam, body, created_at AS createdAt FROM ticket_messages WHERE ticket_id = ? ORDER BY id').all(t.id).map((m) => ({ ...m, fromTeam: Boolean(m.fromTeam) })),
  })
  const find = (number, user) => {
    const ticket = db.prepare('SELECT * FROM tickets WHERE number = ?').get(text(number))
    if (!ticket || (user && ticket.user_id !== user.id)) throw new Problem(404, 'Support request not found.')
    return ticket
  }
  const customerName = (ticket) => db.prepare('SELECT name, email, phone FROM users WHERE id = ?').get(ticket.user_id)

  // Each kind returns the columns it needs.
  const KINDS = {
    Question: () => ({}),
    Repair(user, body) {
      const item = orders.rental(user, body.item)
      if (!['Active', 'Return booked'].includes(item.status)) throw new Problem(409, 'You can ask for a repair on a piece you are renting now.')
      if (db.prepare("SELECT 1 FROM tickets WHERE item_id = ? AND kind = 'Repair' AND status = 'Open'").get(item.id)) throw new Problem(409, 'A repair is already open for this piece. Add a message to it instead.')
      return { item_id: item.id, order_id: item.order_id }
    },
    Move(user, body) {
      const order = orders.find(body.order, user)
      if (order.status !== 'Active') throw new Problem(409, 'You can move furniture you are renting now.')
      const f = { address: text(body.address), pin: text(body.pin), date: text(body.date), slot: text(body.slot) }
      const fields = {}
      if (f.address.length < 10 || f.address.length > 300) fields.address = 'Enter the full new address.'
      if (!catalogue.areaFor(f.pin)) fields.pin = 'We don’t deliver to this PIN code yet.'
      const open = catalogue.checkSlot(f.date, f.slot, fields)
      checkFields(fields)
      if (!open) throw new Problem(409, 'That slot just filled up. Choose another one.', { slot: 'This slot is full.' })
      const used = db.prepare("SELECT COUNT(*) AS n FROM tickets WHERE user_id = ? AND kind = 'Move' AND created_at > ?").get(user.id, stamp(-365 * 24 * HOUR)).n
      if (used >= FREE_MOVES_A_YEAR) throw new Problem(409, 'You have used this year’s free move. Send us a question and we’ll tell you the price first.')
      return { order_id: order.id, move_address: f.address, move_pin: f.pin, move_date: f.date, move_slot: f.slot, due_at: new Date(`${f.date}T18:00:00+05:30`).toISOString() }
    },
    Dispute(user, body) {
      const bill = billing.byNumber(user, text(body.bill))
      if (db.prepare("SELECT 1 FROM tickets WHERE bill_id = ? AND status = 'Open'").get(bill.id)) throw new Problem(409, 'You already asked about this bill. Add a message to that request instead.')
      return { bill_id: bill.id, order_id: bill.order_id }
    },
  }

  return {
    view, find,
    forUser: (userId) => db.prepare('SELECT * FROM tickets WHERE user_id = ? ORDER BY id DESC').all(userId).map(view),
    forTeam: () => db.prepare("SELECT * FROM tickets ORDER BY status = 'Open' DESC, due_at LIMIT 300").all().map((t) => ({ ...view(t), customer: customerName(t) })),

    open: (user, body) => transaction(db, () => {
      if (!Object.hasOwn(KINDS, body.kind)) throw new Problem(400, 'Choose what you need help with.')
      const detail = body.kind === 'Move' && !text(body.detail) ? 'Please move my furniture to the new address.' : message(body.detail)
      const row = { due_at: stamp(REPAIR_HOURS * HOUR), ...KINDS[body.kind](user, body) }
      const { lastInsertRowid: id } = db.prepare(`INSERT INTO tickets (number, user_id, order_id, item_id, bill_id, kind, status, owner, move_address, move_pin, move_date, move_slot, due_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?, ?)`)
        .run(newNumber('HP'), user.id, row.order_id ?? null, row.item_id ?? null, row.bill_id ?? null, body.kind, owner(), row.move_address ?? null, row.move_pin ?? null, row.move_date ?? null, row.move_slot ?? null, row.due_at, stamp())
      say(id, user.name, false, detail)
      return view(db.prepare('SELECT * FROM tickets WHERE id = ?').get(id))
    }),
    reply(ticket, author, fromTeam, body) {
      if (ticket.status !== 'Open') throw new Problem(409, 'This request is closed. Open a new one.')
      say(ticket.id, author, fromTeam, message(body, 'body'))
    },

    resolve: (admin, number, body) => transaction(db, () => {
      const ticket = find(number)
      if (ticket.status !== 'Open') throw new Problem(409, 'This request is already closed.')
      const note = message(body.body, 'body')
      db.prepare("UPDATE tickets SET status = 'Resolved', resolved_at = ? WHERE id = ?").run(stamp(), ticket.id)
      say(ticket.id, admin.name, true, note)
      if (ticket.kind === 'Move') db.prepare('UPDATE orders SET address = ?, pin = ? WHERE id = ?').run(ticket.move_address, ticket.move_pin, ticket.order_id)
      // An appliance that took longer than 48 hours costs no rent for the extra days.
      if (ticket.kind === 'Repair' && ticket.due_at < stamp()) {
        const item = db.prepare("SELECT i.* FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.id = ? AND p.category = 'appliances'").get(ticket.item_id)
        const days = Math.ceil((now().getTime() - Date.parse(ticket.due_at)) / (24 * HOUR))
        if (item) {
          billing.addCredit(ticket.user_id, Math.round((withGst(item.rent) / 30) * days), `${item.name}: ${days} ${days === 1 ? 'day' : 'days'} without rent while it was being fixed`)
          billing.useCredit(ticket.user_id, ticket.order_id)
        }
      }
    }),
  }
}

// Photos of the exact piece, with every mark on record. Only the customer renting it and the team can see them.
export function conditionPhotos({ db, now }) {
  const TYPES = [['image/jpeg', [0xff, 0xd8, 0xff]], ['image/png', [0x89, 0x50, 0x4e, 0x47]], ['image/webp', [0x52, 0x49, 0x46, 0x46]]]
  return {
    add(itemId, data, note) {
      const item = db.prepare('SELECT * FROM order_items WHERE id = ?').get(Number(itemId) || 0)
      if (!item) throw new Problem(404, 'That piece was not found.')
      if (['Cancelled', 'Expired', 'Returned', 'Rejected'].includes(item.status)) throw new Problem(409, 'This piece isn’t with the customer any more.')
      // The type is read from the file itself, not from what the browser says it is.
      const type = Buffer.isBuffer(data) && TYPES.find(([, start]) => start.every((b, i) => data[i] === b))?.[0]
      if (!type) throw new Problem(400, 'Choose a JPEG, PNG or WebP photo.')
      if (db.prepare('SELECT COUNT(*) AS n FROM condition_photos WHERE item_id = ?').get(item.id).n >= 8) throw new Problem(409, 'A piece can have up to 8 photos.')
      db.prepare('INSERT INTO condition_photos (item_id, note, type, data, created_at) VALUES (?, ?, ?, ?, ?)').run(item.id, text(note).slice(0, 200), type, data, now().toISOString())
    },
    get(id, user, isAdmin) {
      const photo = db.prepare('SELECT p.type, p.data, o.user_id FROM condition_photos p JOIN order_items i ON i.id = p.item_id JOIN orders o ON o.id = i.order_id WHERE p.id = ?').get(Number(id) || 0)
      if (!photo || (photo.user_id !== user.id && !isAdmin)) throw new Problem(404, 'Photo not found.')
      return photo
    },
    // Once the customer has checked the delivery, the record can't be changed.
    remove(id) {
      const photo = db.prepare('SELECT p.id, i.status FROM condition_photos p JOIN order_items i ON i.id = p.item_id WHERE p.id = ?').get(Number(id) || 0)
      if (!photo) throw new Problem(404, 'Photo not found.')
      if (!['Reserved', 'To check'].includes(photo.status)) throw new Problem(409, 'The customer has already agreed to this record.')
      db.prepare('DELETE FROM condition_photos WHERE id = ?').run(photo.id)
    },
  }
}
