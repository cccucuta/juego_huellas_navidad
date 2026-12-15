/** Capa de efectos en <canvas>: nieve de fondo, confeti, chispas y lluvia de emojis. */

export const CONFETTI = ['#ff4d5e', '#ffd45c', '#3ddc97', '#6ec6ff', '#ffffff', '#ff9ad5']
const MAX_PARTICLES = 650
const FLAKES = 70

const rand = (a, b) => a + Math.random() * (b - a)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const pick = (list) => list[(Math.random() * list.length) | 0]

export class FxLayer {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.width = 0
    this.height = 0
    this.parts = []
    this.flakes = Array.from({ length: FLAKES }, () => ({
      x: Math.random(), y: Math.random(), r: rand(1.2, 3.4), s: rand(18, 48), d: Math.random() * 6,
    }))
  }

  resize(width, height) {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    this.width = width
    this.height = height
    this.canvas.width = Math.round(width * dpr)
    this.canvas.height = Math.round(height * dpr)
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
  }

  burst(x, y, n, { speed = 300, grav = 520, life = 0.9, colors = CONFETTI, kind = 'conf', emoji = null } = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const v = rand(0.25, 1) * speed
      this.parts.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.35,
        grav,
        life: life * rand(0.6, 1.2),
        max: life * 1.2,
        rot: Math.random() * 6,
        vr: rand(-9, 9),
        size: kind === 'emoji' ? rand(20, 34) : rand(6, 12),
        color: pick(colors),
        kind,
        ch: emoji ? pick(emoji) : '',
      })
    }
    if (this.parts.length > MAX_PARTICLES) this.parts.splice(0, this.parts.length - MAX_PARTICLES)
  }

  sparkle(x, y) {
    this.parts.push({
      x: x + rand(-6, 6), y: y + rand(-6, 6), vx: rand(-30, 30), vy: rand(-30, 30), grav: 40,
      life: 0.5, max: 0.5, rot: 0, vr: 0, size: rand(2, 5), color: '#ffe9a0', kind: 'spark', ch: '',
    })
  }

  step(dt, now) {
    const { ctx, width: W, height: H } = this
    if (!ctx || !W || !H) return
    ctx.clearRect(0, 0, W, H)

    // Nieve ambiente
    ctx.fillStyle = 'rgba(255,255,255,.8)'
    for (const f of this.flakes) {
      f.y += (f.s * dt) / H
      f.x += (Math.sin(now / 900 + f.d) * 12 * dt) / W
      if (f.y > 1.02) {
        f.y = -0.02
        f.x = Math.random()
      }
      ctx.beginPath()
      ctx.arc(f.x * W, f.y * H, f.r, 0, 6.3)
      ctx.fill()
    }

    // Partículas
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]
      p.life -= dt
      if (p.life <= 0) {
        this.parts.splice(i, 1)
        continue
      }
      p.vy += p.grav * dt
      p.vx *= 1 - 0.6 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt

      ctx.save()
      ctx.globalAlpha = clamp((p.life / p.max) * 1.4, 0, 1)
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      if (p.kind === 'emoji') {
        ctx.font = `${p.size}px serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(p.ch, 0, 0)
      } else if (p.kind === 'spark') {
        ctx.fillStyle = p.color
        ctx.shadowColor = '#ffd45c'
        ctx.shadowBlur = 8
        ctx.beginPath()
        ctx.arc(0, 0, p.size, 0, 6.3)
        ctx.fill()
      } else {
        ctx.fillStyle = p.color
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2)
      }
      ctx.restore()
    }
  }
}
