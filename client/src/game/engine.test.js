import { describe, expect, test, vi } from 'vitest'
import { GAME_TIME } from './config.js'
import { GameEngine } from './engine.js'

const MESSAGES = [
  { emoji: '🎄', title: 'Uno', body: 'Primer mensaje' },
  { emoji: '⭐', title: 'Dos', body: 'Segundo mensaje' },
]

// El tablero de pruebas mide 1000 × 600 px: una huella en (50 %, 50 %) está en (500, 300).
const CENTER = { x: 500, y: 300 }

function createEngine(options = {}) {
  return new GameEngine({ messages: MESSAGES, ...options })
}

/** Avanza el reloj del motor `ms` milisegundos en fotogramas de 16 ms. */
function advance(engine, ms) {
  const end = engine.now + ms
  let t = engine.now
  while (t < end) {
    t = Math.min(end, t + 16)
    engine.tick(t)
  }
}

/** Arranca una partida y deja pasar la cuenta regresiva (3, 2, 1, ¡YA!). */
function startPlaying(engine) {
  engine.tick(1000)
  engine.start()
  advance(engine, 2300)
  expect(engine.getSnapshot().mode).toBe('playing')
}

/** Coloca un objetivo en una posición conocida (en % del tablero). */
function place(engine, type, { x = 50, y = 50, ttl = 5000 } = {}) {
  const target = { id: engine.nextId++, type, x, y, rot: 0, ttl, born: engine.s.clock, dead: false }
  if (type === 'santa') Object.assign(target, { baseY: y, vx: 15, ttl: Infinity })
  engine.addTarget(target)
  return target
}

function catchAtCenter(engine, type, pointerType = 'mouse') {
  place(engine, type)
  engine.pointerDown(CENTER.x, CENTER.y, pointerType)
}

describe('GameEngine', () => {
  test('recupera puntaje y resta el tiempo transcurrido fuera del navegador', () => {
    const original = createEngine()
    startPlaying(original)
    catchAtCenter(original, 'gold')
    const saved = original.exportSession()
    const restored = createEngine()
    restored.restoreSession(saved, 5000)
    expect(restored.s.score).toBe(50)
    expect(restored.s.time).toBeCloseTo(saved.time - 5)
    expect(restored.s.clock).toBeCloseTo(saved.clock + 5000)
    expect(restored.getSnapshot().mode).toBe('playing')
  })

  test('una partida recuperada después de agotar el tiempo finaliza con el puntaje conservado', () => {
    const original = createEngine()
    startPlaying(original)
    catchAtCenter(original, 'red')
    const restored = createEngine()
    restored.restoreSession(original.exportSession(), 120_000)
    expect(restored.getSnapshot().result).toMatchObject({ score: 10, hits: 1 })
    expect(restored.s.clock).toBeLessThanOrEqual(GAME_TIME * 1000 + 1)
  })

  test('el tiempo sigue corriendo cuando se retrasa el siguiente fotograma', () => {
    const engine = createEngine()
    startPlaying(engine)
    const before = engine.s.time
    engine.tick(engine.now + 5000)
    expect(engine.s.time).toBeCloseTo(before - 5)
  })

  test('empieza en el menú con el récord recibido', () => {
    const view = createEngine({ best: 321 }).getSnapshot()
    expect(view).toMatchObject({ mode: 'menu', score: 0, timeLeft: GAME_TIME, best: 321, level: 1, magic: 0 })
  })

  test('cuenta regresiva 3, 2, 1, ¡YA! y luego a jugar', () => {
    const engine = createEngine()
    const texts = []
    engine.subscribe(() => {
      const big = engine.getSnapshot().big?.text
      if (big && texts.at(-1) !== big) texts.push(big)
    })
    engine.tick(1000)
    engine.start()
    engine.flush() // la vista se publica al final de cada fotograma
    expect(engine.getSnapshot().mode).toBe('countdown')
    advance(engine, 2300)
    expect(texts).toEqual(['3', '2', '1', '¡YA!'])
    expect(engine.getSnapshot().mode).toBe('playing')
  })

  test('una huella normal suma 10 puntos, combo, magia y muestra un mensaje', () => {
    const engine = createEngine()
    startPlaying(engine)
    catchAtCenter(engine, 'red')
    engine.flush()
    const view = engine.getSnapshot()
    expect(view).toMatchObject({ score: 10, combo: 1, magic: 7 })
    expect(view.toast).toMatchObject({ visible: true, message: MESSAGES[0] })
    expect(view.targets.at(-1).phase).toBe('popped')
  })

  test('hacer clic lejos de la huella no la atrapa', () => {
    const engine = createEngine()
    startPlaying(engine)
    place(engine, 'green')
    engine.pointerDown(CENTER.x + 100, CENTER.y, 'mouse')
    expect(engine.s.score).toBe(0)
    expect(engine.targets).toHaveLength(1)
  })

  test('el multiplicador sube a x2 al llegar a 5 huellas seguidas', () => {
    const engine = createEngine()
    startPlaying(engine)
    for (let i = 0; i < 5; i++) catchAtCenter(engine, 'red')
    engine.flush()
    expect(engine.getSnapshot()).toMatchObject({ score: 4 * 10 + 20, combo: 5, mult: 2 })
    expect(engine.getSnapshot().big.text).toBe('¡COMBO x2!')
  })

  test('la huella dorada da +50 y +3 segundos', () => {
    const engine = createEngine()
    startPlaying(engine)
    const before = engine.s.time
    catchAtCenter(engine, 'gold')
    expect(engine.s.score).toBe(50)
    expect(engine.s.magic).toBe(20)
    expect(engine.s.time).toBeCloseTo(before + 3)
  })

  test('el carbón quita 25 puntos y 3 segundos, y rompe el combo', () => {
    const engine = createEngine()
    startPlaying(engine)
    catchAtCenter(engine, 'red')
    catchAtCenter(engine, 'red')
    const before = engine.s.time
    catchAtCenter(engine, 'coal')
    expect(engine.s.score).toBe(0) // 20 - 25, nunca negativo
    expect(engine.s.combo).toBe(0)
    expect(engine.s.time).toBeCloseTo(before - 3)
  })

  test('el trineo de Papá Noel da +100, +5 s, +3 de combo y 25 de magia', () => {
    const engine = createEngine()
    startPlaying(engine)
    const before = engine.s.time
    catchAtCenter(engine, 'santa')
    expect(engine.s).toMatchObject({ score: 100, combo: 3, magic: 25 })
    expect(engine.s.time).toBeCloseTo(before + 5)
  })

  test('sube de nivel cada 8 huellas y regala 2 segundos', () => {
    const engine = createEngine()
    startPlaying(engine)
    for (let i = 0; i < 7; i++) catchAtCenter(engine, 'green')
    const before = engine.s.time
    expect(engine.s.level).toBe(1)
    catchAtCenter(engine, 'green')
    expect(engine.s.level).toBe(2)
    expect(engine.s.time).toBeCloseTo(before + 2)
  })

  test('una huella que se escapa rompe el combo; el carbón esquivado no', () => {
    const engine = createEngine()
    startPlaying(engine)
    catchAtCenter(engine, 'red')
    place(engine, 'coal', { ttl: 100 })
    advance(engine, 200)
    expect(engine.s.combo).toBe(1)
    place(engine, 'red', { ttl: 100 })
    advance(engine, 200)
    expect(engine.s.combo).toBe(0)
    expect(engine.targets).toHaveLength(0)
  })

  test('las huellas atrapadas desaparecen de la vista tras su animación', () => {
    const engine = createEngine()
    startPlaying(engine)
    catchAtCenter(engine, 'red')
    advance(engine, 450)
    expect(engine.getSnapshot().targets).toHaveLength(0)
  })

  test('la lluvia mágica necesita la barra llena y atrapa todo menos el carbón', () => {
    const engine = createEngine()
    startPlaying(engine)
    place(engine, 'red', { x: 20 })
    place(engine, 'gold', { x: 50 })
    place(engine, 'coal', { x: 80 })

    engine.castMagic() // sin magia no pasa nada
    expect(engine.targets).toHaveLength(3)

    engine.s.magic = 100
    const before = engine.s.time
    engine.castMagic()
    expect(engine.targets).toHaveLength(0)
    expect(engine.s.score).toBe(10 + 50)
    expect(engine.s.magic).toBe(7 + 20) // la barra se vacía y vuelve a llenarse con lo atrapado
    expect(engine.s.time).toBeCloseTo(before + 3 + 2)
  })

  test('al acabarse el tiempo termina la partida con el resultado', () => {
    const onGameOver = vi.fn()
    const engine = createEngine({ best: 15, onGameOver })
    startPlaying(engine)
    catchAtCenter(engine, 'red', 'touch')
    catchAtCenter(engine, 'red', 'touch')
    advance(engine, (GAME_TIME + 1) * 1000)

    const view = engine.getSnapshot()
    expect(view.mode).toBe('over')
    expect(view.result).toMatchObject({ score: 20, hits: 2, maxCombo: 2, level: 1, isRecord: true, best: 20, inputMode: 'touch' })
    expect(view.result.durationMs).toBeGreaterThanOrEqual(GAME_TIME * 1000 - 50)
    expect(view.best).toBe(20)
    expect(onGameOver).toHaveBeenCalledWith(view.result)
  })

  test('no marca récord si no supera el anterior', () => {
    const engine = createEngine({ best: 500 })
    startPlaying(engine)
    catchAtCenter(engine, 'gold')
    engine.s.time = 0.01
    advance(engine, 50)
    expect(engine.getSnapshot().result).toMatchObject({ score: 50, isRecord: false, best: 500 })
  })

  test('con la cámara, la partida se registra como jugada con la cámara', () => {
    const engine = createEngine()
    startPlaying(engine)
    place(engine, 'red')
    engine.hit(engine.targets[0], 'camera')
    engine.s.time = 0.01
    advance(engine, 50)
    expect(engine.getSnapshot().result.inputMode).toBe('camera')
  })

  test('raiseBest solo sube el récord', () => {
    const engine = createEngine({ best: 100 })
    engine.raiseBest(50)
    engine.flush()
    expect(engine.getSnapshot().best).toBe(100)
    engine.raiseBest(250)
    engine.flush()
    expect(engine.getSnapshot().best).toBe(250)
  })

  test('getSnapshot devuelve la misma vista mientras nada cambie', () => {
    const engine = createEngine()
    const first = engine.getSnapshot()
    engine.tick(16)
    engine.tick(32)
    expect(engine.getSnapshot()).toBe(first)
  })
})
