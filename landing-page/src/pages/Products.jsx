import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { CATEGORIES, EARLIEST, GRADES, OFFERS, PRODUCTS, ROOMS, TERMS, day, inr, productById, rentFor } from '../data.js'
import { useStore } from '../store.jsx'
import { AddButton, BillLines, ProductCard, TermPicker, WishButton, photo, useTitle } from '../ui.jsx'
import NotFound from './NotFound.jsx'

const BUDGETS = [300, 500, 800]
const BANNERS = { sofas: 'corner-sofa', beds: 'king-bed', storage: 'console', desks: 'walnut-desk', chairs: 'yellow-chair', dining: 'six-dining', appliances: 'washer' }

export function Products() {
  const [params, setParams] = useSearchParams()
  const { months, setMonths } = useStore()
  const [open, setOpen] = useState(() => matchMedia('(min-width: 1001px)').matches)
  const get = (k) => params.get(k) ?? ''
  const set = (k, v) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    if (v) next.set(k, v)
    else next.delete(k)
    return next
  }, { replace: true })

  const [q, category, room, grade, max, sort] = ['q', 'category', 'room', 'grade', 'max', 'sort'].map(get)
  const cat = CATEGORIES.find((c) => c.id === category)
  const inRoom = ROOMS.find((r) => r.id === room)
  // "sofas" should find "Sofa", so compare without a trailing s
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.replace(/s$/, ''))
  const found = PRODUCTS.filter((x) => {
    const text = `${x.name} ${x.category} ${x.room} ${x.about}`.toLowerCase()
    return (!category || x.category === category) && (!room || x.room === room) && (!grade || x.grade === grade)
      && (!max || rentFor(x.id, months) <= +max) && words.every((w) => text.includes(w))
  })
  if (sort) found.sort((a, b) => (sort === 'low' ? a.rent - b.rent : b.rent - a.rent))

  const title = q ? `Results for “${q}”` : cat?.label ?? inRoom?.label ?? (grade === 'New' ? 'Never rented' : 'All furniture and appliances')
  useTitle(title)
  const filtered = [q, category, room, grade, max].some(Boolean)

  const group = (name, label, value, options, startOpen) => (
    <details open={startOpen || Boolean(value)}>
      <summary>{label}</summary>
      {options.map(([v, text]) => (
        <label key={v}><input type="radio" name={name} checked={value === v} onChange={() => set(name, v)} />{text}</label>
      ))}
    </details>
  )

  return (
    <>
      <div className="list-banner"><img src={photo(BANNERS[category] ?? inRoom?.photo ?? 'living')} alt="" /><h1>{title}</h1></div>
      <div className={`bar listing ${open ? '' : 'no-filters'}`}>
        <button type="button" className="filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide filters' : 'Show filters'}</button>
        <div className="chips" role="group" aria-label="Room">
          {[{ id: '', label: 'All rooms' }, ...ROOMS].map((r) => <button key={r.id} type="button" aria-pressed={room === r.id} onClick={() => set('room', r.id)}>{r.label}</button>)}
        </div>
        {open && (
          <aside className="filters" aria-label="Filters">
            <TermPicker months={months} setMonths={setMonths} name="list-term" />
            {group('sort', 'Sort by', sort, [['', 'Suggested'], ['low', 'Price, low to high'], ['high', 'Price, high to low']], true)}
            {group('category', 'Category', category, [['', 'Any'], ...CATEGORIES.map((c) => [c.id, c.label])])}
            {group('max', 'Price range', max, [['', 'Any'], ...BUDGETS.map((b) => [String(b), `Up to ${inr(b)} a month`])])}
            {group('grade', 'Condition', grade, [['', 'Any'], ...GRADES.map((g) => [g.id, g.id])])}
          </aside>
        )}
        <div className="results">
          <div className="listing-bar">
            <p role="status">{found.length} {found.length === 1 ? 'product' : 'products'}</p>
            {filtered && <button type="button" className="text-link" onClick={() => setParams({}, { replace: true })}>Clear filters</button>}
          </div>
          {found.length
            ? <div className="grid">{found.map((x) => <ProductCard key={x.id} product={x} />)}</div>
            : <div className="empty"><h2>Nothing matches yet</h2><p>Try a higher price, another room, or clear the filters.</p></div>}
        </div>
      </div>
    </>
  )
}

export function Product() {
  const { id } = useParams()
  const product = productById(id)
  const { months, setMonths, pin, area, coupon, setCoupon } = useStore()
  useTitle(product?.name ?? 'Page not found')
  if (!product) return <NotFound />
  const cat = CATEGORIES.find((c) => c.id === product.category)
  const grade = GRADES.find((g) => g.id === product.grade)
  const others = PRODUCTS.filter((x) => x.room === product.room && x.id !== id)
  const related = [...others.filter((x) => x.category !== product.category), ...others.filter((x) => x.category === product.category)].slice(0, 4)
  const offers = OFFERS.filter((o) => !o.categories.length || o.categories.includes(product.category)).slice(0, 2)
  const rent = rentFor(id, months)
  return (
    <>
      <nav className="bar crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link><span aria-hidden="true">/</span><Link to={`/products?category=${cat.id}`}>{cat.label}</Link><span aria-hidden="true">/</span><span>{product.name}</span>
      </nav>
      <section className="bar product">
        <div>
          <div className="product-photo"><img src={photo(product.photo)} alt={product.name} /><span className="grade">{product.grade}</span></div>
          <dl className="facts">
            <div><dt>Size</dt><dd>{product.size} cm</dd><p>Width x depth x height. Check your door and lift.</p></div>
            <div><dt>Condition</dt><dd>{product.grade}</dd><p>{grade.text} <Link to="/condition">See how we record it</Link></p></div>
            <div><dt>Leaving early</dt><dd>{inr(rent)}</dd><p>One month’s rent, or nothing if your job moves you. <Link to="/rules">Our rules</Link></p></div>
          </dl>
        </div>
        <div className="product-buy">
          <h1>{product.name}</h1>
          <p>{product.about}</p>
          <p className="price price-big"><b>{inr(rent)}</b>/month + GST</p>
          <TermPicker months={months} setMonths={setMonths} name="product-term" />
          <p className="note">{inr(rentFor(id, TERMS[0].months))} a month for 3 months, down to {inr(rentFor(id, 24))} for 24.</p>
          <p className="deliver">{pin ? <>Delivery to <b>{area}, {pin}</b> from <b>{day(EARLIEST)}</b></> : <>Delivery in Bengaluru from <b>{day(EARLIEST)}</b></>}</p>
          <div className="buy-row"><AddButton ids={[id]} /><WishButton product={product} wide /></div>
          <div className="mini-tickets">
            {offers.map((o) => (
              <button key={o.code} type="button" aria-pressed={coupon === o.code} onClick={() => setCoupon(coupon === o.code ? '' : o.code)}>
                <b>{o.title}</b><span>{coupon === o.code ? `${o.code} added to cart` : `Use code ${o.code}`}</span>
              </button>
            ))}
          </div>
          <div><h2 className="sub">Your monthly bill</h2><BillLines rent={rent} count={1} /></div>
        </div>
      </section>
      <section className="bar section">
        <div className="head"><h2>Goes well with it</h2></div>
        <div className="grid">{related.map((x) => <ProductCard key={x.id} product={x} />)}</div>
      </section>
    </>
  )
}
