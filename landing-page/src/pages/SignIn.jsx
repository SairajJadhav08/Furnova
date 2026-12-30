import { useEffect, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { api } from '../data.js'
import { useStore } from '../store.jsx'
import { Field, Icon, Trouble, phoneDigits, photo, useSubmit, useTitle } from '../ui.jsx'

const POINTS = [
  { icon: 'cart', text: 'Your cart and wishlist on every device' },
  { icon: 'truck', text: 'Track your delivery and check each piece' },
  { icon: 'tool', text: 'Book repairs, moves and pickups yourself' },
]
const showPhone = (p) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`

function PhoneStep({ phone, onSent }) {
  const form = useSubmit(async (data) => {
    const digits = phoneDigits(data.phone)
    const { resendIn } = await api('/auth/code', { phone: digits })
    onSent(digits, resendIn)
  })
  return (
    <form {...form.bind}>
      <h1>Sign in or sign up</h1>
      <p>Enter your mobile number. We’ll text you a code to verify it.</p>
      <label className="field">Mobile number
        <span className="phone-box"><span aria-hidden="true">+91</span>
          <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="98765 43210" defaultValue={phone} autoFocus aria-invalid={Boolean(form.fields.phone)} /></span>
        {form.fields.phone && <span className="result error" role="alert">{form.fields.phone}</span>}
      </label>
      {!form.fields.phone && <Trouble>{form.error}</Trouble>}
      <button className="btn" disabled={form.busy}>{form.busy ? 'Sending…' : 'Send code'}</button>
    </form>
  )
}

function CodeStep({ phone, wait, onChangeNumber, onVerified }) {
  const [code, setCode] = useState('')
  const [left, setLeft] = useState(wait)
  const [note, setNote] = useState('')
  const box = useRef(null)
  useEffect(() => {
    if (left <= 0) return undefined
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])
  const verify = useSubmit(async () => onVerified(await api('/auth/verify', { phone, code: box.current.value })))
  const resend = useSubmit(async () => {
    const { resendIn } = await api('/auth/code', { phone })
    setCode('')
    setLeft(resendIn)
    setNote('We sent a new code.')
    box.current.focus()
  })
  const change = (value) => {
    const digits = value.replace(/\D/g, '').slice(0, 6)
    setCode(digits)
    setNote('')
    if (digits.length === 6 && !verify.busy) box.current.form.requestSubmit()
  }
  return (
    <form {...verify.bind}>
      <h1>Enter the code</h1>
      <p>We sent 6 digits to <b>{showPhone(phone)}</b>. <button type="button" className="text-link" onClick={onChangeNumber}>Change number</button></p>
      <label className="field">6-digit code
        <input ref={box} className="code-box" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} autoFocus aria-invalid={Boolean(verify.error)} onChange={(e) => change(e.target.value)} />
      </label>
      <Trouble>{verify.error || resend.error}</Trouble>
      <button className="btn" disabled={verify.busy || code.length < 6}>{verify.busy ? 'Checking…' : 'Verify'}</button>
      <p className="resend" role="status">
        {note && `${note} `}
        {left > 0 ? `You can ask for another code in ${left} seconds.` : <button type="button" className="text-link" disabled={resend.busy} onClick={() => resend.submit()}>Send a new code</button>}
      </p>
    </form>
  )
}

function DetailsStep() {
  const { setUser } = useStore()
  const form = useSubmit(async (data) => setUser(await api('/me', data, 'PATCH')))
  return (
    <form {...form.bind}>
      <h1>Tell us who you are</h1>
      <p>Your number is verified. We use your name and email for your rentals and bills.</p>
      <Field label="Full name" name="name" autoComplete="name" autoFocus error={form.fields.name} />
      <Field label="Email" name="email" type="email" autoComplete="email" error={form.fields.email} />
      {!Object.keys(form.fields).length && <Trouble>{form.error}</Trouble>}
      <button className="btn" disabled={form.busy}>{form.busy ? 'Saving…' : 'Continue'}</button>
    </form>
  )
}

export default function SignIn() {
  useTitle('Sign in')
  const { user, signIn } = useStore()
  const [params] = useSearchParams()
  const [step, setStep] = useState({ phone: '', wait: 0, sent: false })
  // Only a page of this site, never another address
  const next = /^\/(?![/\\])/.test(params.get('next') ?? '') ? params.get('next') : '/account'
  if (user?.complete) return <Navigate to={next} replace />
  return (
    <section className="wrap section">
      <div className="signin">
        <div className="signin-side">
          <h2>Your home, by the month</h2>
          <ul>{POINTS.map((p) => <li key={p.text}><Icon name={p.icon} />{p.text}</li>)}</ul>
          <img src={photo('mustard-chair')} alt="" />
        </div>
        <div className="signin-form">
          {user ? <DetailsStep />
            : step.sent ? <CodeStep phone={step.phone} wait={step.wait} onChangeNumber={() => setStep({ ...step, sent: false })} onVerified={signIn} />
              : <PhoneStep phone={step.phone} onSent={(phone, wait) => setStep({ phone, wait, sent: true })} />}
        </div>
      </div>
    </section>
  )
}
