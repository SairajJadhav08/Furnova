import { Problem } from './util.js'

// Texts go out from your own Android phone and SIM, through the free app "SMS Gateway for Android" (sms-gate.app).
// On your own computer without it, the text is printed in the terminal instead.
export function createSms({ gateway, onRender }, { send = fetch, print = console.log } = {}) {
  if (gateway.user && gateway.password) {
    return async (phone, body, { minutes }) => {
      const res = await send(gateway.url, {
        method: 'POST', signal: AbortSignal.timeout(10_000),
        headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${gateway.user}:${gateway.password}`).toString('base64')}` },
        // ttl: if the phone is offline until the code has expired, the text isn't sent at all. Priority 100 skips the app's queue.
        body: JSON.stringify({ textMessage: { text: body }, phoneNumbers: [`+91${phone}`], ttl: minutes * 60, priority: 100 }),
      })
      if (!res.ok) throw new Error(`the SMS app answered ${res.status}${res.status === 401 ? ', so check SMS_GATEWAY_USER and SMS_GATEWAY_PASSWORD' : ''}`)
    }
  }
  // On the live server a code is never printed, because anyone who can read the logs could sign in with it.
  if (onRender) return async () => { throw new Problem(503, 'We can’t send codes yet. Please try again later.') }
  return async (phone, body) => print(`\n--- Text to +91 ${phone}\n${body}\n---\n`)
}
