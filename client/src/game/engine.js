/**
 * Motor de «Huellas mágicas de Navidad — Edición Turbo».
 *
 * Toda la lógica del juego vive aquí y no depende de React:
 *  - La interfaz se suscribe con useSyncExternalStore (subscribe / getSnapshot) y recibe
 *    una "vista" inmutable que solo cambia cuando hay algo nuevo que mostrar.
 *  - Lo que se mueve en cada fotograma (nieve y partículas, el trineo y el puntero) se pinta
 *    directamente en el DOM/canvas para no re-renderizar React 60 veces por segundo.
 *  - `tick(now)` avanza el juego; sin `attach()` funciona sin DOM (así se prueba).
 */
import {
  COUNTDOWN_STEP_MS,
  DEFAULT_MESSAGES,
  GAME_TIME,
  HITS_PER_LEVEL,
  MAX_LEVEL,
  levelConfig,
  multiplierFor,
  rankFor,
} from './config.js'
import { CONFETTI, FxLayer } from './particles.js'

const rand = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
/** ¿El dedo está estirado? (la punta está más lejos de la muñeca que la articulación media) */
const extended = (lm, tip, pip) => dist(lm[0], lm[tip]) > dist(lm[0], lm[pip]) * 1.08

const POP_MS = 400 // lo que tarda en desaparecer una huella atrapada o perdida
const FLOAT_MS = 900
const FLASH_MS = 650
const TOAST_MS = 2600
const GOLD_COLORS = ['#ffd45c', '#fff3b0', '#ffb020']
const COAL_COLORS = ['#44444d', '#ff5a3c', '#ffb04d', '#222']
const SHAKE_KEYFRAMES = [[0, 0], [-9, 4], [8, -5], [-6, -3], [5, 4], [0, 0]].map(([x, y]) => ({
  transform: `translate(${x}px, ${y}px)`,
  easing: 'ease',
}))

export const INITIAL_STATUS = 'Juega con el mouse o con el dedo en pantalla táctil.'

export class GameEngine {
  /**
   * @param {object} [options]
   * @param {import('./sound.js').Sound} [options.sound]
   * @param {number} [options.best] Récord inicial.
   * @param {Array<{emoji: string, title: string, body: string}>} [options.messages]
   * @param {(result: object) => void} [options.onGameOver]
   */
  constructor({ sound = null, best = 0, messages = DEFAULT_MESSAGES, onGameOver = null } = {}) {
    this.sound = sound
    this.messages = messages.length ? messages : DEFAULT_MESSAGES
    this.onGameOver = onGameOver
    this.listeners = new Set()

    this.width = 1000 // tamaño del tablero en px (lo actualiza attach())
    this.height = 600
    this.now = 0
    this.lastFrame = undefined
    this.nextId = 1

    this.s = {
      mode: 'menu', // menu | countdown | playing | over
      runId: 0,
      clock: 0, // ms de juego transcurridos (se detiene si la pestaña no está visible)
      overAt: -Infinity,
      score: 0,
      combo: 0,
      maxCombo: 0,
      hits: 0,
      level: 1,
      time: GAME_TIME,
      magic: 0,
      best,
      nextSpawn: 0,
      nextSanta: 0,
      msgIdx: -1,
      lastMsg: null,
    }
    this.inputs = { mouse: 0, touch: 0, camera: 0 }
    this.lastTimeShown = -1

    this.targets = [] // objetivos vivos (lógica del juego)
    this.rendered = new Map() // id -> vista; incluye los que están animando su salida
    this.floats = []
    this.flashes = []
    this.big = null
    this.toast = { message: null, visible: false, until: 0 }
    this.bumps = { score: 0, level: 0 }
    this.status = INITIAL_STATUS
    this.result = null
    this.countdown = null
    this.scheduled = []

    this.cursor = { x: 0, y: 0, visible: false, pinch: false }
    this.lastSparkle = { x: 0, y: 0 }
    this.hand = { visible: false, x: 0, y: 0, pinching: false, palmWas: false, fistWas: false, lastGesture: -Infinity }
    this.tracker = null

    this.board = null
    this.pointerEl = null
    this.fx = null
    this.elements = new Map() // id -> elemento DOM de cada trineo (se mueve en cada fotograma)

    this.dirty = true
    this.view = null
    this.flush()
  }

  /* ------------------------------------------------------------------ */
  /* Suscripción para React                                              */
  /* ------------------------------------------------------------------ */

  subscribe = (listener) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = () => this.view

  invalidate() {
    this.dirty = true
  }

  /** Publica una vista nueva si algo cambió (se llama al final de cada fotograma). */
  flush() {
    if (!this.dirty) return
    this.dirty = false
    const s = this.s
    const mult = multiplierFor(s.combo)
    const timeLeft = Math.ceil(Math.max(0, s.time))
    const playing = s.mode === 'playing'
    this.view = {
      mode: s.mode,
      score: s.score,
      combo: s.combo,
      mult,
      level: s.level,
      best: Math.max(s.best, s.score),
      magic: s.magic,
      timeLeft,
      magicReady: playing && s.magic >= 100,
      hot: playing && mult >= 3,
      danger: playing && timeLeft <= 10,
      targets: [...this.rendered.values()],
      floats: this.floats,
      flashes: this.flashes,
      big: this.big,
      toast: this.toast,
      bumps: this.bumps,
      status: this.status,
      result: this.result,
    }
    for (const listener of this.listeners) listener()
  }

  /* ------------------------------------------------------------------ */
  /* Conexión con el DOM                                                 */
  /* ------------------------------------------------------------------ */

  /** Conecta el tablero, el canvas de efectos y el puntero; arranca el bucle. Devuelve la función para desconectar. */
  attach({ board, canvas, pointer }) {
    this.board = board
    this.pointerEl = pointer
    this.fx = canvas ? new FxLayer(canvas) : null

    const resize = () => {
      this.width = board.clientWidth || this.width
      this.height = board.clientHeight || this.height
      this.fx?.resize(this.width, this.height)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(board)

    let raf = 0
    const loop = (now) => {
      this.tick(now)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      this.board = null
      this.pointerEl = null
      this.fx = null
      this.lastFrame = undefined
    }
  }

  /** React registra aquí el elemento de cada trineo para moverlo sin re-renderizar. */
  registerElement = (id, el) => {
    if (el) this.elements.set(id, el)
    else this.elements.delete(id)
  }

  setHandTracker(tracker) {
    this.tracker = tracker
    if (!tracker) this.lostHand()
  }

  setMessages(messages) {
    if (Array.isArray(messages) && messages.length) this.messages = messages
  }

  setStatus(text) {
    this.status = text
    this.invalidate()
  }

  /** Sube el récord mostrado (p. ej. con el récord histórico del servidor). Nunca lo baja. */
  raiseBest(value) {
    if (Number.isFinite(value) && value > this.s.best) {
      this.s.best = value
      this.invalidate()
    }
  }

  /* ------------------------------------------------------------------ */
  /* Bucle principal                                                     */
  /* ------------------------------------------------------------------ */

  tick(now) {
    const elapsed = Math.max(0, (now - (this.lastFrame ?? now)) / 1000)
    const dt = Math.min(0.05, elapsed)
    this.lastFrame = now
    this.now = now

    this.pollHand()
    this.stepCountdown()
    this.runScheduled()

    const s = this.s
    if (s.mode === 'playing') {
      s.clock += Math.min(elapsed, Math.max(0, s.time)) * 1000
      s.time -= elapsed
      if (s.time <= 0) {
        this.end()
      } else {
        const alive = this.targets.filter((t) => t.type !== 'santa').length
        if (s.clock >= s.nextSpawn && alive < levelConfig.maxAlive(s.level)) {
          this.spawnTarget(this.pickType())
          s.nextSpawn = s.clock + levelConfig.interval(s.level) * rand(0.7, 1.2)
        }
        if (s.clock >= s.nextSanta && !this.targets.some((t) => t.type === 'santa')) {
          this.spawnSanta()
          s.nextSanta = s.clock + rand(16000, 24000)
        }
        for (const t of [...this.targets]) {
          if (t.type === 'santa') this.moveSanta(t, dt)
          else if (s.clock - t.born >= t.ttl) this.expire(t)
        }
        this.updateTime()
      }
    }

    this.pruneEffects()
    this.renderPointer()
    this.fx?.step(dt, now)
    this.flush()
  }

  stepCountdown() {
    const c = this.countdown
    if (!c || this.s.mode !== 'countdown' || this.now < c.nextAt) return
    if (c.n > 0) {
      this.showBig(String(c.n))
      this.sound?.tick()
      c.n--
      c.nextAt = this.now + COUNTDOWN_STEP_MS
    } else {
      this.countdown = null
      this.showBig('¡YA!')
      this.sound?.go()
      this.s.mode = 'playing'
      this.status = '¡Atrapa las huellas! Evita el carbón ✖'
      this.invalidate()
    }
  }

  /** Programa una acción visual para dentro de `ms` milisegundos (sin setTimeout sueltos). */
  later(ms, fn) {
    this.scheduled.push({ at: this.now + ms, fn })
  }

  runScheduled() {
    if (!this.scheduled.length) return
    const due = this.scheduled.filter((job) => this.now >= job.at)
    if (!due.length) return
    this.scheduled = this.scheduled.filter((job) => this.now < job.at)
    for (const job of due) job.fn()
  }

  pruneEffects() {
    const now = this.now
    for (const [id, view] of this.rendered) {
      if (view.removeAt !== undefined && now >= view.removeAt) {
        this.rendered.delete(id)
        this.invalidate()
      }
    }
    if (this.floats.some((f) => now >= f.until)) {
      this.floats = this.floats.filter((f) => now < f.until)
      this.invalidate()
    }
    if (this.flashes.some((f) => now >= f.until)) {
      this.flashes = this.flashes.filter((f) => now < f.until)
      this.invalidate()
    }
    if (this.toast.visible && now >= this.toast.until) {
      this.toast = { ...this.toast, visible: false }
      this.invalidate()
    }
  }

  updateTime() {
    const t = Math.ceil(Math.max(0, this.s.time))
    if (t === this.lastTimeShown) return
    this.lastTimeShown = t
    this.invalidate()
    if (this.s.mode === 'playing' && t <= 10 && t > 0) this.sound?.tick()
  }

  /* ------------------------------------------------------------------ */
  /* Flujo de la partida                                                 */
  /* ------------------------------------------------------------------ */

  start() {
    this.sound?.ensure()
    const s = this.s
    s.runId++
    this.clearTargets()
    Object.assign(s, {
      mode: 'countdown', clock: 0, score: 0, combo: 0, maxCombo: 0, hits: 0, level: 1,
      time: GAME_TIME, magic: 0, nextSpawn: 600, nextSanta: 13000, msgIdx: -1, lastMsg: null,
    })
    this.inputs = { mouse: 0, touch: 0, camera: 0 }
    this.scheduled = []
    this.result = null
    this.toast = { ...this.toast, visible: false }
    this.status = '¡Prepárate!'
    this.countdown = { n: 3, nextAt: this.now }
    this.lastTimeShown = -1
    this.updateTime()
    this.invalidate()
  }

  exportSession() {
    const { mode, score, combo, maxCombo, hits, level, time, magic, clock, msgIdx, lastMsg } = this.s
    return { mode, score, combo, maxCombo, hits, level, time, magic, clock, msgIdx, lastMsg, inputs: this.inputs, result: this.result }
  }

  restoreSession(saved, elapsedMs) {
    if (saved.mode === 'over' && saved.result) {
      this.result = saved.result
      this.s.mode = 'over'
      this.status = `Fin de la partida: ${saved.result.score} puntos.`
      this.invalidate()
      this.flush()
      return
    }
    this.start()
    const elapsed = Math.max(0, elapsedMs - (saved.mode === 'countdown' ? 2250 : 0)) / 1000
    Object.assign(this.s, {
      mode: 'playing', score: saved.score, combo: saved.combo, maxCombo: saved.maxCombo,
      hits: saved.hits, level: saved.level, magic: saved.magic,
      clock: saved.clock + Math.min(elapsed, Math.max(0, saved.time)) * 1000,
      msgIdx: saved.msgIdx, lastMsg: saved.lastMsg, nextSpawn: saved.clock + 600,
      nextSanta: saved.clock + 13000,
      time: saved.time - elapsed,
    })
    this.inputs = saved.inputs
    this.countdown = null
    this.lastFrame = undefined
    this.status = '¡Atrapa las huellas! Evita el carbón ✖'
    if (this.s.time <= 0) this.end()
    this.invalidate()
    this.flush()
  }

  end() {
    const s = this.s
    s.mode = 'over'
    s.overAt = this.now
    s.runId++
    s.time = 0
    this.updateTime()
    this.countdown = null
    this.clearTargets()
    this.sound?.over()

    const isRecord = s.score > s.best
    if (isRecord) s.best = s.score

    for (let i = 0; i < 6; i++) {
      this.later(i * 180, () =>
        this.fx?.burst(rand(this.width * 0.15, this.width * 0.85), rand(this.height * 0.2, this.height * 0.55), 50, { speed: 420 }),
      )
    }

    this.result = {
      id: s.runId,
      score: s.score,
      maxCombo: s.maxCombo,
      hits: s.hits,
      level: s.level,
      durationMs: Math.round(s.clock),
      inputMode: this.dominantInput(),
      isRecord,
      best: s.best,
      rank: rankFor(s.score),
      message: s.lastMsg || this.messages[0],
    }
    this.status = `Fin de la partida: ${s.score} puntos.`
    this.invalidate()
    this.onGameOver?.(this.result)
  }

  /** Celebración extra (p. ej. cuando el servidor confirma un récord de la tabla). */
  celebrate() {
    this.sound?.level()
    this.flash()
    for (let i = 0; i < 5; i++) {
      this.later(i * 150, () =>
        this.fx?.burst(rand(this.width * 0.2, this.width * 0.8), rand(this.height * 0.15, this.height * 0.45), 45, {
          speed: 440,
          kind: i % 2 ? 'conf' : 'emoji',
          emoji: ['🏆', '⭐', '🎉', '🎁'],
        }),
      )
    }
  }

  dominantInput() {
    const { mouse, touch, camera } = this.inputs
    if (camera > 0 && camera >= mouse && camera >= touch) return 'camera'
    return touch > mouse ? 'touch' : 'mouse'
  }

  /* ------------------------------------------------------------------ */
  /* Objetivos                                                           */
  /* ------------------------------------------------------------------ */

  pickType() {
    const coalCount = this.targets.filter((t) => t.type === 'coal').length
    const r = Math.random()
    const coalP = coalCount >= 2 ? 0 : Math.min(0.24, 0.06 + this.s.level * 0.02)
    if (r < coalP) return 'coal'
    if (r < coalP + 0.09) return 'gold'
    return Math.random() < 0.5 ? 'red' : 'green'
  }

  spawnTarget(type) {
    const { width: w, height: h } = this
    let x
    let y
    let tries = 0
    do {
      x = rand(9, 91)
      y = rand(26, 76)
      tries++
    } while (tries < 25 && this.targets.some((t) => Math.hypot(((t.x - x) * w) / 100, ((t.y - y) * h) / 100) < 95))

    const ttl = levelConfig.life(this.s.level) * (type === 'gold' ? 0.8 : 1)
    this.addTarget({ id: this.nextId++, type, x, y, rot: Math.round(rand(-28, 28)), ttl, born: this.s.clock, dead: false })
  }

  spawnSanta() {
    const dir = Math.random() < 0.5 ? 1 : -1
    const y = rand(28, 40)
    this.addTarget({
      id: this.nextId++, type: 'santa', x: dir > 0 ? -8 : 108, y, baseY: y, vx: dir * rand(15, 19),
      rot: 0, ttl: Infinity, born: this.s.clock, dead: false,
    })
    this.showBig('¡Papá Noel!')
    this.sound?.santa()
  }

  addTarget(t) {
    this.targets.push(t)
    this.rendered.set(t.id, {
      id: t.id, type: t.type, x: t.x, y: t.y, rot: t.rot, ttl: t.ttl, flip: t.vx > 0, phase: 'alive',
    })
    this.invalidate()
  }

  moveSanta(t, dt) {
    t.x += t.vx * dt
    t.y = t.baseY + Math.sin(this.s.clock / 350) * 3
    const el = this.elements.get(t.id)
    if (el) {
      el.style.left = `${t.x}%`
      el.style.top = `${t.y}%`
    }
    if (t.x < -12 || t.x > 112) this.removeTarget(t, 'gone')
  }

  targetPx(t) {
    return { x: (t.x / 100) * this.width, y: (t.y / 100) * this.height }
  }

  findTarget(px, py, radius) {
    let best = null
    let bestDistance = Infinity
    for (const t of this.targets) {
      if (t.dead) continue
      const p = this.targetPx(t)
      const d = Math.hypot(p.x - px, p.y - py)
      const r = t.type === 'santa' ? radius + 38 : radius
      if (d < r && d < bestDistance) {
        best = t
        bestDistance = d
      }
    }
    return best
  }

  /** Saca un objetivo del juego; su elemento se queda `POP_MS` animando la salida. */
  removeTarget(t, phase = 'popped') {
    t.dead = true
    this.targets = this.targets.filter((o) => o !== t)
    const view = this.rendered.get(t.id)
    if (view) this.rendered.set(t.id, { ...view, phase, removeAt: this.now + POP_MS })
    this.invalidate()
  }

  clearTargets() {
    for (const t of [...this.targets]) this.removeTarget(t, 'gone')
  }

  hit(t, input) {
    const s = this.s
    if (!t || t.dead || s.mode !== 'playing') return
    const p = this.targetPx(t)
    this.removeTarget(t)
    if (input in this.inputs) this.inputs[input]++

    if (t.type === 'coal') {
      s.combo = 0
      s.time = Math.max(0, s.time - 3)
      s.score = Math.max(0, s.score - 25)
      this.sound?.coal()
      this.shake()
      this.fx?.burst(p.x, p.y, 26, { colors: COAL_COLORS, speed: 280 })
      this.floatText(p.x, p.y, '−3 s  −25', '#ff6b6b', 28)
      this.bump('score')
      return
    }

    if (t.type === 'santa') {
      s.combo += 3
      s.maxCombo = Math.max(s.maxCombo, s.combo)
      const pts = 100 * multiplierFor(s.combo)
      s.score += pts
      s.time += 5
      s.magic = Math.min(100, s.magic + 25)
      this.sound?.gold()
      this.flash()
      this.showBig('¡+5 segundos!')
      this.fx?.burst(p.x, p.y, 70, { speed: 460, life: 1.3, kind: 'emoji', emoji: ['🎁', '⭐', '🔔', '❄️'] })
      this.fx?.burst(p.x, p.y, 50, { speed: 420 })
      this.floatText(p.x, p.y, `+${pts}`, '#ffd45c', 38)
      this.bump('score')
      return
    }

    const before = multiplierFor(s.combo)
    s.combo++
    s.maxCombo = Math.max(s.maxCombo, s.combo)
    const gold = t.type === 'gold'
    const mult = multiplierFor(s.combo)
    const pts = (gold ? 50 : 10) * mult
    s.score += pts
    s.hits++
    s.magic = Math.min(100, s.magic + (gold ? 20 : 7))
    if (gold) {
      s.time += 3
      this.sound?.gold()
    } else {
      this.sound?.pop(s.combo)
    }
    this.fx?.burst(p.x, p.y, gold ? 44 : 20, { colors: gold ? GOLD_COLORS : CONFETTI, speed: gold ? 380 : 300 })
    this.floatText(p.x, p.y, `+${pts}${gold ? '  +3s' : ''}`, gold ? '#ffd45c' : '#fff', gold ? 32 : 26)

    s.msgIdx = (s.msgIdx + 1) % this.messages.length
    s.lastMsg = this.messages[s.msgIdx]
    this.showToast(s.lastMsg)
    if (mult > before) {
      this.showBig(`¡COMBO x${mult}!`)
      this.sound?.level()
    }

    const level = Math.min(MAX_LEVEL, 1 + Math.floor(s.hits / HITS_PER_LEVEL))
    if (level > s.level) {
      s.level = level
      s.time += 2
      this.showBig(`¡NIVEL ${level}!`)
      this.sound?.level()
      this.fx?.burst(this.width / 2, this.height / 2, 40, { speed: 420 })
      this.bump('level')
    }
    this.bump('score')
  }

  expire(t) {
    this.removeTarget(t, 'gone')
    if (t.type === 'coal') return // carbón esquivado: sin castigo
    if (this.s.combo > 0) {
      this.sound?.miss()
      const p = this.targetPx(t)
      this.floatText(p.x, p.y, '¡Se escapó!', '#ffb4b4', 18)
    }
    this.s.combo = 0
    this.invalidate()
  }

  castMagic() {
    const s = this.s
    if (s.mode !== 'playing' || s.magic < 100) return
    s.magic = 0
    this.sound?.magic()
    this.flash()
    this.showBig('¡LLUVIA MÁGICA!')
    for (const t of [...this.targets]) {
      if (t.type === 'coal') {
        const p = this.targetPx(t)
        this.fx?.burst(p.x, p.y, 14, { colors: ['#fff', '#cfe8ff'] })
        this.removeTarget(t, 'gone')
      } else {
        this.hit(t, 'magic')
      }
    }
    s.time += 2
    this.fx?.burst(this.width / 2, -10, 90, {
      speed: 120, grav: 380, life: 2.4, kind: 'emoji', emoji: ['🎁', '⭐', '🎄', '🔔', '❄️', '🍬'],
    })
    for (let i = 0; i < 4; i++) {
      this.later(i * 160, () =>
        this.fx?.burst(rand(this.width * 0.15, this.width * 0.85), rand(this.height * 0.2, this.height * 0.5), 40, { speed: 380 }),
      )
    }
    this.status = '✨ ¡Lluvia mágica lanzada!'
    this.invalidate()
  }

  /* ------------------------------------------------------------------ */
  /* Efectos de interfaz                                                 */
  /* ------------------------------------------------------------------ */

  floatText(x, y, text, color = '#fff', size = 26) {
    this.floats = [...this.floats, { id: this.nextId++, x, y, text, color, size, until: this.now + FLOAT_MS }]
    this.invalidate()
  }

  showBig(text) {
    this.big = { id: this.nextId++, text }
    this.invalidate()
  }

  showToast(message) {
    this.toast = { message, visible: true, until: this.now + TOAST_MS }
    this.invalidate()
  }

  flash() {
    this.flashes = [...this.flashes, { id: this.nextId++, until: this.now + FLASH_MS }]
    this.invalidate()
  }

  shake() {
    this.board?.animate?.(SHAKE_KEYFRAMES, { duration: 450 })
  }

  bump(stat) {
    this.bumps = { ...this.bumps, [stat]: this.bumps[stat] + 1 }
    this.invalidate()
  }

  renderPointer() {
    const el = this.pointerEl
    if (!el) return
    const c = this.cursor
    if (!c.visible) {
      el.style.display = 'none'
      return
    }
    el.style.display = 'block'
    el.style.left = `${c.x}px`
    el.style.top = `${c.y}px`
    el.classList.toggle('pinching', c.pinch)
    if (Math.hypot(c.x - this.lastSparkle.x, c.y - this.lastSparkle.y) > 5) {
      this.fx?.sparkle(c.x, c.y)
      this.lastSparkle = { x: c.x, y: c.y }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Entrada: mouse / táctil                                             */
  /* ------------------------------------------------------------------ */

  pointerDown(x, y, pointerType) {
    this.sound?.ensure()
    if (this.s.mode !== 'playing') return
    const t = this.findTarget(x, y, 62)
    if (t) this.hit(t, pointerType === 'touch' ? 'touch' : 'mouse')
    else this.fx?.burst(x, y, 5, { colors: ['#ffffff'], speed: 90, life: 0.35, kind: 'spark' })
  }

  pointerMove(x, y, pointerType) {
    if (this.hand.visible || pointerType === 'touch') return
    this.cursor.x = x
    this.cursor.y = y
    this.cursor.visible = true
  }

  pointerLeave() {
    if (!this.hand.visible) this.cursor.visible = false
  }

  /* ------------------------------------------------------------------ */
  /* Entrada: mano frente a la cámara                                    */
  /* ------------------------------------------------------------------ */

  pollHand() {
    if (!this.tracker) return
    const landmarks = this.tracker.detect()
    if (landmarks === undefined) return
    if (landmarks) this.processHand(landmarks)
    else this.lostHand()
  }

  processHand(lm) {
    const hand = this.hand
    const tip = lm[8]
    const nx = clamp((tip.x - 0.08) / 0.84, 0, 1)
    const ny = clamp((tip.y - 0.08) / 0.84, 0, 1)
    const tx = (1 - nx) * this.width // la cámara está en espejo
    const ty = ny * this.height
    if (!hand.visible) {
      hand.x = tx
      hand.y = ty
    } else {
      hand.x += (tx - hand.x) * 0.55
      hand.y += (ty - hand.y) * 0.55
    }
    hand.visible = true
    this.cursor.x = hand.x
    this.cursor.y = hand.y
    this.cursor.visible = true

    const size = dist(lm[0], lm[9]) || 0.1
    const ratio = dist(lm[4], lm[8]) / size
    const pinching = hand.pinching ? ratio < 0.42 : ratio < 0.3
    const pinchStart = pinching && !hand.pinching
    hand.pinching = pinching
    this.cursor.pinch = pinching

    const index = extended(lm, 8, 6)
    const middle = extended(lm, 12, 10)
    const ring = extended(lm, 16, 14)
    const pinky = extended(lm, 20, 18)
    const openPalm = index && middle && ring && pinky && !pinching
    const fist = !index && !middle && !ring && !pinky
    const now = this.now
    const s = this.s

    if (s.mode === 'playing') {
      // Pasar el dedo por una huella la atrapa; pellizcar amplía el alcance.
      const t = this.findTarget(hand.x, hand.y, pinching ? 80 : 46)
      if (t) this.hit(t, 'camera')
      if (openPalm && !hand.palmWas && now - hand.lastGesture > 800) {
        this.castMagic()
        hand.lastGesture = now
      }
    } else if (s.mode === 'menu' || s.mode === 'over') {
      if (pinchStart) this.pressOverlayButton(hand.x, hand.y)
      if (fist && !hand.fistWas && now - hand.lastGesture > 900 && now - s.overAt > 1500) {
        hand.lastGesture = now
        this.start()
      }
    }
    hand.palmWas = openPalm
    hand.fistWas = fist
  }

  lostHand() {
    const hand = this.hand
    if (!hand.visible) return
    hand.visible = false
    hand.pinching = false
    hand.palmWas = false
    hand.fistWas = false
    this.cursor.visible = false
    this.cursor.pinch = false
  }

  /** Pellizcar sobre un botón de las pantallas de inicio/final equivale a hacer clic en él. */
  pressOverlayButton(x, y) {
    const board = this.board
    if (!board) return
    const rect = board.getBoundingClientRect()
    const cx = rect.left + board.clientLeft + x
    const cy = rect.top + board.clientTop + y
    let closest = null
    let closestDistance = Infinity
    for (const button of board.querySelectorAll('.overlay button:not(:disabled)')) {
      const b = button.getBoundingClientRect()
      if (cx > b.left - 20 && cx < b.right + 20 && cy > b.top - 20 && cy < b.bottom + 20) {
        const d = Math.hypot(cx - (b.left + b.right) / 2, cy - (b.top + b.bottom) / 2)
        if (d < closestDistance) {
          closest = button
          closestDistance = d
        }
      }
    }
    closest?.click()
  }
}
