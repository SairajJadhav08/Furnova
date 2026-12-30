import { createContext, useContext, useEffect, useState } from 'react'
import { TERMS, productById } from './data.js'

const Store = createContext(null)
export const useStore = () => useContext(Store)

const KEY = 'rental-site'
const EMPTY = { months: 12, pin: '', area: '', coupon: '', list: [], wishlist: [], sent: [] }

// Anything saved by an older visit is checked against today's catalogue.
function load() {
  try {
    const s = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)) }
    const okTerm = (m) => TERMS.some((t) => t.months === m)
    return {
      months: okTerm(s.months) ? s.months : 12,
      pin: /^\d{6}$/.test(s.pin) && s.area ? s.pin : '',
      area: String(s.area),
      coupon: String(s.coupon),
      list: s.list.filter((l) => productById(l.id) && okTerm(l.months)),
      wishlist: s.wishlist.filter(productById),
      sent: s.sent.filter((x) => x?.number && x?.date),
    }
  } catch {
    return EMPTY
  }
}

export function StoreProvider({ children }) {
  const [state, setState] = useState(load)
  const patch = (change) => setState((s) => ({ ...s, ...change(s) }))
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch { /* private mode: the cart lasts for this visit only */ }
  }, [state])

  const value = {
    ...state,
    setMonths: (months) => patch(() => ({ months })),
    setPlace: (pin, area) => patch(() => ({ pin, area })),
    setCoupon: (coupon) => patch(() => ({ coupon })),
    has: (id) => state.list.some((l) => l.id === id),
    add: (ids) => patch((s) => ({
      list: [...s.list, ...ids.filter((id) => !s.list.some((l) => l.id === id)).map((id) => ({ id, months: s.months }))],
    })),
    remove: (id) => patch((s) => ({ list: s.list.filter((l) => l.id !== id) })),
    clear: () => patch(() => ({ list: [], coupon: '' })),
    // Only the number, date and count are kept in the browser, never contact details.
    remember: (o) => patch((s) => ({ sent: [{ number: o.number, date: o.deliveryDate, count: o.items.length }, ...s.sent.filter((x) => x.number !== o.number)].slice(0, 5) })),
    setItemMonths: (id, months) => patch((s) => ({ list: s.list.map((l) => (l.id === id ? { ...l, months } : l)) })),
    toggleWish: (id) => patch((s) => ({
      wishlist: s.wishlist.includes(id) ? s.wishlist.filter((x) => x !== id) : [...s.wishlist, id],
    })),
  }
  return <Store value={value}>{children}</Store>
}
