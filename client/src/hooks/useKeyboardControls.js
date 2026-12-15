import { useEffect } from 'react'

const TEXT_FIELDS = 'input, textarea, select, [contenteditable="true"]'

/** Espacio = lluvia mágica. */
export function useKeyboardControls(engine) {
  useEffect(() => {
    function onKeyDown(event) {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest(TEXT_FIELDS)) return // escribiendo el nombre: no interferir

      if (event.code === 'Space') {
        event.preventDefault()
        engine.castMagic()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [engine])
}
