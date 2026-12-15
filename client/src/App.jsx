import { useCallback, useEffect, useState } from 'react'
import { CameraBox } from './components/CameraBox.jsx'
import { GameBoard } from './components/GameBoard.jsx'
import { Header } from './components/Header.jsx'
import { HelpSection } from './components/HelpSection.jsx'
import { Leaderboard } from './components/Leaderboard.jsx'
import { Toolbar } from './components/Toolbar.jsx'
import { useGameEngine } from './hooks/useGameEngine.js'
import { useHandCamera } from './hooks/useHandCamera.js'
import { useKeyboardControls } from './hooks/useKeyboardControls.js'
import { useLeaderboard } from './hooks/useLeaderboard.js'
import { api } from './lib/api.js'
import { storage } from './lib/storage.js'

export default function App() {
  const [engine, view] = useGameEngine()
  const camera = useHandCamera(engine)
  const [soundOn, setSoundOn] = useState(storage.getSoundOn)
  const [period, setPeriod] = useState('today')
  const [refreshKey, setRefreshKey] = useState(0)
  const [highlight, setHighlight] = useState(null)
  const leaderboard = useLeaderboard(period, refreshKey)
  const serverRecord = leaderboard.stats?.record?.score ?? 0

  useKeyboardControls(engine)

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
      setHighlight(saved.player.name)
      refreshLeaderboard()
      if (saved.isRecord) engine.celebrate()
    },
    [engine, refreshLeaderboard],
  )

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
        camera={camera.state}
        onToggleCamera={camera.toggle}
        magicReady={view.magicReady}
        onMagic={() => engine.castMagic()}
        soundOn={soundOn}
        onToggleSound={toggleSound}
        onRestart={() => engine.start()}
      />
      <div className="status" role="status" aria-live="polite">
        {view.status}
      </div>

      <main className="game-wrap">
        <GameBoard engine={engine} view={view} onSaved={handleSaved} />
      </main>

      <div className="below">
        <Leaderboard
          period={period}
          onPeriodChange={setPeriod}
          entries={leaderboard.entries}
          stats={leaderboard.stats}
          loading={leaderboard.loading}
          error={leaderboard.error}
          highlight={highlight}
          onRetry={refreshLeaderboard}
        />
        <HelpSection />
      </div>

      <CameraBox videoRef={camera.videoRef} canvasRef={camera.canvasRef} active={camera.state !== 'off'} />
    </>
  )
}
