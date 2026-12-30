import { createApp } from './app.js'
import { readConfig } from './config.js'
import { openDb } from './db.js'
import { createSms } from './sms.js'

const config = readConfig()
const { onRender, port, gateway } = config
if (onRender && !process.env.DB_FILE) console.warn('WARNING: DB_FILE is not set to a file on a persistent disk. Accounts and rentals will be lost on the next deploy or restart.')
if (!gateway.user || !gateway.password) {
  console.warn(onRender ? 'WARNING: The SMS_GATEWAY settings are missing, so nobody can sign in.' : 'Sign-in codes will be printed here. To text them from your own phone, see the README.')
}
if (!config.adminPhones.length) console.log('Nobody can open the team page. To choose who can, set ADMIN_PHONES.')

const db = openDb(config.dbFile)
const { app, daily } = createApp(db, { config, sms: createSms(config) })
const runDaily = () => { try { daily() } catch (error) { console.error('Daily work failed:', error) } }
runDaily()
setInterval(runDaily, 60 * 60 * 1000).unref()

const server = app.listen(port, config.host, (error) => {
  if (error) {
    console.error(error.code === 'EADDRINUSE' ? `Port ${port} is already in use. Is the site already running?` : error)
    process.exit(1)
  }
  console.log(onRender ? `Running on port ${port}` : `Running at http://localhost:${port}`)
})
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => { db.close(); process.exit(0) }))
}
