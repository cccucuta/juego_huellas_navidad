import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'

export function AdminPanel() {
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [session, setSession] = useState(null)
  const expiresAt = session?.expiresAt
  const [players, setPlayers] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const controller = new AbortController()
    api.getAdminPlayers({ signal: controller.signal })
      .then((data) => {
        setSession({ expiresAt: data.expiresAt, csrfToken: data.csrfToken })
        setPlayers(data.players)
      })
      .catch((err) => {
        if (!controller.signal.aborted && err.status !== 401) setError(err.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!expiresAt) return
    const timer = setTimeout(() => {
      setSession(null)
      setPlayers([])
      setError('La sesión ha expirado. Ingresa nuevamente.')
    }, Math.max(0, expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [expiresAt])

  async function login(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const bytes = new TextEncoder().encode(`${user}:${password}`)
      const credential = `Basic ${btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))}`
      const data = await api.loginAdmin(credential)
      setSession({ expiresAt: data.expiresAt, csrfToken: data.csrfToken })
      setPlayers(data.players)
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    setBusy(true)
    setError('')
    try {
      await api.logoutAdmin(session.csrfToken)
      setSession(null)
      setPlayers([])
    } catch (err) {
      if (err.status === 401) {
        setSession(null)
        setPlayers([])
      } else {
        setError(err.message)
      }
    } finally {
      setBusy(false)
    }
  }

  async function enableReplay(id) {
    setBusy(true)
    setError('')
    try {
      await api.allowReplay(id, session.csrfToken)
      const data = await api.getAdminPlayers()
      setPlayers(data.players)
    } catch (err) {
      if (err.status === 401) {
        setSession(null)
        setPlayers([])
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function deletePlayer(player) {
    const confirmed = window.confirm(
      `¿Eliminar a ${player.name} y todo su historial de juego? Esta acción no se puede deshacer.`,
    )
    if (!confirmed) return

    setBusy(true)
    setError('')
    try {
      await api.deleteAdminPlayer(player.id, session.csrfToken)
      setPlayers((currentPlayers) => currentPlayers.filter((item) => item.id !== player.id))
    } catch (err) {
      if (err.status === 401) {
        setSession(null)
        setPlayers([])
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="admin panel">
      <h1>Administración de jugadores</h1>
      {checking ? <p>Comprobando sesión...</p> : !expiresAt ? (
        <form className="admin-form" onSubmit={login}>
          <label htmlFor="admin-user">Usuario</label>
          <input id="admin-user" value={user} onChange={(event) => setUser(event.target.value)} autoComplete="username" required />
          <label htmlFor="admin-password">Contraseña</label>
          <input id="admin-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
          <button type="submit" disabled={busy}>Ingresar</button>
        </form>
      ) : (
        <>
          <button type="button" className="secondary" onClick={logout} disabled={busy}>Cerrar sesión</button>
          <p>Autorizar otra oportunidad conserva los puntajes anteriores y cancela cualquier partida pendiente.</p>
          <ul className="admin-players">
            {players.map((player) => (
              <li key={player.id}>
                <span>{player.name}</span>
                <div className="admin-player-actions">
                  <button type="button" disabled={busy || player.replayAllowed} onClick={() => enableReplay(player.id)}>
                    {player.replayAllowed ? 'Oportunidad habilitada' : 'Autorizar otra oportunidad'}
                  </button>
                  <button type="button" className="danger" disabled={busy} onClick={() => deletePlayer(player)}>
                    Eliminar jugador
                  </button>
                </div>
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
