// Pruebas de integración contra PostgreSQL real.
// Usan una base de datos aparte (huellas_navidad_test) que se crea y se vacía sola.
// Si PostgreSQL no está corriendo (npm run db:up), estas pruebas se omiten.
import assert from 'node:assert/strict'
import { after, before, describe, test } from 'node:test'
import pg from 'pg'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { config } from '../src/config.js'
import { createPool } from '../src/db.js'
import { MIGRATIONS_DIR, runMigrations } from '../src/migrate.js'

const TEST_DB = process.env.TEST_DATABASE_NAME || 'huellas_navidad_test'
const TIMEZONE = 'America/Bogota'

let pool
let app
let skipReason = null

async function prepareTestDatabase() {
  const admin = new pg.Client({ connectionString: config.databaseUrl, connectionTimeoutMillis: 3_000 })
  await admin.connect()
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [TEST_DB])
    if (!rowCount) await admin.query(`CREATE DATABASE ${admin.escapeIdentifier(TEST_DB)}`)
  } finally {
    await admin.end()
  }
  const url = new URL(config.databaseUrl)
  url.pathname = `/${TEST_DB}`
  return url.toString()
}

before(async () => {
  try {
    pool = createPool(await prepareTestDatabase())
    await pool.query('DROP TABLE IF EXISTS game_attempts, games, players, christmas_messages, schema_migrations CASCADE')
    await runMigrations(pool)
    app = createApp({
      pool, ensureDatabase: async () => {}, timezone: TIMEZONE, participantRequestLimitPerMinute: 1_000,
      adminUser: 'admin', adminPassword: 'test-password',
    })
  } catch (err) {
    skipReason = `PostgreSQL no disponible (${err.code || err.message}). Ejecuta "npm run db:up".`
    await pool?.end().catch(() => {})
    pool = null
  }
})

after(async () => {
  await pool?.end()
})

const auth = (req) => req.auth('admin', 'test-password')
const reserve = (playerName, token = randomUUID()) =>
  request(app).post('/api/attempts').send({ playerName, token }).then((response) => ({ response, token }))
const save = async (body) => {
  const { response, token } = await reserve(body.playerName)
  assert.equal(response.status, 201)
  return request(app).post('/api/games').send({ ...body, token })
}
const game = (playerName, score, extra = {}) => ({ playerName, score, maxCombo: 3, hits: 10, level: 2, durationMs: 60_000, ...extra })

describe('API con PostgreSQL', () => {
  test('las migraciones son idempotentes', async (t) => {
    if (skipReason) return t.skip(skipReason)
    assert.deepEqual(await runMigrations(pool), [])
  })

  test('la migración de resultado actualiza tablas anteriores y conserva sus filas', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('CREATE TEMP TABLE game_attempts (id integer PRIMARY KEY) ON COMMIT DROP')
      await client.query('INSERT INTO game_attempts (id) VALUES (1)')
      const sql = await readFile(path.join(MIGRATIONS_DIR, '004_resultado_intento.sql'), 'utf8')
      await client.query(sql)
      await client.query(sql)
      const { rows } = await client.query('SELECT id, result FROM game_attempts')
      assert.deepEqual(rows, [{ id: 1, result: null }])
    } finally {
      await client.query('ROLLBACK')
      client.release()
    }
  })

  test('GET /api/health informa que la base de datos está arriba', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await request(app).get('/api/health').expect(200)
    assert.equal(res.body.database, 'up')
    assert.equal(res.body.timezone, TIMEZONE)
  })

  test('GET /api/messages devuelve los 8 mensajes en orden', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await request(app).get('/api/messages').expect(200)
    assert.equal(res.body.messages.length, 8)
    assert.deepEqual(Object.keys(res.body.messages[0]).sort(), ['body', 'emoji', 'id', 'title'])
    assert.equal(res.body.messages[0].title, 'La magia de compartir')
  })

  test('POST /api/games guarda la primera partida como récord', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await save(game('  Ana  ', 300, { inputMode: 'camera', level: 20 }))
    assert.equal(res.status, 201)
    assert.equal(res.body.player.name, 'Ana')
    assert.equal(res.body.game.score, 300)
    assert.equal(res.body.game.level, 20)
    assert.equal(res.body.game.inputMode, 'camera')
    assert.equal(res.body.isRecord, true)
    assert.equal(res.body.isPersonalBest, true)
    assert.deepEqual(res.body.rank, { today: 1, allTime: 1 })
  })

  test('el nombre no distingue mayúsculas y requiere autorización para otra partida', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const first = await save(game('pedro', 100))
    const duplicate = await reserve('PEDRO')
    assert.equal(duplicate.response.status, 409)
    await auth(request(app).post(`/api/admin/players/${first.body.player.id}/replay`)).expect(204)
    const second = await save(game('PEDRO', 50))
    assert.equal(second.body.player.id, first.body.player.id)
    assert.equal(second.body.player.name, 'pedro')
    assert.equal(second.body.isPersonalBest, false)
    assert.equal(second.body.isRecord, false)
    assert.deepEqual(second.body.rank, { today: 2, allTime: 2 })
  })

  test('superar el récord lo indica y reordena la tabla', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await save(game('Lucía', 450))
    assert.equal(res.status, 201)
    assert.equal(res.body.isRecord, true)
    assert.deepEqual(res.body.rank, { today: 1, allTime: 1 })
  })

  test('la tabla muestra la mejor partida de cada jugador', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await request(app).get('/api/leaderboard?period=all').expect(200)
    assert.equal(res.body.period, 'all')
    assert.deepEqual(
      res.body.entries.map((e) => [e.rank, e.playerName, e.score]),
      [[1, 'Lucía', 450], [2, 'Ana', 300], [3, 'pedro', 100]],
    )
    assert.equal(res.body.stats.gamesTotal, 4)
    assert.equal(res.body.stats.playersTotal, 3)
    assert.deepEqual(
      { score: res.body.stats.record.score, playerName: res.body.stats.record.playerName },
      { score: 450, playerName: 'Lucía' },
    )
  })

  test('los empates comparten puesto', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await save(game('Mateo', 300))
    assert.equal(res.status, 201)
    assert.equal(res.body.rank.allTime, 2)
    const board = await request(app).get('/api/leaderboard?period=all').expect(200)
    assert.deepEqual(board.body.entries.map((e) => e.rank), [1, 2, 2, 4])
    // Ante el empate, va primero quien lo logró antes.
    assert.deepEqual(board.body.entries.slice(1, 3).map((e) => e.playerName), ['Ana', 'Mateo'])
  })

  test('"Hoy" solo cuenta partidas del día en la zona horaria configurada', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const { rows: [player] } = await pool.query(`INSERT INTO players (name) VALUES ('Abuela') RETURNING id`)
    await pool.query(
      `INSERT INTO games (player_id, score, played_at) VALUES ($1, 9000, now() - interval '3 days')`,
      [player.id],
    )
    const today = await request(app).get('/api/leaderboard?period=today').expect(200)
    assert.ok(!today.body.entries.some((e) => e.playerName === 'Abuela'))
    assert.equal(today.body.stats.gamesToday, 5)
    assert.equal(today.body.stats.playersToday, 4)

    const all = await request(app).get('/api/leaderboard?period=all&limit=1').expect(200)
    assert.deepEqual(all.body.entries.map((e) => [e.playerName, e.score]), [['Abuela', 9000]])
  })

  test('valida los datos de la partida', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await request(app).post('/api/games').send({ playerName: '', score: -1, level: 99 }).expect(400)
    assert.equal(res.body.details.length, 3)
  })

  test('valida los parámetros de la tabla', async (t) => {
    if (skipReason) return t.skip(skipReason)
    await request(app).get('/api/leaderboard?period=siempre').expect(400)
    await request(app).get('/api/leaderboard?limit=500').expect(400)
  })

  test('responde 400 ante JSON mal formado', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const res = await request(app)
      .post('/api/games')
      .set('Content-Type', 'application/json')
      .send('{"playerName": ')
      .expect(400)
    assert.match(res.body.error, /JSON/)
  })

  test('responde 404 en rutas de la API que no existen', async (t) => {
    if (skipReason) return t.skip(skipReason)
    await request(app).get('/api/no-existe').expect(404)
  })

  test('la reserva es atómica y los reintentos de guardado son idempotentes', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const [first, second] = await Promise.all([reserve('Nuevo'), reserve('NUEVO')])
    assert.deepEqual([first.response.status, second.response.status].sort(), [201, 409])
    const winner = first.response.status === 201 ? first : second
    const name = winner.response.body.playerName
    const body = { ...game(name, 70), token: winner.token }
    const saved = await request(app).post('/api/games').send(body).expect(201)
    const retry = await request(app).post('/api/games').send(body).expect(201)
    assert.deepEqual(retry.body, saved.body)
    await request(app).post('/api/games').send({ ...body, token: randomUUID() }).expect(403)
  })

  test('el administrador revoca partidas pendientes al autorizar otra oportunidad', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const pending = await reserve('Pendiente')
    assert.equal(pending.response.status, 201)
    assert.equal((await reserve('pendiente', pending.token)).response.status, 201)
    await request(app).get('/api/admin/players').expect(401)
    const list = await auth(request(app).get('/api/admin/players')).expect(200)
    const player = list.body.players.find((item) => item.name === 'Pendiente')
    await auth(request(app).post(`/api/admin/players/${player.id}/replay`)).expect(204)
    await request(app).post('/api/games').send({ ...game('Pendiente', 0), token: pending.token }).expect(403)
    assert.equal((await reserve('pendiente')).response.status, 201)
    assert.equal((await reserve('PENDIENTE')).response.status, 409)
  })

  test('el administrador elimina al jugador y en cascada su historial y oportunidades', async (t) => {
    if (skipReason) return t.skip(skipReason)
    const saved = await save(game('Eliminarme', 120))
    const playerId = saved.body.player.id
    await auth(request(app).post(`/api/admin/players/${playerId}/replay`)).expect(204)
    const pending = await reserve('Eliminarme')
    assert.equal(pending.response.status, 201)

    await request(app).delete(`/api/admin/players/${playerId}`).expect(401)
    await auth(request(app).delete(`/api/admin/players/${playerId}`)).expect(204)

    const { rows: [counts] } = await pool.query(
      `SELECT (SELECT COUNT(*) FROM players WHERE id = $1)::int AS players,
              (SELECT COUNT(*) FROM games WHERE player_id = $1)::int AS games,
              (SELECT COUNT(*) FROM game_attempts WHERE player_id = $1)::int AS attempts`,
      [playerId],
    )
    assert.deepEqual(counts, { players: 0, games: 0, attempts: 0 })
    await request(app).post('/api/games').send({ ...game('Eliminarme', 0), token: pending.token }).expect(403)
    assert.equal((await reserve('Eliminarme')).response.status, 201)
  })

  test('valida el identificador de jugador al eliminar', async (t) => {
    if (skipReason) return t.skip(skipReason)
    await auth(request(app).delete('/api/admin/players/invalid')).expect(400)
    await auth(request(app).delete('/api/admin/players/2147483647')).expect(404)
  })
})

describe('API sin base de datos', () => {
  test('el panel requiere credenciales configuradas y válidas', async () => {
    const disabled = createApp({ pool: null, ensureDatabase: async () => {}, timezone: TIMEZONE })
    await request(disabled).get('/api/admin/players').expect(503)
    const protectedApp = createApp({
      pool: null, ensureDatabase: async () => {}, timezone: TIMEZONE,
      adminUser: 'admin', adminPassword: 'test-password',
    })
    await request(protectedApp).get('/api/admin/players').auth('admin', 'incorrecta').expect(401)
  })

  test('responde 503 con un mensaje claro', async () => {
    const down = async () => {
      throw Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), { code: 'ECONNREFUSED' })
    }
    const offline = createApp({ pool: null, ensureDatabase: down, timezone: TIMEZONE })
    const res = await request(offline).get('/api/leaderboard').expect(503)
    assert.match(res.body.error, /npm run db:up/)
    const health = await request(offline).get('/api/health').expect(503)
    assert.equal(health.body.database, 'down')
  })

  test('limita reservas y partidas por minuto', async () => {
    const offline = createApp({
      pool: null, ensureDatabase: async () => {}, timezone: TIMEZONE, participantRequestLimitPerMinute: 2,
    })
    await request(offline).post('/api/games').send({}).expect(400)
    await request(offline).post('/api/games').send({}).expect(400)
    const res = await request(offline).post('/api/games').send({}).expect(429)
    assert.match(res.body.error, /Espera un minuto/)
  })

  test('permite reservar y guardar partidas para 170 jugadores en un minuto', async () => {
    const offline = createApp({ pool: null, ensureDatabase: async () => {}, timezone: TIMEZONE })
    for (let player = 0; player < 170; player += 1) {
      await request(offline).post('/api/attempts').send({}).expect(400)
      await request(offline).post('/api/games').send({}).expect(400)
    }
    for (let extraRequest = 0; extraRequest < 60; extraRequest += 1) {
      const path = extraRequest % 2 === 0 ? '/api/attempts' : '/api/games'
      await request(offline).post(path).send({}).expect(400)
    }
    await request(offline).post('/api/attempts').send({}).expect(429)
  })
})
