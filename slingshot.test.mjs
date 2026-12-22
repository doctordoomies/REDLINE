import test from 'node:test'
import assert from 'node:assert/strict'
import {
  slingshot,
  slingStep,
  slingPrize,
  fullDraft,
  minCharge,
  pullWindow,
} from './slingshot.js'
import { chassis, drive } from './drive.js'
import { Rewards, contracts } from './rewards.js'
import { Run } from './race.js'
import { stats, cars, carIds, categories } from './cars.js'

const dt = 1 / 120
const idle = { x: 0, brake: false, boost: false, hit: 0, surging: false }
function draft(s, car, seconds, extra = {}) {
  let fired = 0
  for (let i = 0; i < Math.round(seconds * 120); i++)
    fired ||= slingStep(s, dt, { ...idle, leader: car, ...extra })
  return fired
}
function pullOut(s, car, x = 2, extra = {}) {
  return slingStep(s, dt, { ...idle, leader: null, x, ...extra })
}

test('a full draft released by pulling out fires once at full power', () => {
  const s = slingshot(),
    car = { x: 0, z: 14 }
  assert.equal(draft(s, car, fullDraft + 0.2), 0)
  assert.equal(s.charge, 1)
  // Drifting toward the edge of the lane is not yet clear of the leader.
  assert.equal(pullOut(s, car, 1.6), 0)
  assert.equal(pullOut(s, car, 1.95), 1)
  assert.equal(s.charge, 0)
  assert.equal(s.leader, null)
  assert.equal(pullOut(s, car, 4), 0)
})

test('brake, nitro or an impact discards the charge', () => {
  for (const cancel of [{ brake: true }, { boost: true }, { hit: 1 }]) {
    const s = slingshot(),
      car = { x: 0, z: 14 }
    draft(s, car, 1)
    slingStep(s, dt, { ...idle, leader: null, ...cancel })
    assert.equal(s.charge, 0)
    assert.equal(pullOut(s, car, 3), 0)
  }
})

test('a short draft, a late pull-out or a passed leader does not fire', () => {
  const car = { x: 0, z: 14 }
  let s = slingshot()
  draft(s, car, minCharge * fullDraft * 0.8)
  assert.equal(pullOut(s, car, 3), 0)

  s = slingshot()
  draft(s, car, 1)
  for (let i = 0; i < (pullWindow + 0.05) * 120; i++) pullOut(s, car, 0.5)
  assert.equal(s.leader, null)
  assert.equal(pullOut(s, car, 3), 0)

  s = slingshot()
  draft(s, car, 1)
  car.z = -1
  assert.equal(pullOut(s, car, 3), 0)
})

test('switching cars restarts the charge and nothing charges during a surge', () => {
  const s = slingshot(),
    a = { x: 0, z: 14 },
    b = { x: 0, z: 20 }
  draft(s, a, 1)
  draft(s, b, 0.02)
  assert.ok(s.charge < 0.1)
  const t = slingshot()
  draft(t, a, 1, { surging: true })
  assert.equal(t.charge, 0)
})

test('prizes scale with charge from 100 to 200 credits', () => {
  assert.equal(slingPrize(minCharge), 100)
  assert.equal(slingPrize(0.5), 125)
  assert.equal(slingPrize(1), 200)
})

function cruise(tune, seconds, state = chassis(), v = 0, brake = false) {
  for (let i = 0; i < seconds * 120; i++)
    v = drive(state, tune, v, 0, 0, 0, 0, brake, false, false, dt).v
  return v
}

test('a surge passes the cruise cap, stays under nitro top speed and bleeds off', () => {
  const tune = stats('m4', {}),
    state = chassis()
  const cap = cruise(tune, 30, state)
  state.sling = 1.4
  state.slingPower = 1
  let peak = cap,
    v = cap
  for (let i = 0; i < 1.4 * 120; i++) {
    v = drive(state, tune, v, 0, 0, 0, 0, false, false, false, dt).v
    peak = Math.max(peak, v)
  }
  assert.ok(peak > cap + 3, 'surge gains speed')
  assert.ok(peak <= cap + 8 + 1e-9)
  assert.ok(peak < tune.top)
  assert.equal(state.sling, 0)
  assert.ok(Math.abs(cruise(tune, 4, state, v) - cap) < 1e-6)
})

test('braking ends a surge and an idle chassis matches the stock car', () => {
  const tune = stats('m4', {})
  const state = chassis()
  state.sling = 1.4
  state.slingPower = 1
  drive(state, tune, 40, 0, 0, 0, 0, true, false, false, dt)
  assert.equal(state.sling, 0)
  const a = chassis(),
    b = chassis()
  b.slingPower = 1
  assert.equal(cruise(tune, 8, a), cruise(tune, 8, b))
})

test('three full slingshots pay the goal once and the ledger adds up', () => {
  const index = contracts.findIndex((c) => c.label === 'Slingshot')
  assert.ok(index >= 0)
  const r = new Rewards(),
    run = new Run()
  run.slingshot(0.5)
  run.slingshot(1)
  run.slingshot(1)
  assert.equal(r.advance(100, run), 125 + 400)
  assert.equal(r.complete & (1 << index), 0)
  run.slingshot(1)
  assert.equal(r.advance(100, run), 200 + contracts[index].bonus)
  assert.equal(r.unlocked, 1 << index)
  assert.equal(run.slings, 4)
  assert.equal(
    r.total,
    r.distance + r.passes + r.rings + r.slings + r.bonus + r.finish,
  )
})

test('a full charge at cruise leaves time to react and pull out', () => {
  // Stock cars get a 0.1 s reaction window against any traffic. Every
  // build keeps 0.05 s against average and fast traffic, and a full charge
  // stays within reach behind the slowest cars. Top engines close so fast
  // that the whole draft lasts under half a second: they need anticipation.
  let stock = Infinity,
    worst = Infinity,
    slowest = Infinity
  for (const id of carIds) {
    const builds = [{}],
      top = {}
    for (const c of categories) {
      const n = cars[id].catalog[c].length
      top[c] = n - 1
      for (let k = 1; k < n; k++) builds.push({ [c]: k })
    }
    builds.push(top)
    for (const build of builds) {
      const tune = stats(id, build)
      const settle = chassis()
      let cruise = 0
      for (let i = 0; i < 40 * 120; i++)
        cruise = drive(settle, tune, cruise, 0, 0, 0, 0, 0, false, false, dt).v
      for (const traffic of [18, 26, 35]) {
        // Draft from 32 m back until the charge is full, then steer away.
        const s = slingshot(),
          car = { x: 0, z: 32, v: traffic },
          state = chassis()
        let v = cruise,
          vx = 0,
          x = 0
        while (s.charge < 1) {
          slingStep(s, dt, { ...idle, leader: car, speed: v })
          v = drive(state, tune, v, 0, 0, 0, 0, false, false, true, dt).v
          car.z -= (v - traffic) * dt
        }
        let pull = 0
        while (x < 1.92) {
          ;({ v, vx, x } = drive(state, tune, v, vx, x, 0, 1, 0, 0, 0, dt))
          car.z -= (v - traffic) * dt
          pull += dt
        }
        // Spare time at the closing speed once the pull-out has cleared.
        const spare = (car.z - 4.48) / (v - traffic)
        if (build === builds[0]) stock = Math.min(stock, spare)
        if (traffic === 18) slowest = Math.min(slowest, spare)
        else worst = Math.min(worst, spare)
      }
    }
  }
  assert.ok(stock > 0.1, 'stock reaction margin ' + stock.toFixed(3) + ' s')
  assert.ok(worst > 0.05, 'worst reaction margin ' + worst.toFixed(3) + ' s')
  assert.ok(slowest > 0, 'slow traffic margin ' + slowest.toFixed(3) + ' s')
})
