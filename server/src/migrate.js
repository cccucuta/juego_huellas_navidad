import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'db', 'migrations')

// Clave arbitraria para pg_advisory_lock: evita que dos procesos migren a la vez.
const LOCK_KEY = 25_121_624

/**
 * Aplica, en orden alfabético, los archivos .sql de db/migrations que aún no estén
 * registrados en la tabla schema_migrations. Cada archivo corre en su propia transacción.
 * Devuelve la lista de migraciones aplicadas en esta llamada.
 */
export async function runMigrations(pool, { log = () => {} } = {}) {
  const client = await pool.connect()
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY])
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name        text PRIMARY KEY,
        applied_at  timestamptz NOT NULL DEFAULT now()
      )`)

    const { rows } = await client.query('SELECT name FROM schema_migrations')
    const applied = new Set(rows.map((row) => row.name))
    const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith('.sql')).sort()
    const pending = files.filter((file) => !applied.has(file))

    for (const file of pending) {
      const sql = await readFile(path.join(MIGRATIONS_DIR, file), 'utf8')
      try {
        await client.query('BEGIN')
        await client.query(sql)
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file])
        await client.query('COMMIT')
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {})
        throw new Error(`Falló la migración ${file}: ${err.message}`, { cause: err })
      }
      log(`[db] Migración aplicada: ${file}`)
    }
    return pending
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => {})
    client.release()
  }
}
