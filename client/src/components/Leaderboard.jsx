import './Leaderboard.css'

const MEDALS = ['🥇', '🥈', '🥉']
const INPUT_ICONS = {
  camera: { icon: '📷', label: 'Jugó con la cámara' },
  touch: { icon: '👆', label: 'Jugó en pantalla táctil' },
  mouse: { icon: '🖱️', label: 'Jugó con el mouse' },
}
const PERIODS = [
  { value: 'today', label: 'Hoy' },
  { value: 'all', label: 'Histórico' },
]

const formatNumber = (n) => n.toLocaleString('es-CO')
const plural = (n, one, many) => `${formatNumber(n)} ${n === 1 ? one : many}`
const sameName = (a, b) => a.toLocaleLowerCase('es') === b.toLocaleLowerCase('es')

export function Leaderboard({ period, onPeriodChange, entries, stats, loading, error, highlight, onRetry }) {
  return (
    <section className="panel leaderboard" aria-labelledby="leaderboard-title" aria-busy={loading}>
      <div className="panel-head">
        <h2 id="leaderboard-title">🏆 Tabla de campeones</h2>
        <div className="tabs" role="group" aria-label="Periodo de la tabla">
          {PERIODS.map((p) => (
            <button
              key={p.value}
              type="button"
              aria-pressed={period === p.value}
              onClick={() => onPeriodChange(p.value)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {entries.length > 0 ? (
        <div className="lb-table-wrap" role="region" aria-label="Puntajes de campeones" tabIndex={0}>
        <table className="lb-table">
          <thead>
            <tr>
              <th scope="col" className="pos">#</th>
              <th scope="col">Jugador</th>
              <th scope="col" className="num">Puntos</th>
              <th scope="col" className="num">Combo</th>
              <th scope="col" className="num">Nivel</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => {
              const input = INPUT_ICONS[entry.inputMode] ?? INPUT_ICONS.mouse
              return (
                <tr key={entry.gameId} className={highlight && sameName(entry.playerName, highlight) ? 'me' : undefined}>
                  <td className="pos">{MEDALS[entry.rank - 1] ?? entry.rank}</td>
                  <td className="name">
                    {entry.playerName}{' '}
                    <span className="input-icon" title={input.label} aria-label={input.label}>
                      {input.icon}
                    </span>
                  </td>
                  <td className="num pts">{formatNumber(entry.score)}</td>
                  <td className="num">{entry.maxCombo}</td>
                  <td className="num">{entry.level}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      ) : (
        <div className="lb-empty">
          {error ? (
            <>
              <p>⚠️ {error}</p>
              <button type="button" className="secondary" onClick={onRetry}>
                Reintentar
              </button>
            </>
          ) : loading ? (
            <p>Cargando la tabla…</p>
          ) : (
            <p>
              Todavía no hay puntajes {period === 'today' ? 'hoy' : 'guardados'}.
              <br />
              ¡Termina una partida para estrenar la tabla!
            </p>
          )}
        </div>
      )}

      {entries.length > 0 && error && <p className="lb-warning">⚠️ No se pudo actualizar: {error}</p>}

      {stats && (
        <p className="lb-foot">
          Hoy: {plural(stats.gamesToday, 'partida', 'partidas')} · {plural(stats.playersToday, 'jugador', 'jugadores')}
          {stats.record && (
            <>
              <br />
              Récord histórico: <b>{formatNumber(stats.record.score)}</b> de {stats.record.playerName}
            </>
          )}
        </p>
      )}
    </section>
  )
}
