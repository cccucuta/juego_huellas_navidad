import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { getLeaderboard, getStats, listMessages, saveGame } from './repository.js'
import { parseGamePayload, parseLimit, parsePeriod } from './validation.js'

/**
 * Rutas de /api.
 *
 *   GET  /api/health       Estado del servidor y de PostgreSQL
 *   GET  /api/messages     Mensajes navideños activos
 *   GET  /api/leaderboard  Tabla de campeones (?period=today|all&limit=10) + estadísticas
 *   POST /api/games        Guarda una partida y devuelve el puesto del jugador
 */
export function createApiRouter({ pool, ensureDatabase, timezone, saveLimitPerMinute }) {
  const router = Router()

  // Garantiza que PostgreSQL responde y que las migraciones están aplicadas.
  // Si falla, el manejador de errores responde 503 (o 500 si es otro problema).
  const requireDatabase = async (req, res, next) => {
    await ensureDatabase()
    next()
  }

  const saveLimiter = rateLimit({
    windowMs: 60_000,
    limit: saveLimitPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Se guardaron demasiadas partidas en poco tiempo. Espera un minuto.' },
  })

  router.get('/health', async (req, res) => {
    try {
      await ensureDatabase()
      await pool.query('SELECT 1')
      res.json({ ok: true, database: 'up', timezone })
    } catch {
      res.status(503).json({ ok: false, database: 'down', timezone })
    }
  })

  router.get('/messages', requireDatabase, async (req, res) => {
    res.json({ messages: await listMessages(pool) })
  })

  router.get('/leaderboard', requireDatabase, async (req, res) => {
    const period = parsePeriod(req.query.period)
    const limit = parseLimit(req.query.limit)
    const [entries, stats] = await Promise.all([
      getLeaderboard(pool, { period, limit, timezone }),
      getStats(pool, timezone),
    ])
    res.json({ period, timezone, entries, stats })
  })

  router.post('/games', saveLimiter, requireDatabase, async (req, res) => {
    const game = parseGamePayload(req.body)
    res.status(201).json(await saveGame(pool, game, timezone))
  })

  router.use((req, res) => {
    res.status(404).json({ error: `No existe la ruta ${req.method} ${req.originalUrl}` })
  })

  return router
}
