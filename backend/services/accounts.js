import { randomInt } from 'node:crypto'
import { transaction } from '../db.js'
import { Problem, checkFields, isEmail, isPhone, newToken, sha256, text } from '../util.js'

const SESSION_DAYS = 30
const SECOND = 1000
const DAY = 864e5
// perDay is for the whole site: a SIM can send only so many texts a day.
export const CODE = { minutes: 5, tries: 5, resendSeconds: 30, perHour: 5, perDay: 90 }
const ID_TYPES = ['Aadhaar', 'PAN', 'Passport', 'Driving licence']

// People sign in with their mobile number and a code sent to it. There are no passwords.
export function accounts({ db, now, config, sms }) {
  const stamp = (plusMs = 0) => new Date(now().getTime() + plusMs).toISOString()
  const byId = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id)
  const isAdmin = (user) => config.adminPhones.includes(user.phone)
  const lastIdCheck = (userId) => db.prepare('SELECT * FROM id_checks WHERE user_id = ? ORDER BY id DESC LIMIT 1').get(userId)
  const hashCode = (phone, code) => sha256(`${phone}:${code}`)

  const view = (u) => {
    const check = lastIdCheck(u.id)
    return {
      phone: u.phone, name: u.name, email: u.email, complete: Boolean(u.name && u.email), autopay: Boolean(u.autopay), isAdmin: isAdmin(u),
      idCheck: check ? { status: check.status, type: check.type, last4: check.last4, name: check.name, reason: check.reason, depositNeeded: Boolean(check.deposit_needed) } : null,
    }
  }
  const phoneFrom = (v) => {
    const phone = text(v)
    if (!isPhone(phone)) throw new Problem(400, 'Check the highlighted details.', { phone: 'Enter a 10-digit Indian mobile number.' })
    return phone
  }

  return {
    view, isAdmin, lastIdCheck,

    fromToken(token) {
      if (!token) return null
      return db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').get(sha256(token), stamp()) ?? null
    },

    // Step 1: send a code. The answer is the same whether or not the number has an account.
    async sendCode(body) {
      const phone = phoneFrom(body.phone)
      const code = String(randomInt(1_000_000)).padStart(6, '0')
      transaction(db, () => {
        const sent = db.prepare('SELECT COUNT(*) AS n, MAX(sent_at) AS last FROM code_sends WHERE phone = ? AND sent_at > ?').get(phone, stamp(-3600 * SECOND))
        const wait = sent.last ? Math.ceil((Date.parse(sent.last) + CODE.resendSeconds * SECOND - now().getTime()) / SECOND) : 0
        if (wait > 0) throw new Problem(429, `Wait ${wait} seconds before asking for another code.`)
        if (sent.n >= CODE.perHour) throw new Problem(429, 'That’s a lot of codes for one number. Try again in an hour.')
        if (db.prepare('SELECT COUNT(*) AS n FROM code_sends WHERE sent_at > ?').get(stamp(-DAY)).n >= CODE.perDay) throw new Problem(429, 'We can’t send any more codes today. Please try again tomorrow.')
        db.prepare('INSERT INTO code_sends VALUES (?, ?)').run(phone, stamp())
        // A new code replaces the old one.
        db.prepare('INSERT INTO codes VALUES (?, ?, 0, ?) ON CONFLICT DO UPDATE SET code_hash = excluded.code_hash, tries = 0, expires_at = excluded.expires_at')
          .run(phone, hashCode(phone, code), stamp(CODE.minutes * 60 * SECOND))
      })
      try {
        await sms(phone, `${code} is your Furnova code. It works for ${CODE.minutes} minutes. Don’t share it with anyone.`, CODE)
      } catch (error) {
        db.prepare('DELETE FROM codes WHERE phone = ? AND code_hash = ?').run(phone, hashCode(phone, code))
        if (error instanceof Problem) throw error
        console.error('Text could not be sent:', error.message)
        throw new Problem(502, 'We couldn’t send the code. Try again in a minute.')
      }
      return { resendIn: CODE.resendSeconds, minutes: CODE.minutes }
    },

    // Step 2: check the code. A new number gets an account, and is asked for a name and email next.
    verifyCode(body) {
      const phone = phoneFrom(body.phone)
      const code = text(body.code)
      const row = db.prepare('SELECT * FROM codes WHERE phone = ? AND expires_at > ?').get(phone, stamp())
      if (!row) throw new Problem(400, 'This code has expired. Ask for a new one.', { code: 'This code has expired.' })
      if (row.tries >= CODE.tries) throw new Problem(429, 'Too many wrong codes. Ask for a new one.', { code: 'Ask for a new code.' })
      if (row.code_hash !== hashCode(phone, code)) {
        db.prepare('UPDATE codes SET tries = tries + 1 WHERE phone = ?').run(phone)
        throw new Problem(400, 'That code isn’t right.', { code: 'Check the code and try again.' })
      }
      return transaction(db, () => {
        db.prepare('DELETE FROM codes WHERE phone = ?').run(phone) // works once
        db.prepare('INSERT OR IGNORE INTO users (phone, created_at) VALUES (?, ?)').run(phone, stamp())
        const user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone)
        // The number is proven, so requests made with it before accounts existed belong to this customer.
        db.prepare('UPDATE orders SET user_id = ? WHERE user_id IS NULL AND phone = ?').run(user.id, phone)
        // Only a hash of the token is stored, so a leaked database can't be used to sign in.
        const token = newToken()
        db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)').run(sha256(token), user.id, stamp(), stamp(SESSION_DAYS * DAY))
        return { token, user: view(user) }
      })
    },

    signOut: (token) => { db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token)) },
    signOutEverywhere: (user) => { db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id) },

    // Step 3 for a new customer, and later changes from the profile page
    updateProfile(user, body) {
      const next = {
        name: body.name === undefined ? user.name : text(body.name), email: body.email === undefined ? user.email : text(body.email).toLowerCase(),
        autopay: body.autopay === undefined ? user.autopay : Number(body.autopay === true),
      }
      const fields = {}
      if (next.name.length < 2 || next.name.length > 80) fields.name = 'Enter your full name.'
      if (!isEmail(next.email)) fields.email = 'Enter a valid email address.'
      checkFields(fields)
      db.prepare('UPDATE users SET name = ?, email = ?, autopay = ? WHERE id = ?').run(next.name, next.email, next.autopay, user.id)
      return view(byId(user.id))
    },

    addresses: (user) => db.prepare('SELECT id, address, pin FROM addresses WHERE user_id = ? ORDER BY used_at DESC').all(user.id),
    removeAddress: (user, id) => { db.prepare('DELETE FROM addresses WHERE id = ? AND user_id = ?').run(Number(id) || 0, user.id) },

    // No document or full number is stored: the crew looks at the original at the door.
    submitIdCheck(user, body) {
      const [type, last4, name] = [text(body.type), text(body.last4).toUpperCase(), text(body.name)]
      const fields = {}
      if (!ID_TYPES.includes(type)) fields.type = 'Choose an ID.'
      if (!/^[A-Z0-9]{4}$/.test(last4)) fields.last4 = 'Enter the last 4 characters of the ID number.'
      if (name.length < 2 || name.length > 80) fields.name = 'Enter the name shown on the ID.'
      checkFields(fields)
      const last = lastIdCheck(user.id)
      if (last && last.status !== 'Rejected') throw new Problem(409, last.status === 'Pending' ? 'Your ID is already being checked.' : 'Your ID is already verified.')
      db.prepare("INSERT INTO id_checks (user_id, type, last4, name, status, created_at) VALUES (?, ?, ?, ?, 'Pending', ?)").run(user.id, type, last4, name, stamp())
    },
    clearExpired() {
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(stamp())
      db.prepare('DELETE FROM codes WHERE expires_at <= ?').run(stamp())
      db.prepare('DELETE FROM code_sends WHERE sent_at <= ?').run(stamp(-DAY))
    },
  }
}
