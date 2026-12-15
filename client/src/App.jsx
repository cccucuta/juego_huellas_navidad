import { useCallback, useEffect, useRef, useState } from 'react'
import { AdminPanel } from './components/AdminPanel.jsx'
import { GameBoard } from './components/GameBoard.jsx'
import { Header } from './components/Header.jsx'
import { HelpSection } from './components/HelpSection.jsx'
import { Leaderboard } from './components/Leaderboard.jsx'
import { Toolbar } from './components/Toolbar.jsx'
import { useGameEngine } from './hooks/useGameEngine.js'
import { useKeyboardControls } from './hooks/useKeyboardControls.js'
import { useLeaderboard } from './hooks/useLeaderboard.js'
import { api } from './lib/api.js'
import { storage } from './lib/storage.js'

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '')
  if (path === '/admin') return <AdminPanel />
  if (path === '/campeones') return <LeaderboardPage />
  return <GameApp />
}

function LeaderboardPage() {
  const [period, setPeriod] = useState('today')
  const [refreshKey, setRefreshKey] = useState(0)
  const leaderboard = useLeaderboard(period, refreshKey)

  return (
    <>
      <Header />
      <main className="leaderboard-page">
        <a className="nav-link" href="/">← Volver al juego</a>
        <Leaderboard
          period={period}
          onPeriodChange={setPeriod}
          entries={leaderboard.entries}
          stats={leaderboard.stats}
          loading={leaderboard.loading}
          error={leaderboard.error}
          onRetry={() => setRefreshKey((key) => key + 1)}
        />
      </main>
    </>
  )
}

function GameApp() {
  const [engine, view] = useGameEngine()
  const [stored, setStored] = useState(() => {
    try {
      return { attempt: storage.getAttempt(), error: '' }
    } catch {
      return { attempt: null, error: 'No se pudo acceder al almacenamiento del navegador. Habilítalo para jugar.' }
    }
  })
  const attemptRef = useRef(null)
  const [attempt, setAttempt] = useState(null)
  const [startBusy, setStartBusy] = useState(false)
  const [startError, setStartError] = useState('')
  const [storageError, setStorageError] = useState('')
  const [soundOn, setSoundOn] = useState(storage.getSoundOn)
  const [refreshKey, setRefreshKey] = useState(0)
  const leaderboard = useLeaderboard('today', refreshKey)
  const serverRecord = leaderboard.stats?.record?.score ?? 0

  useKeyboardControls(engine)

  useEffect(() => {
    let previous = ''
    return engine.subscribe(() => {
      if (!attemptRef.current) return
      const session = engine.exportSession()
      const signature = JSON.stringify({ ...session, time: Math.ceil(session.time), clock: 0 })
      if (signature === previous) return
      previous = signature
      const updated = { ...attemptRef.current, session, savedAt: Date.now() }
      try {
        storage.setAttempt(updated)
        attemptRef.current = updated
      } catch {
        setStorageError('No se pudo guardar el progreso en este navegador; no se podrá recuperar si cierras la página.')
      }
    })
  }, [engine])

  // Mensajes navideños desde PostgreSQL; sin servidor se usan los que trae el juego.
  useEffect(() => {
    const controller = new AbortController()
    api
      .getMessages({ signal: controller.signal })
      .then(({ messages }) => engine.setMessages(messages))
      .catch(() => {})
    return () => controller.abort()
  }, [engine])

  // El RÉCORD del marcador también tiene en cuenta el récord histórico de la tabla.
  useEffect(() => {
    engine.raiseBest(serverRecord)
  }, [engine, serverRecord])

  const refreshLeaderboard = useCallback(() => setRefreshKey((key) => key + 1), [])

  const handleSaved = useCallback(
    (saved) => {
      attemptRef.current = null
      try {
        storage.clearAttempt()
        setStored({ attempt: null, error: '' })
      } catch {
        setStorageError('No se pudo limpiar la partida guardada en este navegador.')
      }
      refreshLeaderboard()
      if (saved.isRecord) engine.celebrate()
    },
    [engine, refreshLeaderboard],
  )

  async function handleStart(name) {
    if (startBusy || stored.error) return
    setStartBusy(true)
    setStartError('')
    let next = stored.attempt
    try {
      if (!next) {
        const playerName = name.normalize('NFC').replace(/\p{Cc}/gu, '').replace(/\s+/gu, ' ').trim()
        if (!playerName) throw new Error('Escribe tu nombre para comenzar.')
        next = { playerName, token: crypto.randomUUID(), session: null, savedAt: Date.now() }
        storage.setAttempt(next)
        setStored({ attempt: next, error: '' })
      }
      const response = await api.startAttempt({ playerName: next.playerName, token: next.token })
      next = { ...next, playerName: response.playerName }
      storage.setAttempt(next)
      attemptRef.current = next
      setAttempt(next)
      if (next.session) engine.restoreSession(next.session, Math.max(0, Date.now() - next.savedAt))
      else {
        engine.start()
        const elapsed = Math.max(0, Date.now() - next.savedAt)
        if (elapsed > 250) engine.restoreSession(engine.exportSession(), elapsed)
        else engine.flush()
      }
    } catch (error) {
      if (error.status === 400 || error.status === 409) {
        try {
          storage.clearAttempt()
          setStored({ attempt: null, error: '' })
        } catch {
          setStorageError('No se pudo limpiar la partida guardada en este navegador.')
        }
      }
      setStartError(error.message)
    } finally {
      setStartBusy(false)
    }
  }

  function toggleSound() {
    const next = !soundOn
    setSoundOn(next)
    storage.setSoundOn(next)
    engine.sound.setEnabled(next)
  }

  return (
    <>
      <Header />
      <Toolbar
        magicReady={view.magicReady}
        onMagic={() => engine.castMagic()}
        soundOn={soundOn}
        onToggleSound={toggleSound}
      />
      <div className="status" role="status" aria-live="polite">
        {view.status}
      </div>
      {storageError && <p className="status" role="alert">{storageError}</p>}

      <main className="game-wrap">
        <GameBoard engine={engine} view={view} onSaved={handleSaved} onStart={handleStart}
          startBusy={startBusy} startError={stored.error || startError} pendingName={stored.attempt?.playerName}
          attempt={attempt} />
      </main>

      <div className="below">
        <HelpSection />
      </div>

    </>
  )
}
