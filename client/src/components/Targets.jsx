import { memo, useCallback } from 'react'

const TYPE_CLASS = { red: '', green: 't-green', gold: 't-gold', coal: 't-coal' }
const SPARKLE = { gold: '⭐', coal: '✖' }

/** Huella (roja, verde, dorada o de carbón). Las animaciones de aparecer/desvanecerse son CSS. */
export const Footprint = memo(function Footprint({ target }) {
  const className = ['target', TYPE_CLASS[target.type], target.phase !== 'alive' && target.phase]
    .filter(Boolean)
    .join(' ')
  return (
    <div className={className} style={{ left: `${target.x}%`, top: `${target.y}%`, '--rot': `${target.rot}deg` }}>
      <span className="print" style={{ '--ttl': `${target.ttl}ms` }} />
      <span className="sparkle">{SPARKLE[target.type] ?? '✦'}</span>
    </div>
  )
})

/**
 * Trineo de Papá Noel. React fija la posición inicial; el motor lo mueve en cada
 * fotograma directamente sobre el elemento (por eso se registra con `registerElement`).
 */
export const Sleigh = memo(function Sleigh({ target, registerElement }) {
  const { id } = target
  const ref = useCallback((el) => registerElement(id, el), [registerElement, id])
  return (
    <div
      ref={ref}
      className={target.phase === 'popped' ? 'santa popped' : 'santa'}
      style={{
        left: `${target.x}%`,
        top: `${target.y}%`,
        transform: `translate(-50%, -50%) scaleX(${target.flip ? -1 : 1})`,
      }}
    >
      🦌🛷🎅
    </div>
  )
})
