import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'
import { ipKeyGenerator, rateLimit } from 'express-rate-limit'
import { transaction } from './db.js'
import { accountRoutes } from './routes/account.js'
import { adminRoutes } from './routes/admin.js'
import { authRoutes } from './routes/auth.js'
import { shopRoutes } from './routes/shop.js'
import { accounts } from './services/accounts.js'
import { billing } from './services/billing.js'
import { catalogue } from './services/catalogue.js'
import { orders } from './services/orders.js'
import { returns } from './services/returns.js'
import { conditionPhotos, support } from './services/support.js'
import { Problem, indiaDay } from './util.js'

const TEN_MINUTES = 10 * 60 * 1000
// Only this site's own code may run on the pages.
const PAGE_RULES = [
  "default-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' blob: data:", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'self'",
].join('; ')

// now, sms and limits are passed in so the tests can replace them.
export function createApp(db, { config, sms, now = () => new Date(), limits = {} }) {
  const { siteOrigins, ipHeader, siteDir } = config
  const ctx = { db, now, config, sms }
  ctx.accounts = accounts(ctx)
  ctx.catalogue = catalogue(ctx)
  ctx.billing = billing(ctx)
  ctx.orders = orders(ctx)
  ctx.returns = returns(ctx)
  ctx.support = support(ctx)
  ctx.photos = conditionPhotos(ctx)

  // Work that depends on the date: monthly bills, unpaid requests, old sessions. Runs hourly and when a new day starts.
  let lastRun = ''
  const daily = () => {
    transaction(db, () => {
      ctx.orders.expireUnpaid()
      ctx.billing.billRent()
      ctx.accounts.clearExpired()
    })
    lastRun = indiaDay(now())
  }

  const app = express()
  app.disable('x-powered-by')
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': PAGE_RULES,
    })
    next()
  })

  const api = express.Router()
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store') // stock, bills and orders change all the time
    if (!siteOrigins.length) return next()
    res.vary('Origin')
    if (siteOrigins.includes(req.get('origin'))) {
      res.set({
        'Access-Control-Allow-Origin': req.get('origin'), 'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE', 'Access-Control-Max-Age': '86400',
      })
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204)
    next()
  })

  const limiter = (limit, options) => rateLimit({
    windowMs: TEN_MINUTES, limit, standardHeaders: true, legacyHeaders: false,
    keyGenerator: (req) => ipKeyGenerator((ipHeader && req.get(ipHeader)) || req.ip),
    handler: (req, res) => res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' }),
    ...options,
  })
  ctx.authLimit = limiter(limits.auth ?? 20) // slows down guessing codes and sending texts to other people
  api.use(limiter(limits.write ?? 300, { skip: (req) => req.method === 'GET' || req.path === '/quote' }))
  api.use(express.json({ limit: '40kb' }))
  api.use((req, res, next) => {
    if (lastRun !== indiaDay(now())) daily()
    next()
  })

  // The browser sends its session token in a header. There are no cookies, so another website can't act for a visitor.
  ctx.signedIn = (req, res, next) => {
    req.token = req.get('authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]
    req.user = ctx.accounts.fromToken(req.token)
    if (!req.user) throw new Problem(401, 'Sign in to continue.')
    next()
  }
  ctx.adminOnly = (req, res, next) => {
    if (!ctx.accounts.isAdmin(req.user)) throw new Problem(403, 'This page is for the team.')
    next()
  }

  api.use(shopRoutes(ctx))
  api.use('/auth', authRoutes(ctx))
  api.use('/admin', adminRoutes(ctx))
  api.use(accountRoutes(ctx)) // last, because everything in it needs an account
  api.use((req, res) => res.status(404).json({ error: 'Not found.' }))
  app.use('/api', api)

  // Serves the built website, so one address runs everything.
  if (siteDir && existsSync(join(siteDir, 'index.html'))) {
    app.use(express.static(siteDir))
    app.get('/{*page}', (req, res, next) => (/\.\w+$/.test(req.path) ? next() : res.sendFile(join(siteDir, 'index.html'))))
  }
  app.use((req, res) => res.status(404).send('Not found'))

  app.use((error, req, res, next) => {
    if (error instanceof Problem) return res.status(error.status).json({ error: error.message, fields: error.fields })
    if (error.status === 413) return res.status(413).json({ error: 'That file is too large.' })
    if (error.status >= 400 && error.status < 500) return res.status(error.status).json({ error: 'That request could not be read.' })
    console.error(error)
    res.status(500).json({ error: 'Something went wrong on our side. Try again.' })
  })
  return { app, daily }
}
