import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AREAS, PRODUCTS, TERMS, api, day, inr, loadCatalogue, productById, rentFor } from '../data.js'
import { useStore } from '../store.jsx'
import { BillLines, Icon, PageHead, ProductCard, photo, useTitle } from '../ui.jsx'

// The server works out the price. The page only shows it.
function useQuote() {
  const { list, coupon } = useStore()
  const [state, setState] = useState({})
  const key = JSON.stringify([list, coupon])
  useEffect(() => {
    if (!list.length) return undefined
    let live = true
    api('/quote', { items: list, coupon }).then((quote) => live && setState({ quote }), (error) => live && setState({ error: error.message }))
    return () => { live = false }
  }, [key])
  return state
}

function Empty({ title, children }) {
  return (
    <>
      <PageHead title={title}>{children}</PageHead>
      <div className="wrap section row"><Link className="btn" to="/products">Browse products</Link><Link className="btn btn-line" to="/bundles">See bundles</Link></div>
      <section className="wrap suggest"><h2>A good place to start</h2><div className="grid">{PRODUCTS.slice(0, 4).map((x) => <ProductCard key={x.id} product={x} />)}</div></section>
    </>
  )
}

function Summary({ quote, error, count, children }) {
  return (
    <aside className="bill-card">
      <h2>Your bill</h2>
      {error && <p className="result error" role="alert">{error}</p>}
      {quote && <BillLines rent={quote.rent} count={count} discount={quote.discount} coupon={quote.coupon} />}
      {children}
    </aside>
  )
}

export function Cart() {
  useTitle('Cart')
  const { list, remove, setItemMonths, coupon, setCoupon } = useStore()
  const { quote, error } = useQuote()
  const [code, setCode] = useState(coupon)
  if (!list.length) return <Empty title="Cart">Your cart is empty. Add a few pieces and the full bill appears here.</Empty>
  return (
    <>
      <PageHead title="Cart">Each item has its own term, so you can return one and keep the rest.</PageHead>
      <section className="wrap section rental">
        <ul>
          {list.map((l) => {
            const x = productById(l.id)
            return (
              <li key={l.id}>
                <img src={photo(x.photo)} alt="" />
                <div>
                  <h2><Link to={`/products/${x.id}`}>{x.name}</Link></h2>
                  <label>Term
                    <select value={l.months} onChange={(e) => setItemMonths(l.id, +e.target.value)}>
                      {TERMS.map((t) => <option key={t.months} value={t.months}>{t.months} months</option>)}
                    </select>
                  </label>
                </div>
                <p className="price"><b>{inr(rentFor(l.id, l.months))}</b>/month</p>
                <button type="button" className="text-link" onClick={() => remove(l.id)} aria-label={`Remove ${x.name}`}>Remove</button>
              </li>
            )
          })}
        </ul>
        <Summary quote={quote} error={error} count={list.length}>
          <form className="coupon" onSubmit={(e) => { e.preventDefault(); setCoupon(code.trim().toUpperCase()) }}>
            <label htmlFor="coupon">Offer code</label>
            <div><input id="coupon" value={code} onChange={(e) => setCode(e.target.value)} placeholder="FIRST15" autoComplete="off" /><button className="btn btn-line">Apply</button></div>
            <p className={`result ${quote?.couponError ? 'error' : 'ok'}`} role="status">
              {coupon && (quote?.couponError || (quote?.coupon && `${quote.coupon} takes ${inr(quote.discount)} off your first month.`))}
            </p>
          </form>
          <Link className="btn" to="/checkout">Continue</Link>
        </Summary>
      </section>
    </>
  )
}

function Field({ label, name, error, as: Tag = 'input', ...rest }) {
  return (
    <label className="field">{label}
      <Tag name={name} aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : undefined} {...rest} />
      {error && <span id={`${name}-error`} className="result error">{error}</span>}
    </label>
  )
}

export function Checkout() {
  useTitle('Checkout')
  const { list, pin, coupon, clear, remember } = useStore()
  const { quote, error } = useQuote()
  const navigate = useNavigate()
  const form = useRef(null)
  // One id per visit to this page, so a double click cannot make two orders.
  const [requestId] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
  const [days, setDays] = useState([])
  const [date, setDate] = useState('')
  const [problem, setProblem] = useState({})
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const loadDays = () => api('/delivery-slots').then((d) => { setDays(d); setDate((now) => now || d[0].date) }, (e) => setProblem({ text: e.message }))
  useEffect(() => { loadDays() }, [])
  useEffect(() => { form.current?.querySelector('[aria-invalid="true"]')?.focus() }, [problem])
  if (!list.length) return <Empty title="Checkout">Your cart is empty.</Empty>

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setProblem({})
    setErrors({})
    try {
      const details = Object.fromEntries(new FormData(e.currentTarget))
      const order = await api('/orders', { ...details, phone: details.phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, ''), requestId, items: list, coupon: quote?.coupon ?? '' })
      navigate('/requests', { state: { order }, replace: true })
      remember(order)
      clear()
      loadCatalogue().catch(() => {}) // stock has changed
    } catch (err) {
      setErrors(err.fields ?? {})
      setProblem({ text: err.message })
      setBusy(false)
      if (err.status === 409) loadDays()
    }
  }
  const f = errors
  const chosen = days.find((d) => d.date === date)
  return (
    <>
      <PageHead title="Checkout">Send a rental request. No payment is taken.</PageHead>
      <form className="wrap section rental checkout" onSubmit={submit} ref={form} noValidate
        onInput={(e) => setErrors((now) => ({ ...now, [e.target.name]: undefined }))}>
        <div>
          <fieldset><legend>Your details</legend>
            <Field label="Full name" name="name" autoComplete="name" error={f.name} />
            <Field label="Mobile number" name="phone" type="tel" autoComplete="tel" placeholder="98765 43210" error={f.phone} />
            <Field label="Email" name="email" type="email" autoComplete="email" error={f.email} />
          </fieldset>
          <fieldset><legend>Delivery</legend>
            <Field label="Address" name="address" as="textarea" rows={3} autoComplete="street-address" error={f.address} />
            <Field label="Area" name="pin" as="select" defaultValue={pin} error={f.pin}>
              <option value="">Choose an area</option>{AREAS.map((a) => <option key={a.pin} value={a.pin}>{a.name}, {a.pin}</option>)}
            </Field>
            <Field label="Date" name="deliveryDate" as="select" value={date} onChange={(e) => setDate(e.target.value)} error={f.deliveryDate}>
              {days.map((d) => <option key={d.date} value={d.date} disabled={!d.slots.some((s) => s.open)}>{day(d.date, true)}</option>)}
            </Field>
            <Field label="Time slot" name="slot" as="select" error={f.slot}>
              {chosen?.slots.map((s) => <option key={s.name} value={s.name} disabled={!s.open}>{s.name}{s.open ? '' : ' (full)'}</option>)}
            </Field>
          </fieldset>
          <p className="note">This is a trial project. Your details are saved in the project’s own database, and nothing will be delivered.</p>
        </div>
        <Summary quote={quote} error={error} count={list.length}>
          <ul className="mini-list">{list.map((l) => <li key={l.id}><span>{productById(l.id).name}</span><span>{l.months} months</span></li>)}</ul>
          <p className="result error" role="alert">{problem.text}</p>
          <button className="btn" disabled={busy || !quote}>{busy ? 'Sending…' : 'Send rental request'}</button>
          <p className="note">In the full product, your ID check happens next, before any payment.</p>
        </Summary>
      </form>
    </>
  )
}

const NEXT = [
  { icon: 'arrow', title: 'Request sent', text: 'Your items and delivery slot are held for you.' },
  { icon: 'id', title: 'ID check', text: 'We verify your ID. No money is taken before this.' },
  { icon: 'truck', title: 'Delivery and check', text: 'You compare each piece with its condition photos.' },
  { icon: 'calendar', title: 'Rent starts', text: 'Only for the pieces you accept at the door.' },
]
const TASKS = [
  { to: '/rules', icon: 'calendar', title: 'Changing your plans', text: 'What it costs to move, postpone or leave early.' },
  { to: '/condition', icon: 'camera', title: 'Condition photos', text: 'What to check when your furniture arrives.' },
  { to: '/questions', icon: 'refund', title: 'Deposits and refunds', text: 'When you pay a deposit and when it comes back.' },
]

const Timeline = ({ done }) => (
  <ol className="timeline">
    {NEXT.map((x, i) => <li key={x.title} className={i < done ? 'done' : ''}><i><Icon name={x.icon} /></i><h3>{x.title}</h3><p>{x.text}</p></li>)}
  </ol>
)

export function Requests() {
  useTitle('My request')
  const { sent } = useStore()
  const fresh = useLocation().state?.order
  const [order, setOrder] = useState(fresh)
  const [number, setNumber] = useState(fresh?.number ?? '')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [asking, setAsking] = useState(false)
  const phoneBox = useRef(null)
  const find = async (e) => {
    e.preventDefault()
    const digits = new FormData(e.currentTarget).get('phone').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
    setMessage('')
    setAsking(false)
    try {
      setOrder(await api('/orders/find', { number, phone: digits }))
      setPhone(digits)
      window.scrollTo(0, 0)
    } catch (err) {
      setOrder(null)
      setMessage(err.message)
    }
  }
  const cancel = async () => {
    try {
      setOrder(await api('/orders/cancel', { number: order.number, phone }))
      setMessage('')
      loadCatalogue().catch(() => {})
    } catch (err) {
      setMessage(err.message)
    }
    setAsking(false)
  }
  const isNew = fresh && order?.number === fresh.number && order.status === 'Requested' && !phone
  const active = order?.status === 'Requested'

  const finder = (
    <form className="finder" onSubmit={find}>
      <h2>{order ? 'Find another request' : 'Find your request'}</h2>
      <Field label="Request number" name="number" placeholder="FN-XXXXXXXX" value={number} onChange={(e) => setNumber(e.target.value)} required autoComplete="off" />
      <label className="field">Mobile number<input ref={phoneBox} name="phone" type="tel" autoComplete="tel" placeholder="The number you used at checkout" required /></label>
      <p className="result error" role="alert">{message}</p>
      <button className="btn">Find request</button>
    </form>
  )
  const recent = sent.length > 0 && (
    <div className="recent">
      <h2>Sent from this browser</h2>
      <ul>
        {sent.map((x) => (
          <li key={x.number}><button type="button" aria-pressed={number === x.number} onClick={() => { setNumber(x.number); phoneBox.current?.focus() }}>
            <b>{x.number}</b><span>{x.count} {x.count === 1 ? 'item' : 'items'}, delivery {day(x.date)}</span></button></li>
        ))}
      </ul>
      <p className="note">Choose one, then enter your mobile number to open it.</p>
    </div>
  )

  return (
    <>
      <PageHead title={isNew ? 'Request sent' : 'My request'}>
        {isNew ? `Save this number: ${order.number}. You need it with your mobile number to find the request again.` : 'See your delivery date, items and bill, or cancel a request.'}
      </PageHead>
      {order ? (
        <section className="wrap section found">
          <article className="order">
            <div className="order-head"><h2>{order.number}</h2><span className={`status ${order.status.toLowerCase()}`}>{order.status}</span></div>
            {active && <Timeline done={1} />}
            <dl className="facts">
              <div><dt>Delivery day</dt><dd>{day(order.deliveryDate, true)}</dd></div>
              <div><dt>Time slot</dt><dd>{order.slot}</dd></div>
              <div><dt>Area</dt><dd>{AREAS.find((a) => a.pin === order.pin)?.name ?? order.pin}</dd></div>
            </dl>
            <ul className="order-items">
              {order.items.map((i) => (
                <li key={i.id}>{productById(i.id) && <img src={photo(productById(i.id).photo)} alt="" />}<div><h3>{i.name}</h3><p>{i.months} months</p></div><b>{inr(i.rent)}<small>/month</small></b></li>
              ))}
            </ul>
          </article>
          <aside>
            <div className="bill-card">
              <h2>Your bill</h2>
              <BillLines rent={order.rent} count={order.items.length} discount={order.discount} coupon={order.coupon} />
              {phone && active && (asking
                ? <div className="ask"><p>Cancel this request?</p><button type="button" className="btn" onClick={cancel}>Yes, cancel it</button><button type="button" className="btn btn-line" onClick={() => setAsking(false)}>Keep it</button></div>
                : <button type="button" className="text-link" onClick={() => setAsking(true)}>Cancel request</button>)}
              {!active && <Link className="btn" to="/products">Browse products</Link>}
            </div>
            {finder}
          </aside>
        </section>
      ) : (
        <>
          <section className="wrap section lookup">
            <div className="lookup-card">
              {finder}
              {recent || (
                <div className="recent none"><h2>No request yet?</h2><p>Choose a ready-made set or pick single pieces. Your request number appears after checkout.</p>
                  <img src={photo('onebhk')} alt="" />
                  <div className="row"><Link className="btn" to="/products">Browse products</Link><Link className="btn btn-line" to="/bundles">See bundles</Link></div></div>
              )}
            </div>
            <h2>What happens after you send a request</h2>
            <Timeline done={0} />
          </section>
          <section className="band"><div className="wrap section"><h2>Help with a rental</h2><Tasks /></div></section>
        </>
      )}
    </>
  )
}

export const Tasks = () => (
  <ul className="tasks">
    {TASKS.map((x) => <li key={x.to}><Icon name={x.icon} size={30} /><div><h3><Link to={x.to}>{x.title}</Link></h3><p>{x.text}</p></div><Icon name="arrow" /></li>)}
  </ul>
)

export function Wishlist() {
  useTitle('Wishlist')
  const { wishlist } = useStore()
  if (!wishlist.length) return <Empty title="Wishlist">Nothing saved yet. Tap the heart on any product to keep it here.</Empty>
  return (
    <>
      <PageHead title="Wishlist">Saved in this browser.</PageHead>
      <div className="wrap section grid">{wishlist.map((id) => <ProductCard key={id} product={productById(id)} />)}</div>
    </>
  )
}
