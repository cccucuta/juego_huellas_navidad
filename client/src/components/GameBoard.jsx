import { useEffect, useRef } from 'react'
import { ChristmasLights } from './ChristmasLights.jsx'
import { GameOverCard } from './GameOverCard.jsx'
import { Hud } from './Hud.jsx'
import { MagicMeter } from './MagicMeter.jsx'
import { MenuCard } from './MenuCard.jsx'
import { Footprint, Sleigh } from './Targets.jsx'
import { Toast } from './Toast.jsx'
import './GameBoard.css'

/** Coordenadas del puntero relativas al interior del tablero. */
function toLocal(event) {
  const board = event.currentTarget
  const rect = board.getBoundingClientRect()
  return { x: event.clientX - rect.left - board.clientLeft, y: event.clientY - rect.top - board.clientTop }
}

export function GameBoard({ engine, view, onSaved, onStart, startBusy, startError, pendingName, attempt }) {
  const boardRef = useRef(null)
  const canvasRef = useRef(null)
  const pointerRef = useRef(null)

  useEffect(
    () => engine.attach({ board: boardRef.current, canvas: canvasRef.current, pointer: pointerRef.current }),
    [engine],
  )

  function handlePointerDown(event) {
    if (event.target.closest('.overlay')) {
      engine.sound?.ensure()
      return
    }
    const { x, y } = toLocal(event)
    engine.pointerDown(x, y, event.pointerType)
  }

  function handlePointerMove(event) {
    const { x, y } = toLocal(event)
    engine.pointerMove(x, y, event.pointerType)
  }

  const className = ['board', view.hot && 'hot', view.danger && 'danger'].filter(Boolean).join(' ')

  return (
    <section
      ref={boardRef}
      className={className}
      aria-label="Tablero del juego de huellas navideñas"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => engine.pointerLeave()}
    >
      <ChristmasLights />

      <div className="targets">
        {view.targets.map((target) =>
          target.type === 'santa' ? (
            <Sleigh key={target.id} target={target} registerElement={engine.registerElement} />
          ) : (
            <Footprint key={target.id} target={target} />
          ),
        )}
      </div>

      <canvas ref={canvasRef} className="fx" />

      <Hud view={view} />
      <MagicMeter magic={view.magic} />

      {view.floats.map((f) => (
        <div key={f.id} className="float" style={{ left: f.x, top: f.y, color: f.color, fontSize: f.size }}>
          {f.text}
        </div>
      ))}

      <Toast toast={view.toast} />

      {/* La key nueva vuelve a montar el texto y reinicia su animación. */}
      {view.big && (
        <div key={view.big.id} className="big">
          {view.big.text}
        </div>
      )}

      {view.flashes.map((f) => (
        <div key={f.id} className="flash" />
      ))}

      <div ref={pointerRef} className="pointer" />

      {view.mode === 'menu' && (
        <div className="overlay">
          <MenuCard onStart={onStart} busy={startBusy} error={startError} pendingName={pendingName} />
        </div>
      )}
      {view.mode === 'over' && view.result && (
        <div className="overlay">
          <GameOverCard key={view.result.id} result={view.result} attempt={attempt} onSaved={onSaved} />
        </div>
      )}
    </section>
  )
}
