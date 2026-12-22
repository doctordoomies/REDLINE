// Adaptive render resolution. The median frame time of each short window
// decides, so shader compiles and single hitches are ignored. Resolution
// steps down while the game runs below 45 fps. If even the lowest step stays
// slow, the sharpest step that ran about as fast is kept, because pixels are
// not the limit there (a 30 Hz power-saving cap or a busy CPU). The search
// only starts again if frames get clearly slower.
export const slowFrame = 1 / 45
const windowTime = 1.25,
  windowFrames = 8,
  step = 0.8,
  floor = 0.68,
  ceiling = 1.65

export class Quality {
  scale = 1
  #frames = []
  #elapsed = 0
  #tried = []
  #settled = 0

  // The base follows the current screen, so a resize or rotation keeps scale.
  ratio(density) {
    const base = Math.min(density, ceiling)
    return Math.max(Math.min(base, floor), base * this.scale)
  }
  // Drop a partial window, for example when a race starts or resumes.
  restart() {
    this.#frames.length = this.#elapsed = 0
  }
  // Returns true when the caller must apply a new resolution.
  sample(dt, density) {
    this.#frames.push(dt)
    this.#elapsed += dt
    if (this.#elapsed < windowTime || this.#frames.length < windowFrames)
      return false
    const sorted = this.#frames.sort((a, b) => a - b)
    const typical = sorted[sorted.length >> 1]
    this.restart()
    if (typical <= slowFrame) {
      this.#tried = []
      return false
    }
    if (typical <= this.#settled * 1.25) return false
    this.#settled = 0
    this.#tried.push({ typical, scale: this.scale })
    if (this.ratio(density) > Math.min(density, floor)) {
      this.scale *= step
      return true
    }
    const { scale } = this
    // Steps are stored from sharpest to softest.
    this.scale = this.#tried.find((t) => t.typical <= typical * 1.1).scale
    this.#settled = typical
    this.#tried = []
    return this.scale !== scale
  }
}
