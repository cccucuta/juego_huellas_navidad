// Aplica las migraciones pendientes:  npm run db:migrate
// (El servidor también las aplica solo al arrancar; este script sirve para hacerlo a mano.)
import { config } from '../src/config.js'
import { createPool, describeDbError } from '../src/db.js'
import { runMigrations } from '../src/migrate.js'

const pool = createPool(config.databaseUrl)
try {
  const applied = await runMigrations(pool, { log: console.log })
  console.log(applied.length ? `✔ ${applied.length} migración(es) aplicada(s).` : '✔ La base de datos ya estaba al día.')
} catch (err) {
  console.error(`✖ No se pudieron aplicar las migraciones: ${describeDbError(err)}`)
  console.error('  ¿Está corriendo PostgreSQL? Prueba con "npm run db:up".')
  process.exitCode = 1
} finally {
  await pool.end()
}
