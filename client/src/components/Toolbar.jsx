const CAMERA_LABELS = {
  off: '📷 Activar cámara',
  starting: '📷 Activando…',
  on: '📷 Apagar cámara',
}

export function Toolbar({ camera, onToggleCamera, magicReady, onMagic, soundOn, onToggleSound, onRestart }) {
  return (
    <div className="toolbar">
      <button type="button" onClick={onToggleCamera} disabled={camera === 'starting'}>
        {CAMERA_LABELS[camera]}
      </button>
      <button type="button" className={magicReady ? 'magic ready' : 'magic'} onClick={onMagic} disabled={!magicReady}>
        ✨ Lluvia mágica (Espacio)
      </button>
      <button type="button" className="secondary" onClick={onToggleSound} aria-pressed={soundOn}>
        {soundOn ? '🔊 Sonido: sí' : '🔇 Sonido: no'}
      </button>
      <button type="button" className="secondary" onClick={onRestart}>
        ↺ Reiniciar
      </button>
    </div>
  )
}
