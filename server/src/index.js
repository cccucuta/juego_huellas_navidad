import { existsSync } from 'node:fs'
import { createApp } from './app.js'
import { config } from './config.js'
import { createPool, describeDbError } from './db.js'
import { runMigrations } from './migrate.js'

const pool = createPool(config.databaseUrl)

// Conecta y migra una sola vez; si PostgreSQL aún no está arriba, se reintenta
// en la siguiente petición en lugar de tumbar el servidor.
let databaseReady = null
function ensureDatabase() {
  databaseReady ??= runMigrations(pool, { log: console.log })
    .then(() => console.log('[db] PostgreSQL conectado y con las migraciones al día'))
    .catch((err) => {
      databaseReady = null
      throw err
    })
  return databaseReady
}

const app = createApp({
  pool,
  ensureDatabase,
  timezone: config.timezone,
  clientDist: config.clientDist,
  adminUser: config.adminUser,
  adminPassword: config.adminPassword,
})

const server = app.listen(config.port, () => {
  const url = `http://localhost:${config.port}`
  console.log(
    existsSync(config.clientDist)
      ? `🎄 Juego y API listos en ${url}  (zona horaria: ${config.timezone})`
      : `🎄 API lista en ${url}/api  (zona horaria: ${config.timezone})`,
  )
})

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`✖ El puerto ${config.port} ya está en uso. Cambia PORT en el archivo .env.`)
  } else {
    console.error(err)
  }
  process.exit(1)
})

ensureDatabase().catch((err) => {
  console.warn(`[db] PostgreSQL no disponible: ${describeDbError(err)}`)
  console.warn('[db] Ejecuta "npm run db:up". Se necesita la base de datos para iniciar partidas.')
})

let closing = false
async function shutdown(signal) {
  if (closing) return
  closing = true
  console.log(`\n${signal}: cerrando el servidor…`)
  server.close()
  await pool.end().catch(() => {})
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
