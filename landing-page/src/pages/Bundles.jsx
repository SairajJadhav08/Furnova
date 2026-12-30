import { Link } from 'react-router-dom'
import { BUNDLES, PLANNER, inr, productById, rentFor, sumRent } from '../data.js'
import { useStore } from '../store.jsx'
import { AddButton, PageHead, TermPicker, photo, useTitle } from '../ui.jsx'

export default function Bundles() {
  useTitle('Bundles')
  const { months, setMonths } = useStore()
  return (
    <>
      <PageHead title="Bundles" aside={<TermPicker months={months} setMonths={setMonths} name="bundle-term" />}>
        Ready-made sets by home size. Remove or add any piece in your cart.
      </PageHead>
      <div className="wrap bundle-list">
        {BUNDLES.map((b) => {
          const pieces = PLANNER.filter((i) => b.items.includes(i.product)).map((i) => i.id)
          return (
            <article key={b.id} id={b.id}>
              <img src={photo(b.photo)} alt="" />
              <div>
                <h2>{b.name}</h2>
                <p>{b.who}</p>
                <ul>
                  {b.items.map((id) => (
                    <li key={id}><Link to={`/products/${id}`}>{productById(id).name}</Link><span>{inr(rentFor(id, months))}</span></li>
                  ))}
                </ul>
                <p className="price price-big"><b>{inr(sumRent(b.items, months))}</b>/month + GST</p>
                <div className="row">
                  <AddButton ids={b.items} label="Add bundle to cart" />
                  <Link className="btn btn-line" to={`/plan?items=${pieces.join(',')}`}>See it in 3D</Link>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
