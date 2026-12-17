import test from 'node:test'
import assert from 'node:assert/strict'
import {
  chassis,
  drive,
  curvature,
  horizon,
  setGrid,
  trafficStep,
} from './drive.js'
const dt = 1 / 120
const stock = { Engine: 0, Aero: 0, Stance: 0, Nitro: 0, top: 81 }
function simulate(
  seconds,
  tune = stock,
  turn = 0,
  brake = false,
  boost = false,
  start = 0,
) {
  const state = chassis()
  let v = start,
    vx = 0,
    x = 0,
    d = 0
  for (let i = 0; i < seconds * 120; i++) {
    ;({ v, vx, x } = drive(
      state,
      tune,
      v,
      vx,
      x,
      d,
      turn,
      brake,
      boost,
      false,
      dt,
    ))
    d += dt * v
  }
  return { x, v, vx, d, state }
}
test('launch, top speed and stopping distance react to the selected setup', () => {
  assert.ok(simulate(1, { ...stock, Engine: 2, top: 85 }).v > simulate(1).v)
  assert.ok(
    simulate(15, { ...stock, Engine: 1, top: 91 }).v > simulate(15).v + 6,
  )
  assert.equal(simulate(6, stock, 0, false, true).v, 81)
  assert.ok(simulate(3, stock, 0, true, false, 60).v === 0)
  assert.ok(simulate(3, stock, 0, true, false, 60).d < 61)
  assert.equal(simulate(2, stock, 1, true, false, 0).x, 0)
})
test('stable steering, grip and wall response', () => {
  let a = simulate(0.3, stock, 1, false, false, 45)
  assert.ok(a.x > 1 && a.x < 4)
  assert.ok(simulate(0.3, { ...stock, Stance: 1 }, 1, false, false, 45).x > a.x)
  assert.ok(simulate(1, stock, -1, false, false, 60).x >= -8.64)
  assert.ok(
    simulate(2, { ...stock, Stance: 2 }, 1, false, false, 60).v >
      simulate(2, stock, 1, false, false, 60).v,
  )
})
test('rendered road curvature agrees with physics at every sector', () => {
  for (let d = 0; d < 5000; d += 10) {
    assert.ok(Math.abs(horizon(d, 0)) < 1e-10)
    assert.ok(Math.abs(horizon(d, 1) + horizon(d, -1) - curvature(d)) < 1e-7)
  }
})
test('signalled merges reserve space and moving traffic maintains clearance', () => {
  let signals = 0,
    moves = 0,
    brakes = 0,
    seed = 981
  let random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const cars = Array.from({ length: 16 }, () => ({}))
  for (let v of [0, 24, 43, 62, 81, 96, 120]) {
    setGrid(cars)
    for (let i = 0; i < 120 * 120; i++) {
      trafficStep(cars, dt, v, Math.sin(i / 120) * 8, random)
      for (const [j, a] of cars.entries()) {
        assert.ok(Math.abs(a.x) <= 8 && Number.isFinite(a.z) && a.z <= 410)
        if (a.warning > 0) {
          assert.equal(a.x, a.lane)
          signals++
        }
        if (a.move > 0) {
          assert.ok(a.signal !== 0)
          moves++
        }
        if (a.braking) brakes++
        if (i % 6 === 0)
          for (let k = 0; k < j; k++) {
            const b = cars[k]
            assert.ok(
              Math.abs(a.x - b.x) > 2 || Math.abs(a.z - b.z) > 4.9,
              'overlap ' + JSON.stringify({ v, i, a, b }),
            )
          }
      }
    }
  }
  assert.ok(signals > 0 && moves > 0 && brakes > 0)
})

import { chunkIndex } from './drive.js'
test('guardrails and tunnel sections stay continuous ahead of the camera', () => {
  for (let d = 0; d <= 5000; d++) {
    const p = Array.from(
      { length: 10 },
      (_, i) => chunkIndex(d, i) * 32 - d,
    ).sort((a, b) => a - b)
    assert.ok(p[0] - 16 <= -10 && p[9] + 16 >= 250)
    for (let j = 1; j < p.length; j++) assert.equal(p[j] - p[j - 1], 32)
  }
})

test('a driver cancels an announced pass if the player closes on the target lane', () => {
  const cars = Array.from({ length: 16 }, () => ({}))
  setGrid(cars)
  cars.splice(2)
  const [passing, lead] = cars
  Object.assign(passing, {
    z: 88,
    lane: 0,
    x: 0,
    target: 0,
    cruise: 30,
    v: 30,
    wait: 0,
  })
  Object.assign(lead, { z: 118, lane: 0, x: 0, target: 0, cruise: 20, v: 20 })
  trafficStep(cars, dt, 30, 0, () => 0.9)
  assert.equal(passing.signal, 1)
  for (let i = 0; i < 127; i++) trafficStep(cars, dt, 65, 4, () => 0.5)
  assert.equal(passing.x, 0)
  assert.equal(passing.target, 0)
  assert.equal(passing.signal, 0)
})

test('numeric garage stats override slot defaults in the expected direction', () => {
  const stopping = (tune) => simulate(3, tune, 0, true, false, 60).d
  assert.ok(stopping({ ...stock, brake: 38 }) < stopping(stock) - 5)
  // Explicit values equal to the slot defaults leave the car unchanged.
  const explicit = { ...stock, induction: 0, handling: 1, grip: 1, aero: 0 }
  assert.deepEqual(simulate(4, explicit, 1), simulate(4, stock, 1))
  const swerve = (tune) => simulate(0.3, tune, 1, false, false, 45).x
  assert.ok(swerve({ ...stock, grip: 1.12 }) > swerve(stock))
  assert.ok(simulate(3, { ...stock, torque: 2 }).v > simulate(3).v)
  assert.ok(
    simulate(3, { ...stock, induction: 1, top: 91, power: 1.2 }, 0, false, false, 30).v >
      simulate(3, { ...stock, Engine: 1, top: 91 }, 0, false, false, 30).v,
  )
})
