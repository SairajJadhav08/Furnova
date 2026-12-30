import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PLANNER, inr, productById, rentFor, sumRent } from '../data.js'
import { useStore } from '../store.jsx'
import { AddButton, BillLines, PageHead, TermPicker, photo, useTitle } from '../ui.jsx'

function Room({ selected }) {
  const canvas = useRef(null)
  const room = useRef(null)
  const latest = useRef(selected)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    import('../roomScene.js')
      .then(({ createRoom }) => {
        if (live) room.current = createRoom(canvas.current, latest.current)
      })
      .catch(() => live && setFailed(true))
    return () => {
      live = false
      room.current?.dispose()
      room.current = null
    }
  }, [])

  useEffect(() => {
    latest.current = selected
    room.current?.set(selected)
  }, [selected])

  const names = PLANNER.filter((i) => selected.includes(i.id)).map((i) => i.short.toLowerCase())
  if (failed) return <img className="room-fallback" src={photo('plan')} alt="A furnished flat. The live 3D view needs WebGL." />
  return (
    <canvas ref={canvas} className="room" role="img"
      aria-label={names.length ? `3D flat with: ${names.join(', ')}` : 'An empty 3D flat'} />
  )
}

export default function Plan() {
  useTitle('Plan your flat')
  const { months, setMonths } = useStore()
  const [params, setParams] = useSearchParams()
  const raw = params.get('items')
  const selected = (raw === null ? 'bed,sofa,wardrobe,desk,fridge' : raw).split(',').filter((id) => PLANNER.some((i) => i.id === id))
  const toggle = (id) => {
    const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]
    setParams({ items: next.join(',') }, { replace: true })
  }
  const key = selected.join()
  const [stable, setStable] = useState(selected)
  useEffect(() => setStable(key ? key.split(',') : []), [key])
  const products = PLANNER.filter((i) => selected.includes(i.id)).map((i) => i.product)

  return (
    <>
      <PageHead title="Plan your flat in 3D">Add or remove furniture and see what it costs each month.</PageHead>
      <section className="wrap planner">
        <div className="stage">
          <Room selected={stable} />
          <aside className="bill" aria-label="Your monthly bill">
            <TermPicker months={months} setMonths={setMonths} name="plan-term" />
            <BillLines rent={sumRent(products, months)} count={products.length} />
            {products.length > 0 && <AddButton ids={products} label="Add all to cart" />}
          </aside>
        </div>
        <div className="toggles" role="group" aria-label="Add or remove items">
          {PLANNER.map((i) => {
            const on = selected.includes(i.id)
            return (
              <button key={i.id} type="button" aria-pressed={on} title={productById(i.product).name} onClick={() => toggle(i.id)}>
                <span className="tick" aria-hidden="true">{on ? '✓' : '+'}</span>
                <span>{i.short}<small>{inr(rentFor(i.product, months))}</small></span>
              </button>
            )
          })}
        </div>
      </section>
    </>
  )
}
