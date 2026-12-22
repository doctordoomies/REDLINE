// A five-metre sample interval keeps a complete ghost under 25 KB.
export const sectors = [
  'Sunrise Strip',
  'Neon Tunnel',
  'Harbor Bridge',
  'Midnight Mile',
  'Final Sprint',
]
import { slingPrize, full } from './slingshot.js?v=12'
const key = 'redlineReplay1'
export class Run {
  constructor() {
    this.trace = [[0, 0]]
    this.rings = 0
    this.passCredits = 0
    this.slings = this.fullSlings = this.slingCredits = 0
    this.cursor = 1
    this.combo =
      this.maxCombo =
      this.comboLeft =
      this.hits =
      this.passes =
      this.peak =
        0
    this.drafting = false
    try {
      const saved = JSON.parse(localStorage.getItem(key))
      if (
        saved?.length === 1001 &&
        saved.every(
          (p, i) =>
            Array.isArray(p) &&
            Number.isFinite(p[0]) &&
            Number.isFinite(p[1]) &&
            (!i || p[0] > saved[i - 1][0]),
        )
      )
        this.ghost = saved
    } catch {}
  }
  sample(d0, d, x0, x, t, dt, speed) {
    this.peak = Math.max(this.peak, speed)
    this.comboLeft = Math.max(0, this.comboLeft - dt)
    if (!this.comboLeft) this.combo = 0
    while (this.trace.length <= 1000 && this.trace.length * 5 <= d) {
      const f = (this.trace.length * 5 - d0) / (d - d0)
      this.trace.push([
        Math.round((t - dt + dt * f) * 1000),
        Math.round(100 * (x0 + (x - x0) * f)),
      ])
    }
  }
  pass() {
    this.passes++
    this.combo = Math.min(5, this.combo + 1)
    this.maxCombo = Math.max(this.maxCombo, this.combo)
    this.comboLeft = 5
    const prize = 100 * this.combo
    this.passCredits += prize
    return prize
  }
  slingshot(power) {
    this.slings++
    if (full(power)) this.fullSlings++
    const prize = slingPrize(power)
    this.slingCredits += prize
    return prize
  }
  impact() {
    this.hits++
    this.combo = this.comboLeft = 0
  }
  replay(t) {
    const g = this.ghost,
      ms = t * 1000
    if (!g || ms >= g[1000][0]) return null
    while (this.cursor < 1000 && g[this.cursor][0] < ms) this.cursor++
    const [a, x] = g[this.cursor - 1],
      [b, y] = g[this.cursor],
      f = (ms - a) / (b - a)
    return { distance: 5 * (this.cursor - 1 + f), x: (x + (y - x) * f) / 100 }
  }
  delta(d, t) {
    if (!this.ghost) return null
    const n = Math.min(999, Math.floor(d / 5)),
      f = d / 5 - n
    return t - (this.ghost[n][0] * (1 - f) + this.ghost[n + 1][0] * f) / 1000
  }
  finish() {
    if (!this.ghost || this.ghost[1000][0] > this.trace[1000][0]) {
      try {
        localStorage.setItem(key, JSON.stringify(this.trace))
      } catch {}
    }
    return this.trace[1000][0] / 1000
  }
}
