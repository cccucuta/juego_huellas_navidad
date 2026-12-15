import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Carpeta raíz del monorepo (donde están docker-compose.yml y el .env). */
export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

// Carga el .env de la raíz si existe. No pisa variables ya definidas en el entorno.
const envFile = path.join(ROOT_DIR, '.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

function readPositiveInt(name, fallback) {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`La variable ${name} debe ser un entero positivo (valor actual: "${raw}")`)
  }
  return value
}

/** DATABASE_URL tiene prioridad; si no existe se arma con las mismas variables de docker compose. */
function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  const user = encodeURIComponent(process.env.POSTGRES_USER || 'huellas')
  const password = encodeURIComponent(process.env.POSTGRES_PASSWORD || 'huellas')
  const host = process.env.POSTGRES_HOST || 'localhost'
  const port = readPositiveInt('POSTGRES_PORT', 5432)
  const database = encodeURIComponent(process.env.POSTGRES_DB || 'huellas_navidad')
  return `postgres://${user}:${password}@${host}:${port}/${database}`
}

/**
 * Zona horaria IANA (p. ej. America/Bogota) con la que se calcula la tabla "Hoy".
 * Solo se aceptan nombres: PostgreSQL interpreta al revés los desfases tipo "+05:00".
 */
export function resolveTimezone(value) {
  const timezone = value || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  let valid = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(timezone)
  if (valid) {
    try {
      new Intl.DateTimeFormat('es', { timeZone: timezone })
    } catch {
      valid = false
    }
  }
  if (!valid) throw new Error(`APP_TIMEZONE no es una zona horaria válida: "${timezone}" (ejemplo: America/Bogota)`)
  return timezone
}

export const config = {
  port: readPositiveInt('PORT', 3001),
  databaseUrl: resolveDatabaseUrl(),
  timezone: resolveTimezone(process.env.APP_TIMEZONE),
  adminUser: process.env.ADMIN_USER,
  adminPassword: process.env.ADMIN_PASSWORD,
  /** Cliente compilado (npm run build). Si existe, el servidor también lo publica. */
  clientDist: path.join(ROOT_DIR, 'client', 'dist'),
}
