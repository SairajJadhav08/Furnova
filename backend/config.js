import { join } from 'node:path'

const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean)

// Everything that changes between your computer and the live server. See .env.example.
export function readConfig(env = process.env) {
  const onRender = Boolean(env.RENDER)
  const port = Number(env.PORT) || 4000
  const siteOrigins = list(env.SITE_ORIGIN).map((s) => s.replace(/\/+$/, ''))
  return {
    onRender,
    port,
    host: env.HOST || (onRender ? '0.0.0.0' : '127.0.0.1'), // 127.0.0.1 means this computer only
    dbFile: env.DB_FILE || join(import.meta.dirname, 'data', 'rental.db'),
    siteDir: join(import.meta.dirname, '..', 'landing-page', 'dist'),
    siteOrigins, // other addresses whose pages may call this API
    ipHeader: onRender ? 'cf-connecting-ip' : '', // set by Cloudflare, which is in front of Render; anywhere else a visitor could fake it
    adminPhones: list(env.ADMIN_PHONES).map((p) => p.replace(/\D/g, '').slice(-10)),
    gateway: {
      user: text(env.SMS_GATEWAY_USER), password: text(env.SMS_GATEWAY_PASSWORD),
      url: text(env.SMS_GATEWAY_URL) || 'https://api.sms-gate.app/3rdparty/v1/messages',
    },
  }
}
const text = (v) => (v || '').trim()
