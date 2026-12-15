import { useEffect } from 'react'

const TEXT_FIELDS = 'input, textarea, select, [contenteditable="true"]'

/** Espacio = lluvia mágica · Enter = jugar (en las pantallas de inicio y final). */
export function useKeyboardControls(engine) {
  useEffect(() => {
    function onKeyDown(event) {
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest(TEXT_FIELDS)) return // escribiendo el nombre: no interferir

      if (event.code === 'Space') {
        event.preventDefault()
        engine.castMagic()
      } else if (event.code === 'Enter' || event.code === 'NumpadEnter') {
        if (event.repeat || target?.closest('.overlay')) return // ahí Enter activa el botón enfocado
        const { mode } = engine.getSnapshot()
        if (mode === 'menu' || mode === 'over') {
          event.preventDefault()
          engine.start()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [engine])
}
