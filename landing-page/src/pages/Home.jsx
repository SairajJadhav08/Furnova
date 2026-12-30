import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AREAS, BRAND, BUNDLES, CATEGORIES, OFFERS, PRODUCTS, STEPS, inr, productById, rentFor, sumRent } from '../data.js'
import { useStore } from '../store.jsx'
import { Icon, Rail, photo, useTitle } from '../ui.jsx'

const WALL = ['black-bed', 'rust-sofa', 'yellow-chair', 'sofa', 'oak-dining', 'bed', 'dining-chair', 'mustard-chair', 'walnut-desk', 'washer', 'leather-sofa', 'fridge']
const SMALL = [
  { to: '/products?q=fridge', label: 'Fridges', photo: 'fridge' },
  { to: '/products?q=washing', label: 'Washing machines', photo: 'washer' },
  { to: '/products/ac', label: 'ACs', photo: 'ac' },
  { to: '/products/tv', label: 'TVs', photo: 'tv' },
  { to: '/products?grade=New', label: 'Never rented', photo: 'mustard-chair' },
]
const PICKS = [
  { id: 'trestle-desk', label: 'Desks with a chair' }, { id: 'oak-bed', label: 'Queen beds' }, { id: 'green-sofa', label: 'Three-seater sofas' },
  { id: 'oak-dining', label: 'Dining sets' }, { id: 'two-door-wardrobe', label: 'Wardrobes' }, { id: 'yellow-chair', label: 'Accent chairs' }, { id: 'washer', label: 'Washing machines' },
]
const WHY = [
  { icon: 'id', title: 'ID check first', text: 'We verify you before taking any money.' },
  { icon: 'truck', title: 'Free delivery', text: 'Delivery and fitting cost ₹0.' },
  { icon: 'calendar', title: 'Pick your slot', text: 'Choose the day and a three-hour window.' },
  { icon: 'camera', title: 'Exact-item photos', text: 'See every mark before it ships.' },
  { icon: 'refund', title: 'Fast refunds', text: 'Undisputed deposit sent in 24 hours.' },
]
const STEP_PHOTOS = ['living', 'desk', 'walnut-desk', 'leather-sofa', 'onebhk', 'console']

function Hero() {
  const [slide, setSlide] = useState(0)
  const start = useRef(null)
  const small = BUNDLES[0]
  const slides = [
    <div className="slide slide-wall" key="wall">
      <div className="slide-text">
        <h1>Furnish your flat by the month</h1>
        <p>{small.name}: bed, desk and fridge from</p>
        <p className="slide-price">{inr(sumRent(small.items, 24))}/month</p>
        <Link className="btn" to="/products">Rent now</Link>
        <ul><li>Free delivery</li><li>Full bill before you pay</li></ul>
      </div>
      <div className="wall" aria-hidden="true">{WALL.map((w) => <img key={w} src={photo(w)} alt="" />)}</div>
    </div>,
    <div className="slide slide-photo" key="photo">
      <div className="slide-text">
        <h2>The piece in the photo is the piece you get</h2>
        <p>We photograph your exact item before it leaves the warehouse.</p>
        <Link className="btn" to="/condition">See a sample record</Link>
      </div>
      <img src={photo('leather-sofa')} alt="Tan leather three-seater sofa" />
    </div>,
    <div className="slide slide-plan" key="plan">
      <div className="slide-text">
        <h2>Plan the whole flat in 3D</h2>
        <p>Add furniture, change the term and watch the monthly bill.</p>
        <Link className="btn" to="/plan">Open the 3D planner</Link>
      </div>
      <img src={photo('plan')} alt="3D view of a furnished flat" />
    </div>,
  ]
  const go = (n) => setSlide((n + slides.length) % slides.length)
  const end = (x) => {
    if (start.current !== null && Math.abs(x - start.current) > 50) go(slide + (x < start.current ? 1 : -1))
    start.current = null
  }
  return (
    <section className="hero" aria-roledescription="carousel" aria-label="Highlights"
      onTouchStart={(e) => { start.current = e.touches[0].clientX }} onTouchEnd={(e) => end(e.changedTouches[0].clientX)}>
      <div aria-live="polite">{slides[slide]}</div>
      <button type="button" className="rail-btn prev" onClick={() => go(slide - 1)} aria-label="Previous slide"><Icon name="left" /></button>
      <button type="button" className="rail-btn next" onClick={() => go(slide + 1)} aria-label="Next slide"><Icon name="right" /></button>
      <div className="dots">{slides.map((s, i) => <button key={s.key} type="button" aria-label={`Slide ${i + 1} of ${slides.length}`} aria-current={i === slide} onClick={() => go(i)} />)}</div>
    </section>
  )
}

function Offer({ offer }) {
  const { coupon, setCoupon } = useStore()
  const on = coupon === offer.code
  return (
    <article className="ticket">
      <h3>{offer.title}</h3>
      <p>{offer.detail}</p>
      <button type="button" className="text-link" aria-pressed={on} onClick={() => setCoupon(on ? '' : offer.code)}>{on ? `${offer.code} added to cart` : `Use code ${offer.code}`}</button>
    </article>
  )
}

export default function Home() {
  useTitle()
  const { months, setPlace, pin } = useStore()
  const tile = (to, label, name) => <Link key={label} to={to}><img src={photo(name)} alt="" />{label}</Link>
  const room = (to, label, name, cls) => <Link to={to} className={cls}><img src={photo(name)} alt="" loading="lazy" /><span>{label}<i><Icon name="arrow" size={18} /></i></span></Link>
  const cheapest = Math.min(...BUNDLES.map((b) => sumRent(b.items, 24)))
  return (
    <>
      <Hero />

      <section className="wrap section">
        <h2 className="center">Rent furniture</h2>
        <nav className="tiles" aria-label="Product categories">
          {CATEGORIES.map((c) => tile(`/products?category=${c.id}`, c.label, c.photo))}
          {tile('/bundles', 'Bundles', 'family')}
          {SMALL.map((c) => tile(c.to, c.label, c.photo))}
        </nav>
      </section>

      <section className="wrap mosaic" aria-label="Shop by room">
        <Link to="/bundles" className="m-big">
          <div><p>Setting up a new home?</p><h2>Rent a full set in one go</h2><strong>From {inr(cheapest)}/month</strong></div>
          <img src={photo('family')} alt="" />
          <span>Explore bundles<i><Icon name="arrow" size={18} /></i></span>
        </Link>
        {room('/products?room=bedroom', 'Bedroom', 'king-bed', 'm-a')}
        {room('/products?room=living', 'Living room', 'living', 'm-b')}
        {room('/products?category=storage', 'Storage', 'bookshelf', 'm-c')}
        {room('/products?category=appliances', 'Appliances', 'washer', 'm-d')}
      </section>

      <section className="banner">
        <div className="wrap">
          <div><h2>See it in 3D before you rent</h2><p>Place furniture in a sample flat and check the cost.</p><Link className="btn" to="/plan">Open the 3D planner</Link></div>
          <img src={photo('plan')} alt="" loading="lazy" />
        </div>
      </section>

      <section className="wrap section">
        <div className="head head-split"><h2>Offers and discounts</h2><Link className="text-link" to="/cart">Go to cart</Link></div>
        <div className="tickets">{OFFERS.map((o) => <Offer key={o.code} offer={o} />)}</div>
      </section>

      <section className="band">
        <div className="wrap section">
          <Rail label="Popular pieces to rent">
            {PICKS.map((x) => (
              <Link key={x.id} className="pick" to={`/products/${x.id}`}>
                <img src={photo(productById(x.id).photo)} alt="" loading="lazy" />
                <div><p>Rent from {inr(rentFor(x.id, 24))}/mo</p><h3>{x.label}</h3><span className="btn btn-white">Rent now</span></div>
              </Link>
            ))}
          </Rail>
        </div>
      </section>

      <section className="wrap section">
        <h2 className="center">Why choose <span className="mark">{BRAND}</span>?</h2>
        <ul className="why">{WHY.map((w) => <li key={w.title}><Icon name={w.icon} size={32} /><h3>{w.title}</h3><p>{w.text}</p></li>)}</ul>
      </section>

      <section className="band">
        <div className="wrap section">
          <div className="head head-split"><h2>How a rental goes</h2><Link className="text-link" to="/how-it-works">Read more</Link></div>
          <Rail label="Rental steps">
            {STEPS.map((s, i) => (
              <article key={s.title} className="step-card"><img src={photo(STEP_PHOTOS[i])} alt="" loading="lazy" /><div><h3>{i + 1}. {s.title}</h3><p>{s.text}</p></div></article>
            ))}
          </Rail>
        </div>
      </section>

      <section className="wrap section">
        <div className="head head-split"><h2>Where we deliver</h2><Link className="text-link" to="/waitlist">Not listed? Join the waitlist</Link></div>
        <ul className="area-cards">
          {AREAS.map((a) => (
            <li key={a.pin}><h3>{a.name}</h3><p>Bengaluru {a.pin}</p>
              <button type="button" className="text-link" aria-pressed={pin === a.pin} onClick={() => setPlace(a.pin, a.name)}>{pin === a.pin ? 'Delivering here' : 'Deliver here'}</button></li>
          ))}
        </ul>
      </section>

      <section className="edit">
        <div><h2>Never rented before</h2><p>{PRODUCTS.filter((x) => x.grade === 'New').length} pieces where you are the first to use them, from {inr(Math.min(...PRODUCTS.filter((x) => x.grade === 'New').map((x) => rentFor(x.id, months))))} a month.</p><Link className="btn" to="/products?grade=New">Rent now</Link></div>
        <img src={photo('king-bed')} alt="Upholstered king bed in a bright bedroom" loading="lazy" />
      </section>
    </>
  )
}
