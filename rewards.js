// All awards are cumulative for one run. A physics tick pays only the
// difference, even if a pass, a ring and a distance gate coincide.
export const contracts = [
  {
    label: 'Clean line',
    description: 'Drive 1,000 m between traffic impacts',
    target: 1000,
    unit: ' m',
    bonus: 600,
  },
  {
    label: 'Ring hunter',
    description: 'Collect four nitro rings',
    target: 4,
    unit: '',
    bonus: 800,
  },
  {
    label: 'Thread the needle',
    description: 'Chain three close passes within 5 s of each other',
    target: 3,
    unit: '×',
    bonus: 1000,
  },
  {
    label: 'Slingshot',
    description: 'Pull out of a fully charged slipstream three times',
    target: 3,
    unit: '',
    bonus: 900,
  },
]
export class Rewards {
  distance = 0
  rings = 0
  passes = 0
  slings = 0
  finish = 0
  bonus = 0
  total = 0
  hits = 0
  lastHit = 0
  progress = [0, 0, 0, 0]
  complete = 0
  unlocked = 0
  advance(d, run) {
    this.unlocked = 0
    if (run.hits !== this.hits) {
      this.hits = run.hits
      this.lastHit = d
    }
    const p = this.progress
    // Retain the best clean stretch even when a new attempt starts.
    p[0] = Math.max(p[0], Math.floor(d - this.lastHit))
    p[1] = run.rings
    p[2] = run.maxCombo
    p[3] = run.fullSlings
    for (let i = 0; i < contracts.length; i++) {
      const bit = 1 << i
      if (!(this.complete & bit) && p[i] >= contracts[i].target) {
        this.complete |= bit
        this.unlocked |= bit
        this.bonus += contracts[i].bonus
      }
    }
    this.distance = Math.min(20, Math.floor(d / 250)) * 150
    this.rings = run.rings * 125
    this.passes = run.passCredits
    this.slings = run.slingCredits
    this.finish = d >= 5000 ? 2000 : 0
    const previous = this.total
    this.total =
      this.distance +
      this.rings +
      this.passes +
      this.slings +
      this.bonus +
      this.finish
    return this.total - previous
  }
}
