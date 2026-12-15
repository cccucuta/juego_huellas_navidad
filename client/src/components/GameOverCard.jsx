import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api.js'

export function GameOverCard({ result, attempt, onSaved }) {
  const [save, setSave] = useState({ status: 'saving' })
  const started = useRef(false)
  const { rank, message } = result

  async function saveResult() {
    setSave({ status: 'saving' })
    try {
      const data = await api.saveGame({
        token: attempt.token,
        playerName: attempt.playerName,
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

  useEffect(() => {
    if (started.current) return
    started.current = true
    saveResult()
    // El resultado y la credencial pertenecen a esta pantalla durante toda su vida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="card">
      <div className="card-emoji">{rank.emoji}</div>
      <h2>¡Se acabó el tiempo!</h2>
      <div className="big-score">{result.score}</div>
      {result.isRecord ? <div className="newrec">🏆 ¡Nuevo récord!</div> : <p className="small">Récord: {result.best}</p>}
      <p><b>{rank.text}</b></p>
      <p className="small">Mejor combo: {result.maxCombo} · Huellas atrapadas: {result.hits} · Nivel {result.level}</p>
      <p className="card-message">{message.emoji} <b>{message.title}</b><br />{message.body}</p>
      {save.status === 'saving' && <p role="status">Guardando puntaje…</p>}
      {save.status === 'saved' && (
        <p className="save-msg ok" role="status">
          {save.data.player.name}: puesto <b>#{save.data.rank.today}</b> de hoy · <b>#{save.data.rank.allTime}</b> histórico
        </p>
      )}
      {save.status === 'error' && (
        <>
          <p className="save-msg error" role="alert">⚠️ {save.message}</p>
          <button type="button" onClick={saveResult}>Reintentar guardar</button>
        </>
      )}
    </div>
  )
}
