import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AREAS, FAQS, GRADES, RULES, STEPS } from '../data.js'
import { HelpNav, PageHead, Waitlist, photo, useTitle } from '../ui.jsx'

const MARKS = [
  { x: 14, y: 60, title: 'Left arm', text: 'Light creasing in the leather' },
  { x: 51, y: 69, title: 'Middle seat', text: 'No stains, cushion firm' },
  { x: 85.5, y: 89, title: 'Front leg', text: '1 cm scratch, noted before delivery' },
]

export function Condition() {
  useTitle('Condition photos')
  const [active, setActive] = useState(2)
  return (
    <>
      <PageHead title="Condition photos">The piece in the photos is the piece you get, with every mark on record.</PageHead>
      <HelpNav />
      <section className="wrap section condition">
        <div className="condition-photo">
          <img src={photo('leather-sofa')} alt="Tan leather three-seater sofa against a plain wall" />
          {MARKS.map((m, i) => (
            <button key={m.title} type="button" style={{ left: `${m.x}%`, top: `${m.y}%` }} aria-pressed={active === i}
              aria-label={`${m.title}: ${m.text}`} onClick={() => setActive(i)}>{i + 1}</button>
          ))}
        </div>
        <div>
          <h2>A sample record</h2>
          <p>Tan leather three-seater. Condition grade: gently used.</p>
          <ol className="marks">
            {MARKS.map((m, i) => (
              <li key={m.title} className={active === i ? 'on' : ''}>
                <button type="button" onClick={() => setActive(i)}><b>{m.title}</b><span>{m.text}</span></button>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="band">
        <div className="wrap section two-col">
          <h2>When the photos are used</h2>
          <dl className="table">
            <div><dt>Before dispatch</dt><dd>We take 3 to 4 dated photos of your exact piece and share them with you.</dd></div>
            <div><dt>At your door</dt><dd>You and the crew check each item against the record. Reject anything that doesn’t match.</dd></div>
            <div><dt>At pickup</dt><dd>New photos are compared with the old ones. A mark already on record is never charged to you.</dd></div>
          </dl>
        </div>
      </section>
      <section className="wrap section two-col">
        <h2>What each grade means</h2>
        <dl className="table">{GRADES.map((g) => <div key={g.id}><dt>{g.id}</dt><dd>{g.text}</dd></div>)}</dl>
      </section>
    </>
  )
}

export function Rules() {
  useTitle('Our rules')
  return (
    <>
      <PageHead title="Our rules">What happens, and what it costs, when plans change.</PageHead>
      <HelpNav />
      <section className="wrap section">
        <dl className="table table-wide">{RULES.map((r) => <div key={r.when}><dt>{r.when}</dt><dd>{r.what}</dd></div>)}</dl>
        <p className="note rules-note">Proposed pilot terms. The final rental agreement will confirm them.</p>
        <p><Link className="btn btn-line" to="/questions">Read common questions</Link></p>
      </section>
    </>
  )
}

export function HowItWorks() {
  useTitle('How it works')
  return (
    <>
      <PageHead title="How it works">From an empty flat to the day you hand everything back.</PageHead>
      <HelpNav />
      <section className="wrap section how">
        <ol className="steps">
          {STEPS.map((s, i) => <li key={s.title}><span aria-hidden="true">{i + 1}</span><div><h2>{s.title}</h2><p>{s.text}</p></div></li>)}
        </ol>
        <div className="how-side">
          <img src={photo('onebhk')} alt="Grey sofa and round wooden tables in a light living room" />
          <div className="row">
            <Link className="btn" to="/products">Browse products</Link>
            <Link className="btn btn-line" to="/plan">Plan your flat</Link>
          </div>
        </div>
      </section>
    </>
  )
}

export function Questions() {
  useTitle('Questions')
  return (
    <>
      <PageHead title="Questions">Short answers on paying, delivery, repairs and returns.</PageHead>
      <HelpNav />
      <div className="wrap section faqs">
        {FAQS.map((g) => (
          <section key={g.group}>
            <h2>{g.group}</h2>
            <div>{g.items.map((f, i) => <details key={f.q} open={i === 0}><summary>{f.q}</summary><p>{f.a}</p></details>)}</div>
          </section>
        ))}
      </div>
    </>
  )
}

export function WaitlistPage() {
  useTitle('Join the waitlist')
  return (
    <>
      <Waitlist as="h1" />
      <section className="wrap suggest">
        <h2>Areas we already deliver to</h2>
        <ul className="area-cards">{AREAS.map((a) => <li key={a.pin}><h3>{a.name}</h3><p>Bengaluru {a.pin}</p></li>)}</ul>
      </section>
    </>
  )
}
