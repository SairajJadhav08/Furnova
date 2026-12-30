import { join } from 'node:path'
import { createApp } from './app.js'
import { openDb } from './db.js'

const here = import.meta.dirname
const port = Number(process.env.PORT) || 4000
const onRender = Boolean(process.env.RENDER)
if (onRender && !process.env.DB_FILE) console.warn('WARNING: DB_FILE is not set to a file on a persistent disk. Saved requests will be lost on the next deploy or restart.')

const host = process.env.HOST || (onRender ? '0.0.0.0' : '127.0.0.1') // 127.0.0.1 means this computer only
const db = openDb(process.env.DB_FILE || join(here, 'data', 'rental.db'))
const app = createApp(db, {
  adminKey: process.env.ADMIN_KEY,
  siteDir: join(here, '..', 'landing-page', 'dist'),
  siteOrigins: (process.env.SITE_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
  ipHeader: onRender ? 'cf-connecting-ip' : '', // set by Cloudflare, which is in front of Render; anywhere else a visitor could fake it
})

const server = app.listen(port, host, (error) => {
  if (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Is the site already running?` : error)
    process.exit(1)
  }
  console.log(onRender ? `Running on port ${port}` : `Running at http://localhost:${port}`)
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => { db.close(); process.exit(0) }))
}
