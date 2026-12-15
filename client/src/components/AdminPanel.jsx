import { useState } from 'react'
import { api } from '../lib/api.js'

export function AdminPanel() {
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [authorization, setAuthorization] = useState('')
  const [players, setPlayers] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function login(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const bytes = new TextEncoder().encode(`${user}:${password}`)
      const credential = `Basic ${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))}`
      const data = await api.getAdminPlayers(credential)
      setAuthorization(credential)
      setPlayers(data.players)
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function enableReplay(id) {
    setBusy(true)
    setError('')
    try {
      await api.allowReplay(id, authorization)
      const data = await api.getAdminPlayers(authorization)
      setPlayers(data.players)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="admin panel">
      <h1>Administración de jugadores</h1>
      {!authorization ? (
        <form className="admin-form" onSubmit={login}>
          <label htmlFor="admin-user">Usuario</label>
          <input id="admin-user" value={user} onChange={(event) => setUser(event.target.value)} autoComplete="username" required />
          <label htmlFor="admin-password">Contraseña</label>
          <input id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
          <button type="submit" disabled={busy}>Ingresar</button>
        </form>
      ) : (
        <>
          <button type="button" className="secondary" onClick={() => { setAuthorization(''); setPlayers([]) }}>Cerrar sesión</button>
          <p>Autorizar otra oportunidad conserva los puntajes anteriores y cancela cualquier partida pendiente.</p>
          <ul className="admin-players">
            {players.map((player) => (
              <li key={player.id}>
                <span>{player.name}</span>
                <button type="button" disabled={busy || player.replayAllowed} onClick={() => enableReplay(player.id)}>
                  {player.replayAllowed ? 'Oportunidad habilitada' : 'Autorizar otra oportunidad'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {error && <p className="save-msg error" role="alert">{error}</p>}
      <p><a href="/">Volver al juego</a></p>
    </main>
  )
}
