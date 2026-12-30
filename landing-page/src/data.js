// Text for the site. Products, prices, bundles, offers and areas come from the backend (backend/seed.js).

// Change the name here and it updates across the site.
export const BRAND = 'Furnova'

export const GRADES = [
  { id: 'New', text: 'Never rented. You are the first to use it.' },
  { id: 'Like new', text: 'Rented before, with no marks you would notice.' },
  { id: 'Gently used', text: 'Small marks from normal use. Each one is photographed and listed.' },
]

export const PLANNER = [
  { id: 'bed', short: 'Bed', product: 'oak-bed' },
  { id: 'sofa', short: 'Sofa', product: 'green-sofa' },
  { id: 'wardrobe', short: 'Wardrobe', product: 'two-door-wardrobe' },
  { id: 'desk', short: 'Desk', product: 'walnut-desk' },
  { id: 'dining', short: 'Dining', product: 'round-dining' },
  { id: 'fridge', short: 'Fridge', product: 'fridge' },
  { id: 'washer', short: 'Washer', product: 'washer' },
  { id: 'ac', short: 'AC', product: 'ac' },
]

export const RULES = [
  { when: 'You leave before the term ends', what: 'One month’s rent per item, shown before you pay.' },
  { when: 'You leave because your job moved', what: 'No fee, with proof of the move.' },
  { when: 'An appliance breaks', what: 'If it isn’t fixed in 48 hours, its rent stops until it is.' },
  { when: 'We deliver late', what: '₹500 credit for each day past your slot.' },
  { when: 'Our pickup crew is late', what: 'Rent still stops on the date you booked.' },
  { when: 'You postpone a pickup', what: 'Rent continues until the new date.' },
  { when: 'You move within the city', what: 'One free move a year, including refitting.' },
  { when: 'Something gets damaged', what: 'Normal wear is free. For anything else you see the reason and the amount, and can dispute it.' },
  { when: 'Your term is about to end', what: 'Your account shows the new rent 30 days before. If you do nothing, you carry on month by month at the same rent.' },
  { when: 'You return everything', what: 'Undisputed deposit sent within 24 hours of pickup.' },
]

export const STEPS = [
  { title: 'Pick items and a term', text: 'Choose single pieces or a bundle, for 3 to 24 months. Every item can have its own term.' },
  { title: 'Verify your ID', text: 'We check it before taking any money. If something doesn’t match, you see why and can correct it.' },
  { title: 'Book a slot and pay', text: 'Your items and the crew are held while you pay by UPI or card. Autopay handles the months after.' },
  { title: 'Check each piece at the door', text: 'Compare it with its condition photos. Accept it or send it back. Rent starts only on what you accept.' },
  { title: 'Manage it online', text: 'Ask for a repair, a move or a renewal. Every request has a named person and a deadline.' },
  { title: 'Return and get your refund', text: 'Return one item or all of them. You see the final bill before you confirm the pickup.' },
]

export const FAQS = [
  { group: 'Paying', items: [
    { q: 'Do I have to pay a deposit?', a: 'It depends on your ID and risk check. Low-risk customers pay no deposit. Everyone else pays one month’s rent, refunded after pickup minus any agreed deductions.' },
    { q: 'What is included in the monthly price?', a: 'Rent and GST are shown as separate lines, along with delivery, fitting and any deposit. Nothing new is added later in checkout.' },
    { q: 'How do I pay each month?', a: 'You can pay each bill by UPI or card, or switch on autopay in your account for the months that follow.' },
  ] },
  { group: 'Delivery', items: [
    { q: 'Which areas do you deliver to?', a: 'We are starting in selected Bengaluru PIN codes. If yours isn’t covered yet, join the waitlist and we’ll use it to decide where to go next.' },
    { q: 'Is the furniture new?', a: 'Some pieces are new and some have been rented before. Every product shows a condition grade, and you see dated photos of your exact piece before it leaves the warehouse.' },
    { q: 'What if I don’t like a piece when it arrives?', a: 'If it doesn’t match its condition record, send it back at the door. We refund that item, and the rest of your order continues.' },
  ] },
  { group: 'During the rental', items: [
    { q: 'Who fixes things when they break?', a: 'We do. If an appliance isn’t fixed within 48 hours, its rent stops until it is repaired or replaced.' },
    { q: 'I’m moving to another flat. What happens?', a: 'You get one free move a year within the city, including taking the furniture apart and refitting it.' },
  ] },
  { group: 'Returning', items: [
    { q: 'Can I return only one item?', a: 'Yes. Each item has its own term and its own bill, so returning the desk doesn’t change anything for the bed.' },
    { q: 'What counts as damage?', a: 'Normal wear is free. For anything else, we compare photos from delivery and pickup, and your final bill shows the reason and the amount. You can dispute any bill.' },
    { q: 'When do I get my deposit back?', a: 'We send the undisputed amount within 24 hours of pickup. Your bank may take longer to show it.' },
  ] },
]

// Filled once by loadCatalogue() before the site is drawn.
export let GST_RATE = 0
export let TERMS = []
export let CATEGORIES = []
export let ROOMS = []
export let PRODUCTS = []
export let BUNDLES = []
export let OFFERS = []
export let AREAS = []
export let EARLIEST = ''

// Empty when one server runs both the website and the API. Set VITE_API_URL when the backend has its own address.
const API_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '').replace(/^(?!https?:\/\/)(?=.)/, 'https://')

const SESSION = 'rental-session'
const read = (key) => { try { return localStorage.getItem(key) } catch { return null } }
let token = read(SESSION)
export function setToken(value) {
  token = value
  try {
    if (value) localStorage.setItem(SESSION, value)
    else localStorage.removeItem(SESSION)
  } catch { /* private mode: signed in for this visit only */ }
}

async function send(path, body, method = body === undefined ? 'GET' : 'POST') {
  const file = body instanceof Blob
  const used = token
  let res
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      headers: { ...(used && { Authorization: `Bearer ${used}` }), ...(body !== undefined && { 'Content-Type': file ? body.type : 'application/json' }) },
      body: body === undefined || file ? body : JSON.stringify(body),
    })
  } catch {
    throw new Error('We can’t reach the server. Check your connection and try again.')
  }
  if (res.ok) return res
  const data = await res.json().catch(() => null)
  // The session has ended, so the store shows the visitor as signed out.
  if (res.status === 401 && used && used === token && !path.startsWith('/auth/')) {
    setToken(null)
    dispatchEvent(new Event('session-ended'))
  }
  throw Object.assign(new Error(data?.error ?? 'The server isn’t responding. Try again.'), { status: res.status, fields: data?.fields ?? {} })
}
export const api = async (path, body, method) => (await send(path, body, method)).json()
export const apiFile = async (path) => (await send(path)).blob()

export async function loadCatalogue() {
  const c = await api('/catalogue')
  GST_RATE = c.gstRate
  TERMS = c.terms
  CATEGORIES = c.categories
  ROOMS = c.rooms
  PRODUCTS = c.products
  BUNDLES = c.bundles
  OFFERS = c.offers
  AREAS = c.areas
  EARLIEST = c.earliestDelivery
}

// Who is signed in, with their saved cart. Null for a guest.
export async function loadSession() {
  if (!token) return null
  try {
    const [user, saved] = await Promise.all([api('/me'), api('/me/saved')])
    return { user, saved }
  } catch (error) {
    if (error.status === 401) return null
    throw error
  }
}

export const productById = (id) => PRODUCTS.find((x) => x.id === id)
export const rentFor = (id, months) =>
  Math.round(productById(id).rent * TERMS.find((t) => t.months === months).factor)
export const sumRent = (ids, months) => ids.reduce((s, id) => s + rentFor(id, months), 0)
export const withGst = (rent) => rent + Math.round(rent * GST_RATE)
export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN')
export const day = (iso, long) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
  timeZone: 'UTC', day: 'numeric', month: 'short', ...(long && { weekday: 'long', month: 'long' }),
})
export const time = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
export const areaName = (pin) => AREAS.find((a) => a.pin === pin)?.name ?? pin
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
