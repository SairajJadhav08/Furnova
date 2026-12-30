import { createHash, randomBytes, randomInt } from 'node:crypto'

// An error the visitor should see. `fields` maps a form field to its own message.
export class Problem extends Error {
  constructor(status, message, fields) {
    super(message)
    Object.assign(this, { status, fields })
  }
}
export const checkFields = (fields) => {
  if (Object.keys(fields).length) throw new Problem(400, 'Check the highlighted details.', fields)
}

export const text = (v) => (typeof v === 'string' ? v.trim() : '')
export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 120
export const isPhone = (v) => /^[6-9]\d{9}$/.test(v)
export const isPin = (v) => /^[1-9]\d{5}$/.test(v)
export const inr = (n) => `₹${Math.round(n).toLocaleString('en-IN')}`

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // no I, O, 0 or 1, which are easy to mix up
export const newNumber = (prefix) => `${prefix}-${Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('')}`
export const newToken = () => randomBytes(32).toString('base64url')
export const sha256 = (v) => createHash('sha256').update(v).digest('hex')

// Dates are calendar days in India (YYYY-MM-DD), whatever the server's own time zone is.
const DAY = 864e5
const india = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })
export const indiaDay = (date) => india.format(date)
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY)
// 31 January plus one month is the last day of February.
export const addMonths = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate()
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10)
}
export const showDay = (iso) => new Date(iso).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })
