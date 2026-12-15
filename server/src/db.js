import pg from 'pg'

export function createPool(connectionString) {
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
  })
  // Sin este manejador, un corte de la base de datos tumbaría el proceso.
  pool.on('error', (err) => console.error('[db] Error en una conexión inactiva:', err.message))
  return pool
}

/** Ejecuta `fn(client)` dentro de una transacción (COMMIT si todo sale bien, ROLLBACK si falla). */
export async function withTransaction(pool, fn) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}

// Errores de red o de PostgreSQL que significan "la base de datos no está disponible".
const UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN', 'EHOSTUNREACH',
  '57P01', '57P02', '57P03', // el servidor se está apagando o arrancando
  '3D000', // la base de datos no existe
  '28000', '28P01', // usuario o contraseña inválidos
])

export function isDatabaseUnavailable(err) {
  if (!err) return false
  if (UNAVAILABLE_CODES.has(err.code)) return true
  if (err instanceof AggregateError && err.errors.some(isDatabaseUnavailable)) return true
  return /timeout exceeded when trying to connect|Connection terminated/i.test(err.message ?? '')
}

export function describeDbError(err) {
  return err?.message || err?.code || String(err)
}
