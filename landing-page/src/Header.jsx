import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { AREAS, CATEGORIES, api, day } from './data.js'
import { useStore } from './store.jsx'
import { HELP, Icon, Logo } from './ui.jsx'

function PlacePanel({ panel }) {
  const { pin, setPlace } = useStore()
  const [value, setValue] = useState('')
  const [result, setResult] = useState(null)
  const close = () => panel.current?.close()
  const check = async (wanted) => {
    setResult(null)
    try {
      const r = await api(`/areas/${encodeURIComponent(wanted || '-')}`)
      if (r.served) {
        setPlace(r.pin, r.name)
        setResult({ kind: 'ok', text: `We deliver to ${r.name}, ${r.pin}, from ${day(r.earliestDelivery)}.` })
      } else setResult({ kind: 'later', text: `We’re not in ${r.pin} yet.` })
    } catch (e) {
      setResult({ kind: 'error', text: e.message })
    }
  }
  return (
    <dialog ref={panel} className="panel" aria-labelledby="place-title" onClick={(e) => e.target === panel.current && close()}>
      <div className="panel-body">
        <button type="button" className="icon-btn panel-close" onClick={close} aria-label="Close"><Icon name="close" /></button>
        <h2 id="place-title">Select delivery location</h2>
        <form className="field-row" onSubmit={(e) => { e.preventDefault(); check(value) }} noValidate>
          <input aria-label="PIN code" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="Enter your PIN code" value={value}
            aria-describedby="place-result" onChange={(e) => { setValue(e.target.value.replace(/\D/g, '')); setResult(null) }} />
          <button className="icon-btn" aria-label="Check PIN code"><Icon name="arrow" /></button>
        </form>
        <p id="place-result" className={`result ${result?.kind ?? ''}`} role="status">
          {result?.text ?? (pin && `Currently delivering to ${pin}`)}{' '}
          {result?.kind === 'later' && <Link to="/waitlist" onClick={close}>Join the waitlist</Link>}
        </p>
        <h3 className="rule-title"><span>Or select your area</span></h3>
        <ul className="areas">
          {AREAS.map((a) => (
            <li key={a.pin}><button type="button" aria-pressed={pin === a.pin} onClick={() => check(a.pin)}><Icon name="pin" />{a.name}</button></li>
          ))}
        </ul>
        <p className="note">We are starting with these areas in Bengaluru.</p>
      </div>
    </dialog>
  )
}

const HELP_PATHS = HELP.map((h) => h.to)

function AccountMenu() {
  const { user, signOut } = useStore()
  const menu = useRef(null)
  if (!user) return <Link className="btn sign-in" to="/login">Sign in</Link>
  const close = () => menu.current.hidePopover()
  return (
    <>
      <button type="button" className="icon-btn" popoverTarget="account-menu" aria-label="Your account"><Icon name="user" /></button>
      <div ref={menu} id="account-menu" popover="auto" className="account-menu">
        <p><b>{user.name || 'Hello'}</b><span>+91 {user.phone}</span></p>
        <nav aria-label="Your account" onClick={close}>
          <Link to="/account">My rentals</Link>
          <Link to="/account/bills">Bills</Link>
          <Link to="/account/help">Help requests</Link>
          <Link to="/account/profile">Profile</Link>
          {user.isAdmin && <Link to="/admin">Team page</Link>}
        </nav>
        <button type="button" onClick={() => { close(); signOut() }}>Sign out</button>
      </div>
    </>
  )
}

export function Header() {
  const { pin, area, list, wishlist } = useStore()
  const [q, setQ] = useState('')
  const panel = useRef(null)
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const params = new URLSearchParams(search)
  useEffect(() => setQ(new URLSearchParams(search).get('q') ?? ''), [search])
  const shopping = pathname.startsWith('/products')
  const tab = (to, label, on) => <Link to={to} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}>{label}</Link>
  return (
    <header className="header">
      <div className="bar header-row">
        <Logo />
        <nav className="tabs" aria-label="Main">
          {tab('/products', 'Rent', pathname === '/' || shopping)}
          {tab('/bundles', 'Bundles', pathname === '/bundles')}
          {tab('/plan', '3D planner', pathname === '/plan')}
          {tab('/how-it-works', 'Help', HELP_PATHS.includes(pathname))}
        </nav>
        <button type="button" className="place" onClick={() => panel.current.showModal()} aria-label={`Delivery location: ${area || 'Bengaluru'} ${pin}. Change`}>
          <Icon name="pin" size={20} /><span>{area || 'Bengaluru'}</span>{pin && <u>{pin}</u>}<Icon name="down" size={18} />
        </button>
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); navigate(q.trim() ? `/products?q=${encodeURIComponent(q.trim())}` : '/products') }}>
          <input type="search" aria-label="Search products" placeholder="Search sofas, chairs, beds" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="icon-btn" aria-label="Search"><Icon name="search" /></button>
        </form>
        <div className="actions">
          <NavLink className="icon-btn" to="/wishlist" aria-label={`Wishlist, ${wishlist.length} items`}><Icon name="heart" />{wishlist.length > 0 && <b>{wishlist.length}</b>}</NavLink>
          <NavLink className="icon-btn" to="/cart" aria-label={`Cart, ${list.length} items`}><Icon name="cart" />{list.length > 0 && <b>{list.length}</b>}</NavLink>
          <AccountMenu />
        </div>
      </div>
      {shopping && (
        <nav className="catbar" aria-label="Categories">
          <div className="bar">
            {CATEGORIES.map((c) => {
              const on = params.get('category') === c.id
              return <Link key={c.id} to={`/products?category=${c.id}`} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined}><Icon name={c.id} size={20} />{c.label}</Link>
            })}
            <Link to="/bundles"><Icon name="bundles" size={20} />Bundles</Link>
            <Link to="/products?grade=New" className={params.get('grade') === 'New' ? 'active' : ''}><Icon name="star" size={20} />Never rented</Link>
          </div>
        </nav>
      )}
      <PlacePanel panel={panel} />
    </header>
  )
}
