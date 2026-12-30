import express from 'express'

// Sign in or sign up: ask for a code, then send it back. A new customer then adds a name and email with PATCH /me.
export function authRoutes({ accounts, signedIn, authLimit }) {
  const r = express.Router()
  r.post('/code', authLimit, async (req, res) => res.json(await accounts.sendCode(req.body ?? {})))
  r.post('/verify', authLimit, (req, res) => res.json(accounts.verifyCode(req.body ?? {})))
  r.post('/logout', signedIn, (req, res) => {
    if (req.body?.everywhere === true) accounts.signOutEverywhere(req.user)
    else accounts.signOut(req.token)
    res.json({ ok: true })
  })
  return r
}
