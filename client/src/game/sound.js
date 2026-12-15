/** Efectos de sonido sintetizados con WebAudio (sin archivos de audio). */

const PENTA = [523.25, 587.33, 659.25, 783.99, 880]

export class Sound {
  constructor(enabled = true) {
    this.enabled = enabled
    this.ctx = null
  }

  /** Crea o reanuda el AudioContext. Debe llamarse tras un gesto del usuario (clic, toque, tecla). */
  ensure() {
    if (!this.ctx) {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!AudioContextClass) return
      try {
        this.ctx = new AudioContextClass()
      } catch {
        return
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {})
  }

  setEnabled(enabled) {
    this.enabled = enabled
    this.ensure()
  }

  tone(freq, dur = 0.12, type = 'sine', vol = 0.14, delay = 0, slide = 0) {
    const ctx = this.ctx
    if (!this.enabled || !ctx) return
    const t = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur)
    gain.gain.setValueAtTime(vol, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur)
    osc.connect(gain).connect(ctx.destination)
    osc.start(t)
    osc.stop(t + dur + 0.03)
  }

  pop(combo) {
    const f = PENTA[combo % 5] * (1 + Math.min(2, Math.floor(combo / 5)) * 0.5)
    this.tone(f, 0.16, 'triangle', 0.16)
    this.tone(f * 2, 0.08, 'sine', 0.05, 0.02)
  }

  gold() {
    ;[783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.15, i * 0.07))
  }

  coal() {
    this.tone(130, 0.4, 'sawtooth', 0.2, 0, -80)
    this.tone(70, 0.45, 'square', 0.12, 0.02, -30)
  }

  level() {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.15, i * 0.09))
  }

  magic() {
    this.tone(280, 0.7, 'sine', 0.2, 0, 1700)
    ;[1046, 1318, 1568, 2093].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.1, 0.25 + i * 0.08))
  }

  tick() {
    this.tone(880, 0.09, 'square', 0.07)
  }

  go() {
    this.tone(1318, 0.4, 'triangle', 0.16)
    this.tone(1976, 0.4, 'sine', 0.08, 0.02)
  }

  miss() {
    this.tone(240, 0.15, 'triangle', 0.07, 0, -90)
  }

  santa() {
    ;[659, 784, 988, 1318, 988, 1318].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.14, i * 0.07))
  }

  over() {
    ;[784, 659, 523, 392].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.15, i * 0.16))
  }
}
