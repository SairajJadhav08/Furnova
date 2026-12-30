import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { TERMS, api, productById, setToken } from './data.js'

const Store = createContext(null)
export const useStore = () => useContext(Store)

const KEY = 'rental-site'
const EMPTY = { months: 12, pin: '', area: '', coupon: '', list: [], wishlist: [] }
const okTerm = (m) => TERMS.some((t) => t.months === m)

// Anything saved by an older visit is checked against today's catalogue.
function load(saved) {
  try {
    const s = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY)), ...saved }
    return {
      months: okTerm(s.months) ? s.months : 12,
      pin: /^\d{6}$/.test(s.pin) && s.area ? s.pin : '',
      area: String(s.area),
      coupon: String(s.coupon),
      list: s.list.filter((l) => productById(l.id) && okTerm(l.months)),
      wishlist: s.wishlist.filter(productById),
    }
  } catch {
    return { ...EMPTY, ...saved }
  }
}
const toSave = ({ list, wishlist, coupon }) => ({ list, wishlist, coupon })

export function StoreProvider({ session, children }) {
  const [user, setUser] = useState(session?.user ?? null)
  const [state, setState] = useState(() => load(session?.saved))
  const synced = useRef(session ? JSON.stringify(toSave(load(session.saved))) : '')
  const patch = (change) => setState((s) => ({ ...s, ...change(s) }))

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch { /* private mode: the cart lasts for this visit only */ }
  }, [state])

  // A signed-in customer's cart and wishlist are also kept in their account.
  const saved = JSON.stringify(toSave(state))
  useEffect(() => {
    if (!user || saved === synced.current) return undefined
    const timer = setTimeout(() => {
      api('/me/saved', JSON.parse(saved), 'PUT').then(() => { synced.current = saved }, () => {}) // sent again with the next change
    }, 400)
    return () => clearTimeout(timer)
  }, [saved, Boolean(user)])

  const forget = () => {
    setUser(null)
    synced.current = ''
    patch(() => ({ list: [], wishlist: [], coupon: '' }))
  }
  useEffect(() => {
    addEventListener('session-ended', forget)
    return () => removeEventListener('session-ended', forget)
  }, [])

  const value = {
    ...state,
    user,
    setUser,
    // What the guest had in the cart is added to what the account already had.
    signIn: async (session) => {
      setToken(session.token)
      const merged = await api('/me/saved/merge', toSave(state)).catch(() => null)
      if (merged) {
        synced.current = JSON.stringify(toSave(merged))
        patch(() => merged)
      }
      setUser(session.user)
    },
    signOut: () => {
      api('/auth/logout', {}).catch(() => {})
      setToken(null)
      forget()
    },
    setMonths: (months) => patch(() => ({ months })),
    setPlace: (pin, area) => patch(() => ({ pin, area })),
    setCoupon: (coupon) => patch(() => ({ coupon })),
    has: (id) => state.list.some((l) => l.id === id),
    add: (ids) => patch((s) => ({
      list: [...s.list, ...ids.filter((id) => !s.list.some((l) => l.id === id)).map((id) => ({ id, months: s.months }))],
    })),
    remove: (id) => patch((s) => ({ list: s.list.filter((l) => l.id !== id) })),
    clear: () => patch(() => ({ list: [], coupon: '' })),
    setItemMonths: (id, months) => patch((s) => ({ list: s.list.map((l) => (l.id === id ? { ...l, months } : l)) })),
    toggleWish: (id) => patch((s) => ({
      wishlist: s.wishlist.includes(id) ? s.wishlist.filter((x) => x !== id) : [...s.wishlist, id],
    })),
  }
  return <Store value={value}>{children}</Store>
}
