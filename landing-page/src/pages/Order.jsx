import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AREAS, PRODUCTS, TERMS, api, areaName, inr, loadCatalogue, productById, rentFor } from '../data.js'
import { useStore } from '../store.jsx'
import { BillLines, Field, PageHead, ProductCard, SlotFields, Trouble, phoneDigits, photo, useSubmit, useTitle } from '../ui.jsx'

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

export function Checkout() {
  useTitle('Checkout')
  const { list, pin, coupon, clear, user } = useStore()
  const { quote, error } = useQuote()
  const navigate = useNavigate()
  // One id per visit to this page, so a double click cannot make two orders.
  const [requestId] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
  const [again, setAgain] = useState(0)
  const [saved, setSaved] = useState([])
  const [place, setPlace] = useState({ address: '', pin })
  useEffect(() => {
    api('/me/addresses').then((all) => {
      setSaved(all)
      if (all[0]) setPlace((now) => (now.address ? now : { address: all[0].address, pin: all[0].pin }))
    }, () => {}) // the address can still be typed
  }, [])
  const form = useSubmit(async (details) => {
    try {
      const order = await api('/orders', { ...details, phone: phoneDigits(details.phone), requestId, items: list, coupon: quote?.coupon ?? '' })
      navigate('/account', { state: { sent: order.number }, replace: true })
      clear()
      loadCatalogue().catch(() => {}) // stock has changed
    } catch (err) {
      if (err.status === 409) setAgain((n) => n + 1)
      throw err
    }
  })
  if (!list.length) return <Empty title="Checkout">Your cart is empty.</Empty>
  const f = form.fields
  const verified = user.idCheck?.status === 'Approved'
  return (
    <>
      <PageHead title="Checkout">{verified ? 'Your ID is verified, so you can pay right after this.' : 'Hold your items and a delivery slot. You pay only after your ID check.'}</PageHead>
      <form className="wrap section rental checkout" {...form.bind}>
        <div>
          <fieldset><legend>Who gets the delivery</legend>
            <Field label="Full name" name="name" autoComplete="name" defaultValue={user.name} error={f.name} />
            <Field label="Mobile number" name="phone" type="tel" autoComplete="tel" defaultValue={user.phone} error={f.phone} />
          </fieldset>
          <fieldset><legend>Delivery</legend>
            {saved.length > 0 && (
              <div className="chips saved" role="group" aria-label="Saved addresses">
                {saved.map((a) => <button key={a.id} type="button" aria-pressed={place.address === a.address && place.pin === a.pin} onClick={() => setPlace({ address: a.address, pin: a.pin })}>{a.address.slice(0, 32)}, {areaName(a.pin)}</button>)}
              </div>
            )}
            <Field label="Address" name="address" as="textarea" rows={3} autoComplete="street-address" value={place.address} onChange={(e) => setPlace({ ...place, address: e.target.value })} error={f.address} />
            <Field label="Area" name="pin" as="select" value={place.pin} onChange={(e) => setPlace({ ...place, pin: e.target.value })} error={f.pin}>
              <option value="">Choose an area</option>{AREAS.map((a) => <option key={a.pin} value={a.pin}>{a.name}, {a.pin}</option>)}
            </Field>
            <SlotFields names={['deliveryDate', 'slot']} errors={f} again={again} />
          </fieldset>
          <p className="note">This is a trial project. Your details are saved in the project’s own database, and nothing will be delivered.</p>
        </div>
        <Summary quote={quote} error={error} count={list.length}>
          <ul className="mini-list">{list.map((l) => <li key={l.id}><span>{productById(l.id).name}</span><span>{l.months} months</span></li>)}</ul>
          <Trouble>{form.error}</Trouble>
          <button className="btn" disabled={form.busy || !quote}>{form.busy ? 'Sending…' : 'Place rental request'}</button>
          <p className="note">{verified ? 'Next: pay the first month.' : 'Next: a short ID check, then the first payment.'}</p>
        </Summary>
      </form>
    </>
  )
}

export function Wishlist() {
  useTitle('Wishlist')
  const { wishlist, user } = useStore()
  if (!wishlist.length) return <Empty title="Wishlist">Nothing saved yet. Tap the heart on any product to keep it here.</Empty>
  return (
    <>
      <PageHead title="Wishlist">{user ? 'Saved in your account.' : 'Saved in this browser. Sign in to see it on your other devices.'}</PageHead>
      <div className="wrap section grid">{wishlist.map((id) => <ProductCard key={id} product={productById(id)} />)}</div>
    </>
  )
}
