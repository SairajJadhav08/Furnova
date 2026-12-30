import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useParams } from 'react-router-dom'
import { AREAS, api, apiFile, areaName, day, inr, loadCatalogue, productById, time } from '../data.js'
import { useStore } from '../store.jsx'
import { Field, Icon, Modal, PageHead, SlotFields, Trouble, photo, useSubmit, useTitle } from '../ui.jsx'
import NotFound from './NotFound.jsx'

const TABS = [['', 'My rentals'], ['bills', 'Bills'], ['help', 'Help'], ['profile', 'Profile']]

export const Status = ({ children }) => {
  const tone = { Cancelled: 'off', Expired: 'off', Rejected: 'off', Void: 'off', Active: 'good', Paid: 'good', Refunded: 'good', Resolved: 'good', Approved: 'good', Closed: 'quiet', Returned: 'quiet' }[children] ?? ''
  return <span className={`status ${tone}`}>{children}</span>
}

// A condition photo needs the session, so it can't be a plain image address.
export function ConditionPhoto({ id, note }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url
    let live = true
    apiFile(`/photos/${id}`).then((file) => { if (live) { url = URL.createObjectURL(file); setSrc(url) } }, () => {})
    return () => { live = false; if (url) URL.revokeObjectURL(url) }
  }, [id])
  return <figure className="condition-shot">{src ? <img src={src} alt={note || 'Your piece before delivery'} /> : <div />}<figcaption>{note || 'No marks'}</figcaption></figure>
}

const STEPS = ['Requested', 'To pay', 'Confirmed', 'Delivered', 'Active']
const STEP_NAMES = [['id', 'ID check'], ['arrow', 'First payment'], ['truck', 'Delivery'], ['camera', 'Check at the door'], ['calendar', 'Renting']]
function Progress({ status }) {
  const at = STEPS.indexOf(status)
  if (at < 0) return null
  return (
    <ol className="progress">
      {STEP_NAMES.map(([icon, name], i) => <li key={name} className={i < at || status === 'Active' ? 'done' : ''} aria-current={i === at ? 'step' : undefined}><i><Icon name={icon} size={20} /></i>{name}</li>)}
    </ol>
  )
}

function IdCheck({ user, reload }) {
  const form = useSubmit(async (data) => { await api('/me/id-check', data); await reload() })
  const check = user.idCheck
  if (check?.status === 'Approved') return <p className="deliver"><b>Your ID is verified.</b> {check.type} ending {check.last4}. {check.depositNeeded ? 'A refundable deposit of one month’s rent applies.' : 'You pay no deposit.'}</p>
  if (check?.status === 'Pending') return <p className="deliver"><b>We’re checking your ID.</b> {check.type} ending {check.last4}. You can pay as soon as it’s verified.</p>
  return (
    <form className="step-box" {...form.bind}>
      <h3>Verify your ID</h3>
      {check && <p className="result error">It didn’t match last time: {check.reason}</p>}
      <p className="note">We don’t keep a copy of your ID or its full number. The crew looks at the original at your door.</p>
      <div className="fields">
        <Field label="ID" name="type" as="select" error={form.fields.type}>{['Aadhaar', 'PAN', 'Passport', 'Driving licence'].map((x) => <option key={x}>{x}</option>)}</Field>
        <Field label="Last 4 characters" name="last4" maxLength={4} autoComplete="off" error={form.fields.last4} />
        <Field label="Name on the ID" name="name" defaultValue={user.name} error={form.fields.name} />
      </div>
      {!Object.keys(form.fields).length && <Trouble>{form.error}</Trouble>}
      <button className="btn" disabled={form.busy}>Send for checking</button>
    </form>
  )
}

export function BillDetail({ bill }) {
  return (
    <dl className="bill-lines">
      {bill.lines.map((l, i) => <div key={i}><dt>{l.label}</dt><dd>{l.amount < 0 ? `– ${inr(-l.amount)}` : inr(l.amount)}</dd></div>)}
      <div className="total"><dt>{bill.amount < 0 ? 'Back to you' : 'Total'}</dt><dd>{inr(Math.abs(bill.amount))}</dd></div>
    </dl>
  )
}

function PayBox({ bill, reload, onDone }) {
  const form = useSubmit(async ({ method }) => { await api(`/bills/${bill.number}/pay`, { method }); await reload(); onDone?.() })
  return (
    <form {...form.bind}>
      <BillDetail bill={bill} />
      <fieldset className="choice"><legend>Pay with</legend>
        {['UPI', 'Card'].map((m, i) => <label key={m}><input type="radio" name="method" value={m} defaultChecked={!i} />{m}</label>)}
      </fieldset>
      <p className="test-note">Test payment. No money moves and no card or UPI details are asked for.</p>
      <Trouble>{form.error}</Trouble>
      <button className="btn" disabled={form.busy}>{form.busy ? 'Paying…' : `Pay ${inr(bill.amount)}`}</button>
    </form>
  )
}

function Inspect({ order, reload }) {
  const [choice, setChoice] = useState({})
  const form = useSubmit(async () => { await api(`/orders/${order.number}/inspect`, { decisions: choice }); await reload(); loadCatalogue().catch(() => {}) })
  return (
    <form className="step-box" {...form.bind}>
      <h3>Check each piece</h3>
      <p className="note">Compare it with its condition photos. Rent starts only on what you accept, and anything you send back is refunded.</p>
      {order.items.map((i) => (
        <fieldset key={i.id} className="choice"><legend>{i.name}</legend>
          {[['accept', 'Accept'], ['reject', 'Send back']].map(([v, text]) => <label key={v}><input type="radio" name={`piece-${i.id}`} checked={choice[i.id] === v} onChange={() => setChoice({ ...choice, [i.id]: v })} />{text}</label>)}
        </fieldset>
      ))}
      <Trouble>{form.error}</Trouble>
      <button className="btn" disabled={form.busy || order.items.some((i) => !choice[i.id])}>Confirm</button>
    </form>
  )
}

function Renew({ item, reload, close }) {
  const [options, setOptions] = useState([])
  const [months, setMonths] = useState(0)
  const [problem, setProblem] = useState('')
  useEffect(() => { api(`/rentals/${item.id}/renewals`).then((o) => { setOptions(o); setMonths(12) }, (e) => setProblem(e.message)) }, [])
  const chosen = options.find((o) => o.months === months)
  const form = useSubmit(async () => { await api(`/rentals/${item.id}/renew`, { months, rent: chosen.rent }); await reload(); close() })
  if (problem) return <Trouble>{problem}</Trouble>
  return (
    <form {...form.bind}>
      <p>You pay {inr(item.renewal?.rent ?? item.rent)} a month now. The new rent starts only when the current term ends.</p>
      <fieldset className="choice wide"><legend>New term</legend>
        {options.map((o) => <label key={o.months}><input type="radio" name="months" checked={months === o.months} onChange={() => setMonths(o.months)} /><span>{o.months} months<b>{inr(o.rent)}/month + GST</b></span></label>)}
      </fieldset>
      {chosen && <p className="deliver">{inr(chosen.monthly)} a month with GST, from {day(chosen.from)} to {day(chosen.endsOn)} {chosen.endsOn.slice(0, 4)}.</p>}
      <Trouble>{form.error}</Trouble>
      <button className="btn" disabled={form.busy || !chosen}>Agree and renew</button>
    </form>
  )
}

const REASONS = [['done', 'I don’t need it any more'], ['job', 'My job moved'], ['other', 'Something else']]
function Return({ order, item, reload, close }) {
  const pieces = order.items.filter((i) => i.status === 'Active' || i.id === item.id)
  const [ids, setIds] = useState([item.id])
  const [reason, setReason] = useState('done')
  const [date, setDate] = useState('')
  const [quote, setQuote] = useState(null)
  const [again, setAgain] = useState(0)
  const moving = item.status === 'Return booked'
  useEffect(() => {
    if (!date || !ids.length) return setQuote(null)
    let live = true
    api('/returns/quote', { items: ids, date, reason }).then((q) => live && setQuote(q), () => live && setQuote(null))
    return () => { live = false }
  }, [ids.join(), date, reason])
  const form = useSubmit(async ({ slot }) => {
    try {
      await api('/returns', { items: ids, date, slot, reason })
    } catch (err) {
      if (err.status === 409) setAgain((n) => n + 1)
      throw err
    }
    await reload()
    close()
  })
  return (
    <form {...form.bind}>
      {pieces.length > 1 && !moving && (
        <fieldset className="choice wide"><legend>What are you returning?</legend>
          {pieces.map((i) => <label key={i.id}><input type="checkbox" checked={ids.includes(i.id)} onChange={() => setIds(ids.includes(i.id) ? ids.filter((x) => x !== i.id) : [...ids, i.id])} /><span>{i.name}</span></label>)}
        </fieldset>
      )}
      <Field label="Why?" name="reason" as="select" value={reason} onChange={(e) => setReason(e.target.value)} error={form.fields.reason} hint={reason === 'job' ? 'No early fee. Show the crew proof of the move at pickup.' : ''}>
        {REASONS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </Field>
      <div className="fields two"><SlotFields label="Pickup date" errors={form.fields} onDate={setDate} again={again} /></div>
      {quote && (
        <div className="final">
          <h3>Your final bill</h3>
          <dl className="bill-lines">
            {quote.items.flatMap((p) => p.lines.map((l) => <div key={p.id + l.label}><dt>{quote.items.length > 1 ? `${p.name}: ` : ''}{l.label}</dt><dd>{l.amount < 0 ? `– ${inr(-l.amount)}` : inr(l.amount)}</dd></div>))}
            <div className="total"><dt>{quote.total < 0 ? 'Back to you' : 'You pay'}</dt><dd>{inr(Math.abs(quote.total))}</dd></div>
          </dl>
          <p className="note">Rent stops on the pickup date, even if our crew is late. Damage beyond normal wear is added only after the crew has compared photos.</p>
        </div>
      )}
      <Trouble>{form.error}</Trouble>
      <button className="btn" disabled={form.busy || !quote}>{moving ? 'Change pickup' : 'Book pickup'}</button>
    </form>
  )
}

function Ask({ kind, fields = {}, label, placeholder, button, reload, close }) {
  const form = useSubmit(async ({ detail }) => { await api('/tickets', { kind, detail, ...fields }); await reload(); close() })
  return (
    <form {...form.bind}>
      <Field label={label} name="detail" as="textarea" rows={4} placeholder={placeholder} error={form.fields.detail} />
      {!Object.keys(form.fields).length && <Trouble>{form.error}</Trouble>}
      <p className="note">You get a named person and an answer within 48 hours.</p>
      <button className="btn" disabled={form.busy}>{button}</button>
    </form>
  )
}

function Move({ order, reload, close }) {
  const form = useSubmit(async (data) => { await api('/tickets', { kind: 'Move', order: order.number, ...data }); await reload(); close() })
  return (
    <form {...form.bind}>
      <p>One move a year is free, including taking the furniture apart and refitting it.</p>
      <Field label="New address" name="address" as="textarea" rows={3} error={form.fields.address} />
      <Field label="Area" name="pin" as="select" error={form.fields.pin}><option value="">Choose an area</option>{AREAS.map((a) => <option key={a.pin} value={a.pin}>{a.name}, {a.pin}</option>)}</Field>
      <div className="fields two"><SlotFields label="Moving date" errors={form.fields} /></div>
      {!Object.keys(form.fields).length && <Trouble>{form.error}</Trouble>}
      <button className="btn" disabled={form.busy}>Book the move</button>
    </form>
  )
}

function Piece({ order, item, open, reload }) {
  const product = productById(item.productId)
  const undo = useSubmit(async () => { await api('/returns/cancel', { items: [item.id] }); await reload() })
  const soon = item.status === 'Active' && !item.renewal && (Date.parse(item.endsOn) - Date.now()) / 864e5 <= 30
  return (
    <li>
      {product && <img src={photo(product.photo)} alt="" />}
      <div>
        <h3>{item.name}</h3>
        {item.status === 'Active' && <p>Since {day(item.startsOn)}, term ends {day(item.endsOn)} {item.endsOn.slice(0, 4)}</p>}
        {item.status === 'Active' && item.renewal && <p>Renewed: {inr(item.renewal.rent)}/month from {day(item.renewal.from)} {item.renewal.from.slice(0, 4)}</p>}
        {item.status === 'Return booked' && <p>Pickup on {day(item.pickup.date, true)}, {item.pickup.slot}</p>}
        {item.status === 'Returned' && <p>Returned on {day(item.returnedOn)}</p>}
        {item.status === 'Rejected' && <p>Sent back at the door</p>}
        {!item.startsOn && item.status !== 'Rejected' && <p>{item.months} months</p>}
        {soon && <p className="result ok">Your term {item.endsOn < new Date().toISOString().slice(0, 10) ? 'has ended' : 'is about to end'}. Renew to see the new rent, or do nothing and carry on at the same rent.</p>}
        {item.photos.length > 0 && <div className="shots">{item.photos.map((p) => <ConditionPhoto key={p.id} {...p} />)}</div>}
        {['Active', 'Return booked'].includes(item.status) && (
          <div className="piece-actions">
            {item.status === 'Active' && !(item.renewal?.from > new Date().toISOString().slice(0, 10)) && <button type="button" className="text-link" onClick={() => open('Renew', item)}>Renew</button>}
            <button type="button" className="text-link" onClick={() => open('Repair', item)}>Get it repaired</button>
            <button type="button" className="text-link" onClick={() => open('Return', item)}>{item.pickup ? 'Change pickup' : 'Return'}</button>
            {item.pickup && <button type="button" className="text-link" disabled={undo.busy} onClick={() => undo.submit()}>Keep it</button>}
          </div>
        )}
        <Trouble>{undo.error}</Trouble>
      </div>
      <b>{inr(item.rent)}<small>/month</small></b>
    </li>
  )
}

const DIALOGS = {
  Renew: { title: 'Renew your rental', body: Renew },
  Return: { title: 'Return furniture', body: Return },
  Move: { title: 'Move to a new address', body: Move },
  Repair: { title: 'Get it repaired', body: (p) => <Ask {...p} kind="Repair" fields={{ item: p.item.id }} label={`What’s wrong with the ${p.item.name.toLowerCase()}?`} button="Ask for a repair" /> },
}

function OrderCard({ order, account, reload }) {
  const [dialog, setDialog] = useState(null)
  const [asking, setAsking] = useState(false)
  const cancel = useSubmit(async () => { await api(`/orders/${order.number}/cancel`, {}); await reload(); loadCatalogue().catch(() => {}) })
  const bill = account.bills.find((b) => b.order === order.number && b.kind === 'First payment' && b.status === 'Due')
  const canCancel = ['Requested', 'To pay', 'Confirmed'].includes(order.status)
  const Body = dialog && DIALOGS[dialog.name].body
  return (
    <article className="order-card">
      <div className="order-head"><h2>{order.number}</h2><Status>{order.status}</Status></div>
      <Progress status={order.status} />
      {order.status === 'Requested' && <IdCheck user={account.user} reload={reload} />}
      {bill && <div className="step-box"><h3>Your first payment</h3><PayBox bill={bill} reload={reload} /></div>}
      {order.payBy && <p className="note">Your items and slot are held. Pay by {day(order.payBy, true)} to keep them.</p>}
      {order.status === 'Expired' && <p className="note">This wasn’t paid before the delivery day, so the items were released.</p>}
      {order.status === 'Delivered' && <Inspect order={order} reload={reload} />}
      {['Requested', 'To pay', 'Confirmed'].includes(order.status) && (
        <dl className="facts">
          <div><dt>Delivery day</dt><dd>{day(order.deliveryDate, true)}</dd></div><div><dt>Time slot</dt><dd>{order.slot}</dd></div><div><dt>Address</dt><dd>{areaName(order.pin)}</dd><p>{order.address}</p></div>
        </dl>
      )}
      <ul className="order-items">{order.items.map((i) => <Piece key={i.id} order={order} item={i} reload={reload} open={(name, item) => setDialog({ name, item })} />)}</ul>
      <div className="row">
        {order.status === 'Active' && <button type="button" className="btn btn-line" onClick={() => setDialog({ name: 'Move' })}>Move to a new address</button>}
        {canCancel && (asking
          ? <><span>{order.status === 'Confirmed' ? 'Cancel and get a full refund?' : 'Cancel this request?'}</span><button type="button" className="btn" disabled={cancel.busy} onClick={() => cancel.submit()}>Yes, cancel it</button><button type="button" className="btn btn-line" onClick={() => setAsking(false)}>Keep it</button></>
          : <button type="button" className="text-link" onClick={() => setAsking(true)}>Cancel request</button>)}
      </div>
      <Trouble>{cancel.error}</Trouble>
      {dialog && <Modal title={DIALOGS[dialog.name].title} onClose={() => setDialog(null)}><Body order={order} item={dialog.item} reload={reload} close={() => setDialog(null)} /></Modal>}
    </article>
  )
}

function Rentals({ account, reload }) {
  const sent = useLocation().state?.sent
  const past = ['Closed', 'Cancelled', 'Expired']
  const now = account.orders.filter((o) => !past.includes(o.status))
  const old = account.orders.filter((o) => past.includes(o.status))
  if (!account.orders.length) return <div className="empty"><h2>Nothing rented yet</h2><p>Choose a ready-made set or pick single pieces.</p><div className="row"><Link className="btn" to="/products">Browse products</Link><Link className="btn btn-line" to="/bundles">See bundles</Link></div></div>
  return (
    <>
      {sent && now.some((o) => o.number === sent && ['Requested', 'To pay'].includes(o.status)) && <p className="deliver" role="status"><b>Request {sent} is in.</b> Your items and delivery slot are held for you.</p>}
      {now.map((o) => <OrderCard key={o.number} order={o} account={account} reload={reload} />)}
      {old.length > 0 && <details className="older"><summary>Past requests ({old.length})</summary>{old.map((o) => <OrderCard key={o.number} order={o} account={account} reload={reload} />)}</details>}
    </>
  )
}

function Bills({ account, reload }) {
  const { setUser } = useStore()
  const [dialog, setDialog] = useState(null)
  const auto = useSubmit(async () => { setUser(await api('/me', { autopay: !account.user.autopay }, 'PATCH')); await reload() })
  return (
    <>
      <div className="row bill-tools">
        <label className="switch"><input type="checkbox" checked={account.user.autopay} disabled={auto.busy} onChange={() => auto.submit()} /><span>Autopay<small>Pays each month’s rent on its due date. Test payments only.</small></span></label>
        {account.credit > 0 && <p className="deliver"><b>{inr(account.credit)} credit</b> comes off your next bill.</p>}
      </div>
      <Trouble>{auto.error}</Trouble>
      {!account.bills.length && <div className="empty"><h2>No bills yet</h2><p>Your first one appears after your ID check.</p></div>}
      <ul className="lines">
        {account.bills.map((b) => (
          <li key={b.number}>
            <details>
              <summary><span><b>{b.kind}</b><small>{b.number}, {b.status === 'Due' ? `due ${day(b.dueOn)}` : day(b.paidAt.slice(0, 10))}</small></span><Status>{b.overdue ? 'Overdue' : b.status}</Status><b>{b.amount < 0 ? `– ${inr(-b.amount)}` : inr(b.amount)}</b></summary>
              <BillDetail bill={b} />
              {b.reference && <p className="note">{b.method}, reference {b.reference}. For request {b.order}.</p>}
              <div className="row">
                {b.status === 'Due' && <button type="button" className="btn" onClick={() => setDialog({ pay: true, bill: b })}>Pay {inr(b.amount)}</button>}
                <button type="button" className="text-link" onClick={() => setDialog({ bill: b })}>Something looks wrong</button>
              </div>
            </details>
          </li>
        ))}
      </ul>
      {dialog && (
        <Modal title={dialog.pay ? 'Pay this bill' : `Ask about ${dialog.bill.number}`} onClose={() => setDialog(null)}>
          {dialog.pay ? <PayBox bill={dialog.bill} reload={reload} onDone={() => setDialog(null)} /> : <Ask kind="Dispute" fields={{ bill: dialog.bill.number }} label="What looks wrong?" button="Send" reload={reload} close={() => setDialog(null)} />}
        </Modal>
      )}
    </>
  )
}

export function Thread({ ticket, path, reload, children }) {
  const reply = useSubmit(async ({ body }) => { await api(`${path}/${ticket.number}/messages`, { body }); await reload() })
  return (
    <>
      {ticket.move && <p className="deliver">New address: {ticket.move.address}, {areaName(ticket.move.pin)}. {day(ticket.move.date, true)}, {ticket.move.slot}.</p>}
      <ul className="thread">{ticket.messages.map((m, i) => <li key={i} className={m.fromTeam ? 'team' : ''}><p>{m.body}</p><small>{m.author}, {time(m.createdAt)}</small></li>)}</ul>
      {ticket.status === 'Open' && (
        <form {...reply.bind} key={ticket.messages.length}>
          <Field label="Add a message" name="body" as="textarea" rows={2} error={reply.fields.body} />
          {!reply.fields.body && <Trouble>{reply.error}</Trouble>}
          <div className="row"><button className="btn btn-line" disabled={reply.busy}>Send</button>{children}</div>
        </form>
      )}
    </>
  )
}

function Help({ account, reload }) {
  const [asking, setAsking] = useState(false)
  return (
    <>
      <div className="row bill-tools"><button type="button" className="btn" onClick={() => setAsking(true)}>Ask a question</button><p className="note">For a repair, a move or a return, use the buttons next to your furniture in <Link to="/account">My rentals</Link>.</p></div>
      {!account.tickets.length && <div className="empty"><h2>No requests yet</h2><p>When you ask for something, you see who has it and by when.</p></div>}
      <ul className="lines">
        {account.tickets.map((t) => (
          <li key={t.number}>
            <details open={t.status === 'Open'}>
              <summary><span><b>{t.kind}{t.item ? `: ${t.item}` : t.bill ? `: ${t.bill}` : ''}</b><small>{t.number}, with {t.owner}{t.status === 'Open' ? `, ${t.overdue ? 'was due' : 'due'} ${time(t.dueAt)}` : ''}</small></span><Status>{t.overdue ? 'Overdue' : t.status}</Status></summary>
              <Thread ticket={t} path="/tickets" reload={reload} />
            </details>
          </li>
        ))}
      </ul>
      {asking && <Modal title="Ask a question" onClose={() => setAsking(false)}><Ask kind="Question" label="How can we help?" button="Send" reload={reload} close={() => setAsking(false)} /></Modal>}
    </>
  )
}

function Profile({ account, reload }) {
  const { setUser, signOut } = useStore()
  const [saved, setSaved] = useState(false)
  const form = useSubmit(async (data) => { setUser(await api('/me', data, 'PATCH')); await reload(); setSaved(true) })
  const remove = useSubmit(async (id) => { await api(`/me/addresses/${id}`, undefined, 'DELETE'); await reload() })
  const everywhere = useSubmit(async () => { await api('/auth/logout', { everywhere: true }); signOut() })
  return (
    <div className="profile">
      <form {...form.bind} onInput={(e) => { form.bind.onInput(e); setSaved(false) }}>
        <h2>Your details</h2>
        <Field label="Full name" name="name" defaultValue={account.user.name} autoComplete="name" error={form.fields.name} />
        <Field label="Email" name="email" type="email" defaultValue={account.user.email} autoComplete="email" error={form.fields.email} />
        <Field label="Mobile number" value={`+91 ${account.user.phone}`} readOnly hint="Verified. You sign in with this number." />
        {!Object.keys(form.fields).length && <Trouble>{form.error}</Trouble>}
        <div className="row"><button className="btn" disabled={form.busy}>Save</button><span role="status" className="result ok">{saved && 'Saved.'}</span></div>
      </form>
      <div>
        <h2>ID check</h2>
        <IdCheck user={account.user} reload={reload} />
        <h2>Saved addresses</h2>
        {account.addresses.length ? <ul className="mini-list">{account.addresses.map((a) => <li key={a.id}><span>{a.address}, {areaName(a.pin)}</span><button type="button" className="text-link" onClick={() => remove.submit(a.id)}>Remove</button></li>)}</ul> : <p className="note">An address is saved when you place a request.</p>}
        <h2>Signed in somewhere else?</h2>
        <button type="button" className="btn btn-line" disabled={everywhere.busy} onClick={() => everywhere.submit()}>Sign out on every device</button>
        <Trouble>{remove.error || everywhere.error}</Trouble>
      </div>
    </div>
  )
}

export default function Account() {
  const { tab = '' } = useParams()
  const { setUser } = useStore()
  const [account, setAccount] = useState(null)
  const [problem, setProblem] = useState('')
  const title = TABS.find(([id]) => id === tab)?.[1]
  useTitle(title ?? 'Page not found')
  const reload = useCallback(async () => {
    const fresh = await api('/me/account')
    setAccount(fresh)
    setUser(fresh.user)
  }, [])
  useEffect(() => { reload().catch((e) => setProblem(e.message)) }, [tab])
  if (!title) return <NotFound />
  const Page = { '': Rentals, bills: Bills, help: Help, profile: Profile }[tab]
  const due = account?.bills.filter((b) => b.status === 'Due').length
  return (
    <>
      <PageHead title={title} />
      <nav className="help-nav" aria-label="Your account"><div className="wrap">{TABS.map(([id, label]) => <NavLink key={id} end to={`/account${id && `/${id}`}`}>{label}{id === 'bills' && due > 0 && ` (${due} to pay)`}</NavLink>)}</div></nav>
      <section className="wrap section account">{account ? <Page account={account} reload={reload} /> : <p role="status">{problem || 'Loading…'}</p>}</section>
    </>
  )
}
