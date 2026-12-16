import { withTransaction } from './db.js'
import { createHash } from 'node:crypto'
import { HttpError } from './http-error.js'

const hashToken = (token) => createHash('sha256').update(token).digest('hex')

// Inicio del día actual en la zona horaria del parámetro indicado (p. ej. '$2'), como timestamptz.
// (La novena se juega de noche: en Colombia las 8 p. m. ya son "mañana" en UTC.)
const todayStart = (tzParam) =>
  `date_trunc('day', now() AT TIME ZONE ${tzParam}::text) AT TIME ZONE ${tzParam}::text`

const LEADERBOARD_SQL = `
  WITH bounds AS (
    SELECT CASE WHEN $1::text = 'today' THEN ${todayStart('$2')}
                ELSE '-infinity'::timestamptz
           END AS since
  ),
  best AS (
    -- Mejor partida de cada jugador en el periodo (si empata, la más antigua).
    SELECT DISTINCT ON (g.player_id)
           g.id, g.player_id, g.score, g.max_combo, g.hits, g.level, g.input_mode, g.played_at
      FROM games g
      CROSS JOIN bounds b
     WHERE g.played_at >= b.since
     ORDER BY g.player_id, g.score DESC, g.played_at ASC
  )
  SELECT RANK() OVER (ORDER BY best.score DESC)::int AS rank,
         best.id AS game_id, p.name AS player_name, best.score, best.max_combo,
         best.hits, best.level, best.input_mode, best.played_at
    FROM best
    JOIN players p ON p.id = best.player_id
   ORDER BY best.score DESC, best.played_at ASC
   LIMIT $3`

const STATS_SQL = `
  WITH bounds AS (SELECT ${todayStart('$1')} AS today_start)
  SELECT (SELECT COUNT(*) FROM games)::int AS games_total,
         (SELECT COUNT(*) FROM games, bounds WHERE played_at >= bounds.today_start)::int AS games_today,
         (SELECT COUNT(*) FROM players)::int AS players_total,
         (SELECT COUNT(DISTINCT player_id) FROM games, bounds
           WHERE played_at >= bounds.today_start)::int AS players_today`

const RECORD_SQL = `
  SELECT g.score, p.name AS player_name, g.played_at
    FROM games g
    JOIN players p ON p.id = g.player_id
   ORDER BY g.score DESC, g.played_at ASC
   LIMIT 1`

// Puesto del jugador = 1 + jugadores con un mejor puntaje estrictamente mayor (igual que RANK()).
const PLAYER_RANKS_SQL = `
  WITH bounds AS (SELECT ${todayStart('$2')} AS today_start),
  best_all AS (
    SELECT player_id, MAX(score) AS score FROM games GROUP BY player_id
  ),
  best_today AS (
    SELECT player_id, MAX(score) AS score
      FROM games, bounds
     WHERE played_at >= bounds.today_start
     GROUP BY player_id
  )
  SELECT (SELECT 1 + COUNT(*) FROM best_all
           WHERE score > (SELECT score FROM best_all WHERE player_id = $1))::int AS rank_all_time,
         (SELECT 1 + COUNT(*) FROM best_today
           WHERE score > (SELECT score FROM best_today WHERE player_id = $1))::int AS rank_today`

const toEntry = (row) => ({
  rank: row.rank,
  gameId: row.game_id,
  playerName: row.player_name,
  score: row.score,
  maxCombo: row.max_combo,
  hits: row.hits,
  level: row.level,
  inputMode: row.input_mode,
  playedAt: row.played_at,
})

const toGame = (row) => ({
  id: row.id,
  score: row.score,
  maxCombo: row.max_combo,
  hits: row.hits,
  level: row.level,
  durationMs: row.duration_ms,
  inputMode: row.input_mode,
  playedAt: row.played_at,
})

export async function listMessages(db) {
  const { rows } = await db.query(
    'SELECT id, emoji, title, body FROM christmas_messages WHERE active ORDER BY sort_order, id',
  )
  return rows
}

export async function getLeaderboard(db, { period, limit, timezone }) {
  const { rows } = await db.query(LEADERBOARD_SQL, [period, timezone, limit])
  return rows.map(toEntry)
}

export async function getStats(db, timezone) {
  const [{ rows: [counts] }, { rows: [record] }] = await Promise.all([
    db.query(STATS_SQL, [timezone]),
    db.query(RECORD_SQL),
  ])
  return {
    gamesToday: counts.games_today,
    gamesTotal: counts.games_total,
    playersToday: counts.players_today,
    playersTotal: counts.players_total,
    record: record ? { score: record.score, playerName: record.player_name, playedAt: record.played_at } : null,
  }
}

export async function startAttempt(pool, { playerName, token }) {
  return withTransaction(pool, async (client) => {
    const tokenHash = hashToken(token)
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [tokenHash])
    const { rows: [existing] } = await client.query(
      `SELECT p.name, a.revoked FROM game_attempts a JOIN players p ON p.id = a.player_id
       WHERE a.token_hash = $1`, [tokenHash],
    )
    if (existing) {
      if (existing.revoked || existing.name.toLowerCase() !== playerName.toLowerCase()) {
        throw new HttpError(409, 'Esta oportunidad ya no está disponible.')
      }
      return { playerName: existing.name }
    }

    const { rows: [created] } = await client.query(
      `INSERT INTO players (name) VALUES ($1) ON CONFLICT ((lower(name))) DO NOTHING RETURNING id, name`,
      [playerName],
    )
    let player = created
    if (!player) {
      const { rows: [allowed] } = await client.query(
        `UPDATE players SET replay_allowed = false WHERE lower(name) = lower($1) AND replay_allowed
         RETURNING id, name`, [playerName],
      )
      if (!allowed) throw new HttpError(409, 'Este nombre ya participó. Solicita otra oportunidad al administrador.')
      player = allowed
    }
    await client.query('INSERT INTO game_attempts (player_id, token_hash) VALUES ($1, $2)', [player.id, tokenHash])
    return { playerName: player.name }
  })
}

export async function allowReplay(pool, playerId) {
  return withTransaction(pool, async (client) => {
    const { rowCount } = await client.query('UPDATE players SET replay_allowed = true WHERE id = $1', [playerId])
    if (!rowCount) throw new HttpError(404, 'No se encontró el jugador.')
    await client.query('UPDATE game_attempts SET revoked = true WHERE player_id = $1 AND game_id IS NULL', [playerId])
  })
}

export async function deletePlayer(pool, playerId) {
  return withTransaction(pool, async (client) => {
    const { rowCount } = await client.query('DELETE FROM players WHERE id = $1', [playerId])
    if (!rowCount) throw new HttpError(404, 'No se encontró el jugador.')
  })
}

export async function listPlayers(db) {
  const { rows } = await db.query(
    `SELECT id, name, replay_allowed AS "replayAllowed" FROM players ORDER BY lower(name), id`,
  )
  return rows
}

export async function saveGame(pool, game, token, timezone) {
  return withTransaction(pool, async (client) => {
    const { rows: [player] } = await client.query(
      `SELECT p.id, p.name, a.id AS attempt_id, a.game_id, a.result, a.revoked
       FROM game_attempts a JOIN players p ON p.id = a.player_id
       WHERE a.token_hash = $1 FOR UPDATE OF a`,
      [hashToken(token)],
    )
    if (!player || player.revoked || player.name.toLowerCase() !== game.playerName.toLowerCase()) {
      throw new HttpError(403, 'La oportunidad de juego no es válida o fue cancelada.')
    }
    if (player.game_id) return player.result

    const { rows: [previous] } = await client.query(
      `SELECT (SELECT MAX(score) FROM games WHERE player_id = $1) AS personal_best,
              (SELECT MAX(score) FROM games) AS record`,
      [player.id],
    )

    const { rows: [saved] } = await client.query(
      `INSERT INTO games (player_id, score, max_combo, hits, level, duration_ms, input_mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, score, max_combo, hits, level, duration_ms, input_mode, played_at`,
      [player.id, game.score, game.maxCombo, game.hits, game.level, game.durationMs, game.inputMode],
    )
    const { rows: [ranks] } = await client.query(PLAYER_RANKS_SQL, [player.id, timezone])

    const result = {
      game: toGame(saved),
      player: { id: player.id, name: player.name },
      isPersonalBest: previous.personal_best === null || saved.score > previous.personal_best,
      isRecord: saved.score > 0 && (previous.record === null || saved.score > previous.record),
      rank: { today: ranks.rank_today, allTime: ranks.rank_all_time },
    }
    await client.query('UPDATE game_attempts SET game_id = $1, result = $2 WHERE id = $3', [
      saved.id, JSON.stringify(result), player.attempt_id,
    ])
    return result
  })
}
