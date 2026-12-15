import { HttpError } from './http-error.js'

export const NAME_MAX_LENGTH = 24
export const MAX_LEVEL = 12
export const INPUT_MODES = ['mouse', 'touch', 'camera']
export const PERIODS = ['today', 'all']

export function parseAttempt(body) {
  const playerName = normalizePlayerName(body?.playerName)
  if ([...playerName].length < 1 || [...playerName].length > NAME_MAX_LENGTH) {
    throw new HttpError(400, `El nombre debe tener entre 1 y ${NAME_MAX_LENGTH} caracteres`)
  }
  return { playerName, token: parseAttemptToken(body?.token) }
}

export function parseAttemptToken(token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token)) {
    throw new HttpError(400, 'La credencial de la partida no es válida')
  }
  return token.toLowerCase()
}

/** Quita caracteres de control, colapsa espacios y recorta. */
export function normalizePlayerName(value) {
  if (typeof value !== 'string') return ''
  return value.normalize('NFC').replace(/\p{Cc}/gu, '').replace(/\s+/gu, ' ').trim()
}

function readInt(errors, body, field, min, max, fallback) {
  const value = body[field] ?? fallback
  if (!Number.isInteger(value) || value < min || value > max) {
    errors.push(`${field} debe ser un entero entre ${min} y ${max}`)
    return null
  }
  return value
}

/** Valida el cuerpo de POST /api/games. Lanza HttpError 400 con el detalle si algo no cuadra. */
export function parseGamePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Envía los datos de la partida como un objeto JSON')
  }
  const errors = []

  const playerName = normalizePlayerName(body.playerName)
  const nameLength = [...playerName].length
  if (nameLength < 1 || nameLength > NAME_MAX_LENGTH) {
    errors.push(`playerName debe tener entre 1 y ${NAME_MAX_LENGTH} caracteres`)
  }

  const game = {
    playerName,
    score: readInt(errors, body, 'score', 0, 1_000_000),
    maxCombo: readInt(errors, body, 'maxCombo', 0, 10_000, 0),
    hits: readInt(errors, body, 'hits', 0, 10_000, 0),
    level: readInt(errors, body, 'level', 1, MAX_LEVEL, 1),
    durationMs: readInt(errors, body, 'durationMs', 0, 3_600_000, 0),
    inputMode: body.inputMode ?? 'mouse',
  }
  if (!INPUT_MODES.includes(game.inputMode)) {
    errors.push(`inputMode debe ser uno de: ${INPUT_MODES.join(', ')}`)
  }

  if (errors.length) throw new HttpError(400, 'Los datos de la partida no son válidos', errors)
  return game
}

export function parsePeriod(value) {
  if (value === undefined || value === '') return 'today'
  if (PERIODS.includes(value)) return value
  throw new HttpError(400, `period debe ser uno de: ${PERIODS.join(', ')}`)
}

export function parseLimit(value, { fallback = 10, max = 50 } = {}) {
  if (value === undefined || value === '') return fallback
  const limit = Number(value)
  if (!Number.isInteger(limit) || limit < 1 || limit > max) {
    throw new HttpError(400, `limit debe ser un entero entre 1 y ${max}`)
  }
  return limit
}
