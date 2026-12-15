import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { createHash, timingSafeEqual } from 'node:crypto'
import { allowReplay, getLeaderboard, getStats, listMessages, listPlayers, saveGame, startAttempt } from './repository.js'
import { parseAttempt, parseAttemptToken, parseGamePayload, parseLimit, parsePeriod } from './validation.js'

/**
 * Rutas de /api.
 *
 *   GET  /api/health       Estado del servidor y de PostgreSQL
 *   GET  /api/messages     Mensajes navideños activos
 *   GET  /api/leaderboard  Tabla de campeones (?period=today|all&limit=10) + estadísticas
 *   POST /api/games        Guarda una partida y devuelve el puesto del jugador
 */
export function createApiRouter({ pool, ensureDatabase, timezone, saveLimitPerMinute, adminUser, adminPassword }) {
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
  const adminLimiter = rateLimit({
    windowMs: 15 * 60_000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { error: 'Demasiados intentos. Espera 15 minutos.' },
  })

  function requireAdmin(req, res, next) {
    if (!adminUser || !adminPassword) {
      return res.status(503).json({ error: 'El acceso administrativo no está configurado.' })
    }
    const header = req.get('authorization') || ''
    const encoded = header.startsWith('Basic ') ? header.slice(6) : ''
    const decoded = Buffer.from(encoded, 'base64').toString('utf8')
    const separator = decoded.indexOf(':')
    const user = separator < 0 ? '' : decoded.slice(0, separator)
    const password = separator < 0 ? '' : decoded.slice(separator + 1)
    const digest = (value) => createHash('sha256').update(value).digest()
    const validUser = timingSafeEqual(digest(user), digest(adminUser))
    const validPassword = timingSafeEqual(digest(password), digest(adminPassword))
    if (!validUser || !validPassword) return res.status(401).json({ error: 'Credenciales incorrectas.' })
    next()
  }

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

  router.post('/attempts', saveLimiter, requireDatabase, async (req, res) => {
    res.status(201).json(await startAttempt(pool, parseAttempt(req.body)))
  })

  router.post('/games', saveLimiter, requireDatabase, async (req, res) => {
    const game = parseGamePayload(req.body)
    const token = parseAttemptToken(req.body.token)
    res.status(201).json(await saveGame(pool, game, token, timezone))
  })

  router.use('/admin', adminLimiter, requireAdmin, requireDatabase)
  router.get('/admin/players', async (req, res) => {
    res.set('Cache-Control', 'no-store').json({ players: await listPlayers(pool) })
  })
  router.post('/admin/players/:id/replay', async (req, res) => {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
      return res.status(400).json({ error: 'El jugador no es válido.' })
    }
    await allowReplay(pool, id)
    res.status(204).end()
  })

  router.use((req, res) => {
    res.status(404).json({ error: `No existe la ruta ${req.method} ${req.originalUrl}` })
  })

  return router
}
