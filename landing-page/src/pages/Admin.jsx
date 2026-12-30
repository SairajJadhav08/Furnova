import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { GRADES, api, areaName, day, inr, loadCatalogue, time } from '../data.js'
import { useStore } from '../store.jsx'
import { Field, Modal, PageHead, Trouble, useSubmit, useTitle } from '../ui.jsx'
import { ConditionPhoto, Status, Thread } from './Account.jsx'

const pickups = (d) => d.orders.flatMap((o) => o.items.filter((i) => i.status === 'Return booked').map((i) => ({ ...i, order: o }))).sort((a, b) => a.pickup.date.localeCompare(b.pickup.date))
const TABS = [
  ['checks', 'ID checks', (d) => d.idChecks.filter((c) => c.status === 'Pending').length],
  ['orders', 'Orders', (d) => d.orders.filter((o) => o.status === 'Confirmed').length],
  ['pickups', 'Pickups', (d) => pickups(d).length],
  ['help', 'Help requests', (d) => d.tickets.filter((t) => t.status === 'Open').length],
  ['stock', 'Stock and prices', () => 0],
  ['waitlist', 'Waitlist', () => 0],
]

function IdCheckRow({ check, reload }) {
  const [saying, setSaying] = useState(false)
  const decide = useSubmit(async (body) => { await api(`/admin/id-checks/${check.id}`, body); await reload() })
  return (
    <li className="team-row">
      <div><b>{check.name}</b><p>{check.type} ending {check.last4}</p><small>Account: {check.accountName}, +91 {check.phone}. Sent {time(check.createdAt)}</small></div>
      {check.status !== 'Pending' ? <div><Status>{check.status}</Status><p className="note">{check.reason || (check.depositNeeded ? 'With deposit' : 'No deposit')}</p></div> : saying ? (
        <form onSubmit={(e) => { e.preventDefault(); decide.submit({ approve: false, reason: new FormData(e.currentTarget).get('reason') }) }}>
          <Field label="What should the customer correct?" name="reason" error={decide.fields.reason} />
          <div className="row"><button className="btn" disabled={decide.busy}>Send back</button><button type="button" className="text-link" onClick={() => setSaying(false)}>Never mind</button></div>
        </form>
      ) : (
        <div className="row">
          <button type="button" className="btn" disabled={decide.busy} onClick={() => decide.submit({ approve: true, deposit: false })}>Approve, no deposit</button>
          <button type="button" className="btn btn-line" disabled={decide.busy} onClick={() => decide.submit({ approve: true, deposit: true })}>Approve with deposit</button>
          <button type="button" className="text-link" onClick={() => setSaying(true)}>Doesn’t match</button>
        </div>
      )}
      <Trouble>{decide.error}</Trouble>
    </li>
  )
}

// Phone photos are several MB, so they are made smaller before they are sent.
async function shrink(file) {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1400 / Math.max(image.width, image.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) })
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.82))
}

function Photos({ item, reload }) {
  const add = useSubmit(async ({ file, note }) => {
    if (!file?.size) throw new Error('Choose a photo.')
    const small = await shrink(file).catch(() => { throw new Error('This file isn’t a photo we can read.') })
    await api(`/admin/items/${item.id}/photos?note=${encodeURIComponent(note)}`, small)
    await reload()
  })
  const remove = useSubmit(async (id) => { await api(`/admin/photos/${id}`, undefined, 'DELETE'); await reload() })
  const locked = !['Reserved', 'To check'].includes(item.status)
  return (
    <div className="team-photos">
      <h4>{item.name} <small>{item.status}</small></h4>
      <div className="shots">{item.photos.map((p) => <div key={p.id}><ConditionPhoto {...p} />{!locked && <button type="button" className="text-link" onClick={() => remove.submit(p.id)}>Remove</button>}</div>)}</div>
      {!locked && (
        <form className="row" {...add.bind} key={item.photos.length}>
          <input type="file" name="file" accept="image/*" aria-label={`Photo of ${item.name}`} /><input name="note" placeholder="Marks, for example: scratch on left leg" aria-label="Note" maxLength={200} />
          <button className="btn btn-line" disabled={add.busy}>{add.busy ? 'Adding…' : 'Add photo'}</button>
        </form>
      )}
      <Trouble>{add.error || remove.error}</Trouble>
    </div>
  )
}

function OrderRow({ order, reload }) {
  const act = useSubmit(async (what) => { await api(`/admin/orders/${order.number}/${what}`, {}); await reload() })
  const cancel = () => { if (confirm(`Cancel ${order.number} for ${order.name}? A paid order is refunded in full.`)) act.submit('cancel') }
  return (
    <li>
      <details>
        <summary><span><b>{order.number}, {order.name}</b><small>{order.items.length} {order.items.length === 1 ? 'piece' : 'pieces'}, delivery {day(order.deliveryDate)}, {order.slot}</small></span><Status>{order.status}</Status><b>{inr(order.monthly)}<small>/month</small></b></summary>
        <p>+91 {order.phone}, {order.email}<br />{order.address}, {areaName(order.pin)}</p>
        {order.items.map((i) => <Photos key={i.id} item={i} reload={reload} />)}
        <p className="note">{order.bills.map((b) => `${b.kind} ${inr(Math.abs(b.amount))}: ${b.overdue ? 'Overdue' : b.status}`).join('. ')}</p>
        <div className="row">
          {order.status === 'Confirmed' && <button type="button" className="btn" disabled={act.busy} onClick={() => act.submit('delivered')}>Mark as delivered</button>}
          {['Requested', 'To pay', 'Confirmed'].includes(order.status) && <button type="button" className="text-link" onClick={cancel}>Cancel order</button>}
        </div>
        <Trouble>{act.error}</Trouble>
      </details>
    </li>
  )
}

function Collect({ item, reload, close }) {
  const job = item.pickup.reason === 'My job moved'
  const form = useSubmit(async (data) => {
    await api(`/admin/items/${item.id}/collect`, { damage: Number(data.damage || 0), damageNote: data.damageNote, proofSeen: data.proofSeen === 'on' })
    await reload()
    close()
  })
  return (
    <form {...form.bind}>
      <p>{item.name}, from {item.order.name}. The final bill uses the booked date, {day(item.pickup.date)}, even if you are late.</p>
      {item.photos.length > 0 && <div className="shots">{item.photos.map((p) => <ConditionPhoto key={p.id} {...p} />)}</div>}
      {job && <label className="switch"><input type="checkbox" name="proofSeen" /><span>I saw proof that their job moved<small>Without it, the early return fee applies.</small></span></label>}
      <Field label="Damage charge, ₹" name="damage" type="number" min={0} defaultValue={0} error={form.fields.damage} hint="Leave 0 for normal wear or marks already on record." />
      <Field label="What is damaged?" name="damageNote" error={form.fields.damageNote} />
      {!Object.keys(form.fields).length && <Trouble>{form.error}</Trouble>}
      <button className="btn" disabled={form.busy}>Collected, send the final bill</button>
    </form>
  )
}

function TicketRow({ ticket, reload }) {
  const [closing, setClosing] = useState(false)
  const resolve = useSubmit(async (data) => { await api(`/admin/tickets/${ticket.number}/resolve`, data); await reload() })
  return (
    <li>
      <details>
        <summary><span><b>{ticket.kind}{ticket.item ? `: ${ticket.item}` : ticket.bill ? `: ${ticket.bill}` : ''}</b><small>{ticket.number}, {ticket.customer.name}, +91 {ticket.customer.phone}. With {ticket.owner}{ticket.status === 'Open' ? `, due ${time(ticket.dueAt)}` : ''}</small></span><Status>{ticket.overdue ? 'Overdue' : ticket.status}</Status></summary>
        <Thread ticket={ticket} path="/admin/tickets" reload={reload}><button type="button" className="text-link" onClick={() => setClosing(true)}>Close this request</button></Thread>
        {closing && ticket.status === 'Open' && (
          <form className="step-box" {...resolve.bind}>
            <Field label="What was done? The customer sees this." name="body" as="textarea" rows={2} error={resolve.fields.body} />
            {!resolve.fields.body && <Trouble>{resolve.error}</Trouble>}
            <button className="btn" disabled={resolve.busy}>Close request</button>
          </form>
        )}
      </details>
    </li>
  )
}

function ProductRow({ product, reload }) {
  const [saved, setSaved] = useState(false)
  const form = useSubmit(async (d) => { await api(`/admin/products/${product.id}`, { rent: Number(d.rent), stock: Number(d.stock), grade: d.grade }, 'PATCH'); await reload(); setSaved(true) })
  return (
    <li>
      <form className="stock-row" {...form.bind} onInput={(e) => { form.bind.onInput(e); setSaved(false) }}>
        <b>{product.name}</b>
        <Field label="Rent, ₹" name="rent" type="number" min={1} defaultValue={product.rent} error={form.fields.rent} />
        <Field label="Free units" name="stock" type="number" min={0} defaultValue={product.stock} key={`s${product.stock}`} error={form.fields.stock} />
        <Field label="Condition" name="grade" as="select" defaultValue={product.grade}>{GRADES.map((g) => <option key={g.id}>{g.id}</option>)}</Field>
        <button className="btn btn-line" disabled={form.busy}>{saved ? 'Saved' : 'Save'}</button>
      </form>
    </li>
  )
}

function Pickups({ data, reload }) {
  const [item, setItem] = useState(null)
  const list = pickups(data)
  if (!list.length) return <div className="empty"><h2>No pickups booked</h2></div>
  return (
    <>
      <ul className="lines">{list.map((i) => <li key={i.id} className="team-row"><div><b>{i.name}</b><p>{day(i.pickup.date, true)}, {i.pickup.slot}. {i.pickup.reason}.</p><small>{i.order.name}, +91 {i.order.phone}, {i.order.address}, {areaName(i.order.pin)}</small></div><button type="button" className="btn" onClick={() => setItem(i)}>Collect</button></li>)}</ul>
      {item && <Modal title="Collect this piece" onClose={() => setItem(null)}><Collect item={item} reload={reload} close={() => setItem(null)} /></Modal>}
    </>
  )
}

export default function Admin() {
  useTitle('Team page')
  const { user } = useStore()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [problem, setProblem] = useState('')
  const reload = useCallback(async () => { setData(await api('/admin')); loadCatalogue().catch(() => {}) }, [])
  useEffect(() => { if (user.isAdmin) reload().catch((e) => setProblem(e.message)) }, [])
  if (!user.isAdmin) return <PageHead title="This page is for the team">Ask the site’s owner to add your number to the team list.</PageHead>
  const tab = TABS.some(([id]) => id === params.get('tab')) ? params.get('tab') : 'checks'
  const body = data && {
    checks: () => data.idChecks.length ? <ul className="lines">{data.idChecks.map((c) => <IdCheckRow key={c.id} check={c} reload={reload} />)}</ul> : <div className="empty"><h2>No ID checks yet</h2></div>,
    orders: () => data.orders.length ? <ul className="lines">{data.orders.map((o) => <OrderRow key={o.number} order={o} reload={reload} />)}</ul> : <div className="empty"><h2>No orders yet</h2></div>,
    pickups: () => <Pickups data={data} reload={reload} />,
    help: () => data.tickets.length ? <ul className="lines">{data.tickets.map((t) => <TicketRow key={t.number} ticket={t} reload={reload} />)}</ul> : <div className="empty"><h2>No help requests yet</h2></div>,
    stock: () => <><p className="note">Rent is for a 12-month term, before GST. Changes apply to new requests only.</p><ul className="lines">{data.products.map((p) => <ProductRow key={p.id} product={p} reload={reload} />)}</ul></>,
    waitlist: () => data.waitlist.length ? <ul className="mini-list">{data.waitlist.map((w) => <li key={w.email + w.pin}><span>{w.email}</span><span>{w.pin}, {time(w.createdAt)}</span></li>)}</ul> : <div className="empty"><h2>Nobody is waiting yet</h2></div>,
  }[tab]
  return (
    <>
      <PageHead title="Team page">Check IDs, deliver, collect and answer customers.</PageHead>
      <nav className="help-nav" aria-label="Team"><div className="wrap">
        {TABS.map(([id, label, count]) => <button key={id} type="button" className={tab === id ? 'active' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => setParams({ tab: id }, { replace: true })}>{label}{data && count(data) > 0 && ` (${count(data)})`}</button>)}
      </div></nav>
      <section className="wrap section account">{body ? body() : <p role="status">{problem || 'Loading…'}</p>}</section>
    </>
  )
}
