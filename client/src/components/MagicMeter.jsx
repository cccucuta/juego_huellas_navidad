export function MagicMeter({ magic }) {
  const full = magic >= 100
  const percent = Math.floor(magic)
  return (
    <div
      className={full ? 'meter full' : 'meter'}
      role="progressbar"
      aria-label="Magia"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div className="meter-fill" style={{ width: `${magic}%` }} />
      <span className="meter-text">{full ? '¡MAGIA LISTA! Palma abierta o Espacio' : `Magia ${percent}%`}</span>
    </div>
  )
}
