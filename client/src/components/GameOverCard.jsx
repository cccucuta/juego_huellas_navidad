import { useState } from 'react'
import { api } from '../lib/api.js'
import { storage } from '../lib/storage.js'

const NAME_MAX_LENGTH = 24

/** Pantalla final: resultado de la partida y formulario para guardarla en la tabla de campeones. */
export function GameOverCard({ result, onPlayAgain, onSaved }) {
  const [name, setName] = useState(storage.getPlayerName)
  const [save, setSave] = useState({ status: 'idle' }) // idle | saving | saved | error
  const { rank, message } = result
  const saving = save.status === 'saving'
  const saved = save.status === 'saved'

  async function handleSubmit(event) {
    event.preventDefault()
    const playerName = name.trim().replace(/\s+/g, ' ')
    if (!playerName) {
      setSave({ status: 'error', message: 'Escribe tu nombre para guardar el puntaje.' })
      return
    }
    storage.setPlayerName(playerName)
    setSave({ status: 'saving' })
    try {
      const data = await api.saveGame({
        playerName,
        score: result.score,
        maxCombo: result.maxCombo,
        hits: result.hits,
        level: result.level,
        durationMs: result.durationMs,
        inputMode: result.inputMode,
      })
      setSave({ status: 'saved', data })
      onSaved(data)
    } catch (error) {
      setSave({ status: 'error', message: error.message })
    }
  }

  return (
    <div className="card">
      <div className="card-emoji">{rank.emoji}</div>
      <h2>¡Se acabó el tiempo!</h2>
      <div className="big-score">{result.score}</div>
      {result.isRecord ? (
        <div className="newrec">🏆 ¡Nuevo récord!</div>
      ) : (
        <p className="small">Récord: {result.best}</p>
      )}
      <p>
        <b>{rank.text}</b>
      </p>
      <p className="small">
        Mejor combo: {result.maxCombo} · Huellas atrapadas: {result.hits} · Nivel {result.level}
      </p>
      <p className="card-message">
        {message.emoji} <b>{message.title}</b>
        <br />
        {message.body}
      </p>

      {result.score > 0 ? (
        <form className="save-form" onSubmit={handleSubmit}>
          <label className="sr-only" htmlFor="player-name">
            Tu nombre
          </label>
          <input
            id="player-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={NAME_MAX_LENGTH}
            placeholder="Tu nombre"
            autoComplete="nickname"
            disabled={saving || saved}
          />
          <button type="submit" disabled={saving || saved}>
            {saved ? '✅ Guardado' : saving ? 'Guardando…' : '💾 Guardar puntaje'}
          </button>
        </form>
      ) : (
        <p className="small">Atrapa al menos una huella para entrar a la tabla de campeones.</p>
      )}
      <SaveStatus save={save} />

      <button type="button" onClick={onPlayAgain}>
        🎄 Jugar otra vez
      </button>
      <p className="small">Con la cámara: pellizca sobre un botón o cierra el puño para jugar otra vez.</p>
    </div>
  )
}

function SaveStatus({ save }) {
  if (save.status === 'error') {
    return (
      <p className="save-msg error" role="alert">
        ⚠️ {save.message}
      </p>
    )
  }
  if (save.status !== 'saved') return null
  const { player, rank, isRecord, isPersonalBest } = save.data
  return (
    <p className="save-msg ok" role="status">
      {isRecord ? '🏆 ¡Nuevo récord de la tabla! ' : isPersonalBest ? '⭐ ¡Tu mejor puntaje! ' : ''}
      {player.name}: puesto <b>#{rank.today}</b> de hoy · <b>#{rank.allTime}</b> histórico
    </p>
  )
}
