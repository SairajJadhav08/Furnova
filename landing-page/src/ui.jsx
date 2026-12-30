import { useEffect, useId, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { AREAS, BRAND, EARLIEST, TERMS, api, day, inr, productById, rentFor, withGst } from './data.js'
import { useStore } from './store.jsx'

export const photo = (name) => `${import.meta.env.BASE_URL}photos/${name}.webp`

export const HELP = [
  { to: '/how-it-works', label: 'How it works' },
  { to: '/condition', label: 'Condition photos' },
  { to: '/rules', label: 'Our rules' },
  { to: '/questions', label: 'Questions' },
]

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | ${BRAND}` : `${BRAND} | Furniture and appliances on rent in Bengaluru`
  }, [title])
}

const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 4.500 4.500',
  pin: 'M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21Zm0-9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
  heart: 'M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20Z',
  cart: 'M3 4h2.500l2.300 11h10l2-8H6.300M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  user: 'M12 11.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM5 20c.6-3.600 3.300-5.500 7-5.500s6.400 1.900 7 5.500',
  down: 'm6 9 6 6 6-6',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  close: 'm6 6 12 12M18 6 6 18',
  sofas: 'M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3M3 12.500a2 2 0 0 1 4 0V14h10v-1.500a2 2 0 0 1 4 0V18H3v-5.500ZM5 18v2m14-2v2',
  beds: 'M4 19V6m0 10h16v3m0-3v-3a3 3 0 0 0-3-3h-6v6M7.500 13a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3Z',
  storage: 'M5 4h14v15H5V4Zm7 0v15m-2.500-8v2m5-2v2M7 19v2m10-2v2',
  desks: 'M3 8h18M5 8v11M19 8v11M13 8v6h6',
  chairs: 'M7 4v9h10V4M7 8h10M6 13h12v3H6v-3Zm1 3v5m10-5v5',
  dining: 'M3 9h18M12 9v10m-4 0h8M5 13v6m0-3h3m11-3v6m0-3h-3',
  appliances: 'M6 3h12v18H6V3Zm0 7h12M9 6v1.500M9 13v3',
  bundles: 'M4 8l8-4 8 4-8 4-8-4Zm0 0v8l8 4 8-4V8m-8 4v8',
  star: 'm12 4 2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800-5 2.800 1.100-5.500L4 9.700 9.600 9 12 4Z',
  camera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4V8Zm8 8.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z',
  id: 'M3 6h18v12H3V6Zm5.500 6.200a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400ZM5.800 15.500c.5-1.300 1.500-2 2.700-2s2.200.7 2.700 2M14 10h4.500M14 13.500h4.500',
  calendar: 'M4 6h16v14H4V6Zm0 4h16M8 3.500V7m8-3.500V7m-7 7.500 2.200 2.200L15.500 13',
  refund: 'M4 9h12a4.500 4.500 0 0 1 0 9H8M4 9l4-4M4 9l4 4',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  tool: 'M14.500 6.500a4 4 0 0 1 5-1L17 8l1 2.500 2.500-1.500a4 4 0 0 1-5.500 4.500L8.500 20 5 16.500l6-6.500a4 4 0 0 1 3.500-3.500Z',
  truck: 'M3 6h11v10H3V6Zm11 4h4l3 3v3h-7v-6ZM7 19a1.700 1.700 0 1 0 0-3.400A1.700 1.700 0 0 0 7 19Zm10 0a1.700 1.700 0 1 0 0-3.400 1.700 1.700 0 0 0 0 3.400Z',
}
export const Icon = ({ name, size = 24, fill = 'none' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="1.700"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

export function Logo() {
  return (
    <Link className="logo" to="/" aria-label={`${BRAND} home`}>
      <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
        <path d="M3 14 16 3l13 11v15H3z" fill="var(--sun)" />
        <path d="M9 17.5a2.5 2.5 0 0 1 5 0V20h4v-2.5a2.5 2.5 0 0 1 5 0V25h-2v2h-2v-2h-6v2h-2v-2H9z" fill="var(--ink)" />
      </svg>
      {BRAND}
    </Link>
  )
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-grid">
          <Logo />
          <nav aria-label="Rent"><Link to="/">Home</Link><Link to="/products">Rent furniture</Link><Link to="/bundles">Bundles</Link><Link to="/plan">3D planner</Link></nav>
          <nav aria-label="About renting">{HELP.map((h) => <Link key={h.to} to={h.to}>{h.label}</Link>)}</nav>
          <nav aria-label="Your account"><Link to="/cart">Cart</Link><Link to="/wishlist">Wishlist</Link><Link to="/account">My rentals</Link><Link to="/account/help">Get help with a rental</Link><Link to="/waitlist">Join the waitlist</Link></nav>
          <div className="footer-help"><h2>Need help?</h2><Link className="btn" to="/questions">See common questions</Link></div>
        </div>
        <div className="footer-block"><h2>Areas we deliver to</h2><p>{AREAS.map((a) => a.name).join(', ')}</p></div>
        <div className="footer-block">
          <h2>Rent furniture and appliances in Bengaluru</h2>
          <p>Moving often makes buying furniture expensive. {BRAND} rents beds, sofas, desks, storage and appliances by the month, for 3 to 24 months. Each piece has its own term, so you can return one and keep the rest.</p>
        </div>
        <p className="footer-block note">Trial project. Products, prices, offers and terms are samples.</p>
      </div>
    </footer>
  )
}

export function Rail({ label, className = '', children }) {
  const track = useRef(null)
  const [edge, setEdge] = useState({ start: true, end: true })
  useEffect(() => {
    const el = track.current
    const read = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 })
    read()
    el.addEventListener('scroll', read, { passive: true })
    const size = new ResizeObserver(read)
    size.observe(el)
    return () => { el.removeEventListener('scroll', read); size.disconnect() }
  }, [])
  const move = (dir) => track.current.scrollBy({ left: dir * track.current.clientWidth * 0.8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return (
    <div className={`rail ${className}`}>
      <div className="rail-track" ref={track} role="group" aria-label={label} tabIndex={0}>{children}</div>
      {!edge.start && <button type="button" className="rail-btn prev" onClick={() => move(-1)} aria-label={`${label}: previous`}><Icon name="left" /></button>}
      {!edge.end && <button type="button" className="rail-btn next" onClick={() => move(1)} aria-label={`${label}: next`}><Icon name="right" /></button>}
    </div>
  )
}

export function TermPicker({ months, setMonths, name, legend = 'Rental term, in months' }) {
  return (
    <fieldset className="terms">
      <legend>{legend}</legend>
      <div>
        {TERMS.map((t) => (
          <label key={t.months}>
            <input type="radio" name={name} checked={months === t.months} onChange={() => setMonths(t.months)} />
            <span>{t.months}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function BillLines({ rent, count, discount = 0, coupon }) {
  const { user } = useStore()
  const check = user?.idCheck?.status === 'Approved' ? user.idCheck : null
  const monthly = withGst(rent)
  return (
    <>
      <dl className="bill-lines">
        <div><dt>Rent for {count} {count === 1 ? 'item' : 'items'}</dt><dd>{inr(rent)}</dd></div>
        <div><dt>GST</dt><dd>{inr(monthly - rent)}</dd></div>
        <div><dt>Delivery and fitting</dt><dd>₹0</dd></div>
        <div className="total"><dt>You pay each month</dt><dd aria-live="polite">{inr(monthly)}</dd></div>
        {discount > 0 && <div className="first"><dt>First month with {coupon}</dt><dd>{inr(withGst(rent - discount))}</dd></div>}
      </dl>
      <p className="note">
        {!rent ? 'Add an item to see its cost.' : check ? `Refundable deposit: ${inr(check.depositNeeded ? rent : 0)}.` : `Refundable deposit: ₹0 or ${inr(rent)}, decided by your ID check before you pay.`}
      </p>
    </>
  )
}

export function AddButton({ ids, label = 'Add to cart' }) {
  const { has, add } = useStore()
  const soldOut = !ids.every(inStock)
  if (ids.every(has)) return <Link className="btn btn-done" to="/cart">Go to cart</Link>
  return <button type="button" className="btn" disabled={soldOut} onClick={() => add(ids)}>{soldOut ? 'Out of stock' : label}</button>
}
const inStock = (id) => productById(id).stock > 0

export function WishButton({ product, wide }) {
  const { wishlist, toggleWish } = useStore()
  const on = wishlist.includes(product.id)
  return (
    <button type="button" className={wide ? 'btn btn-line' : 'wish'} aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${product.name}`} onClick={() => toggleWish(product.id)}>
      <Icon name="heart" size={20} fill={on ? 'currentColor' : 'none'} />{wide && (on ? 'Saved' : 'Save')}
    </button>
  )
}

export function ProductCard({ product }) {
  const { months } = useStore()
  return (
    <article className="card">
      <div className="card-photo">
        <img src={photo(product.photo)} alt="" loading="lazy" /><span className="grade">{product.grade}</span>
      </div>
      <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
      <p className="price"><b>{inr(rentFor(product.id, months))}</b>/mo for {months} months</p>
      <p className="note">{product.stock > 0 ? `Delivery from ${day(EARLIEST)}` : 'Out of stock'}</p>
      <WishButton product={product} />
    </article>
  )
}

export function PageHead({ title, children, aside }) {
  return (
    <div className="page-head">
      <div className="wrap page-head-row">
        <div><h1>{title}</h1>{children && <p>{children}</p>}</div>
        {aside}
      </div>
    </div>
  )
}

export const HelpNav = () => (
  <nav className="help-nav" aria-label="Help pages"><div className="wrap">{HELP.map((h) => <NavLink key={h.to} to={h.to}>{h.label}</NavLink>)}</div></nav>
)

export function Waitlist({ as: H = 'h2' }) {
  const { pin } = useStore()
  const [status, setStatus] = useState(null)
  const submit = async (e) => {
    e.preventDefault()
    const form = e.currentTarget
    const { email, pin: code } = Object.fromEntries(new FormData(form))
    setStatus({ busy: true, text: 'Saving…' })
    try {
      await api('/waitlist', { email, pin: code })
      form.reset()
      setStatus({ text: 'You’re on the list. We’ll use your PIN code to decide where to go next.' })
    } catch (err) {
      setStatus({ text: err.message })
    }
  }
  return (
    <section className="wrap section">
      <div className="waitlist">
        <div>
          <H>Not in your area yet?</H>
          <p>Leave your email and PIN code. The most requested areas come first.</p>
        </div>
        <form onSubmit={submit}>
          <label>Email<input type="email" name="email" autoComplete="email" required placeholder="you@example.com" /></label>
          <label>PIN code<input name="pin" inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} required defaultValue={pin} placeholder="560034" title="A 6-digit PIN code" /></label>
          <button className="btn" disabled={status?.busy}>Join the waitlist</button>
          <p role="status">{status?.text}</p>
        </form>
      </div>
    </section>
  )
}

export function Field({ label, name, error, hint, as: Tag = 'input', ...rest }) {
  const id = useId()
  return (
    <label className="field">{label}
      <Tag name={name} aria-invalid={Boolean(error)} aria-describedby={error || hint ? id : undefined} {...rest} />
      {(error || hint) && <span id={id} className={error ? 'result error' : 'note'}>{error || hint}</span>}
    </label>
  )
}

// Runs a form's action, and keeps its busy state and the messages from the server. Put {...bind} on the form.
export function useSubmit(action) {
  const [state, setState] = useState({ fields: {} })
  const submit = async (e) => {
    e?.preventDefault?.()
    const form = e?.currentTarget?.tagName === 'FORM' ? e.currentTarget : null
    setState({ busy: true, fields: {} })
    try {
      await action(form ? Object.fromEntries(new FormData(form)) : e)
      setState({ fields: {} })
    } catch (err) {
      setState({ error: err.message, fields: err.fields ?? {} })
      requestAnimationFrame(() => form?.querySelector('[aria-invalid="true"]')?.focus())
    }
  }
  // A message goes away as soon as its field is changed.
  const onInput = (e) => {
    const { name } = e.target
    setState((s) => (s.error || s.fields[name] ? { ...s, error: undefined, fields: Object.fromEntries(Object.entries(s.fields).filter(([k]) => k !== name)) } : s))
  }
  return { ...state, submit, bind: { onSubmit: submit, onInput, noValidate: true } }
}
export const Trouble = ({ children }) => children ? <p className="result error" role="alert">{children}</p> : null
export const phoneDigits = (v) => v.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '')

export function Modal({ title, onClose, children }) {
  const box = useRef(null)
  const id = useId()
  useEffect(() => { if (!box.current.open) box.current.showModal() }, [])
  return (
    <dialog ref={box} className="modal" aria-labelledby={id} onClose={onClose} onClick={(e) => e.target === box.current && box.current.close()}>
      <div className="modal-body">
        <button type="button" className="icon-btn panel-close" onClick={() => box.current.close()} aria-label="Close"><Icon name="close" /></button>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

// A date and a time slot that still has a free crew. `again` changes when the list should be read again.
export function SlotFields({ names = ['date', 'slot'], label = 'Date', errors = {}, onDate, again }) {
  const [days, setDays] = useState([])
  const [date, setDate] = useState('')
  const [problem, setProblem] = useState('')
  const free = (d) => d.slots.some((s) => s.open)
  useEffect(() => {
    let live = true
    api('/delivery-slots').then((all) => {
      if (!live) return
      setDays(all)
      setDate((now) => (all.some((d) => d.date === now && free(d)) ? now : all.find(free)?.date ?? ''))
    }, (e) => live && setProblem(e.message))
    return () => { live = false }
  }, [again])
  useEffect(() => { if (date) onDate?.(date) }, [date])
  return (
    <>
      <Field label={label} name={names[0]} as="select" value={date} onChange={(e) => setDate(e.target.value)} error={errors[names[0]] || problem}>
        {days.map((d) => <option key={d.date} value={d.date} disabled={!free(d)}>{day(d.date, true)}{free(d) ? '' : ' (full)'}</option>)}
      </Field>
      <Field label="Time slot" name={names[1]} as="select" error={errors[names[1]]} key={date}>
        {days.find((d) => d.date === date)?.slots.map((s) => <option key={s.name} value={s.name} disabled={!s.open}>{s.name}{s.open ? '' : ' (full)'}</option>)}
      </Field>
    </>
  )
}
