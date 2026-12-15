function Stat({ label, value, bumpKey, danger = false }) {
  return (
    <div className={danger ? 'stat danger' : 'stat'}>
      <small>{label}</small>
      {/* Cambiar la key vuelve a montar el <b> y reinicia la animación de "salto". */}
      <b key={bumpKey} className={bumpKey ? 'bump' : undefined}>
        {value}
      </b>
    </div>
  )
}

export function Hud({ view }) {
  return (
    <div className="hud">
      <Stat label="PUNTOS" value={view.score} bumpKey={view.bumps.score} />
      <Stat label="COMBO" value={`${view.combo} · x${view.mult}`} />
      <Stat label="TIEMPO" value={view.timeLeft} danger={view.danger} />
      <Stat label="NIVEL" value={view.level} bumpKey={view.bumps.level} />
      <Stat label="RÉCORD" value={view.best} />
    </div>
  )
}
