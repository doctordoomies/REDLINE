import test from 'node:test'
import assert from 'node:assert/strict'
import { hourAt, peakBonus, skyLight, sunsetPower, clockText } from './cycle.js'
import { chassis, drive } from './drive.js'
import { readParts } from './models.js'
import { readFileSync } from 'node:fs'

test('a lap advances exactly 24 hours, from sunrise through midnight and back', () => {
  const cycle = [0, 2000, 2500, 3000, 3800, 4000, 5000].map((m) =>
    clockText(hourAt(m)),
  )
  assert.deepEqual(cycle, [
    '06:00',
    '17:00',
    '18:30',
    '20:00',
    '00:00',
    '01:00',
    '06:00',
  ])
  let total = 0
  for (let d = 1; d <= 5000; d++) {
    const time = hourAt(d)
    const increment = (time - hourAt(d - 1) + 24) % 24
    assert.ok(increment > 0 && increment < 0.006)
    total += increment
    const { day, night, power } = skyLight(time)
    assert.ok(
      day >= 0 &&
        day <= 1 &&
        night >= 0 &&
        night <= 1 &&
        power >= 0 &&
        power <= 1,
    )
    assert.equal(power > 0, d > 2000 && d < 3000)
  }
  assert.ok(Math.abs(total - 24) < 1e-7)
  assert.equal(skyLight(1).night, 1)
  assert.equal(skyLight(12).day, 1)
  assert.equal(sunsetPower(18.5), 1)
  assert.equal(peakBonus, 0.25)
})
test('sunset accelerates the car, stacks with nitro, and preserves brake strength', () => {
  for (let tune of [
    { top: 81, Engine: 0, Stance: 0, Aero: 0, Nitro: 0 },
    { top: 96, Engine: 1, Stance: 1, Aero: 1, Nitro: 2 },
  ]) {
    const tick = (d, v, brake = false, boost = false) =>
      drive(chassis(), tune, v, 0, 0, d, 0, brake, boost, false, 1 / 120)
    const normal = tune.Engine ? 72 : 62
    for (const d of [0, 1000, 1800, 3000, 4000, 4999]) {
      assert.equal(tick(d, normal).v, normal)
      assert.equal(tick(d, tune.top, false, true).v, tune.top)
    }
    assert.ok(tick(2500, normal).v > normal)
    assert.equal(tick(2500, normal * 1.25).v, normal * 1.25)
    assert.equal(tick(2500, tune.top * 1.25, false, true).v, tune.top * 1.25)
    assert.equal(tick(2500, 0, true).v, 0)
    const delta = tick(2500, 46, true).v - tick(2500, 46, true, true).v
    assert.equal(delta, 0)
    assert.ok(tick(2500, 46, true).v < 46)
    // Same curvature one wavelength later, beyond the bridge.
    assert.ok(
      Math.abs(
        tick(2500, 46, true).v - tick(2500 + 250 * Math.PI, 46, true).v,
      ) < 1e-8,
    )
  }
})
test('the complete Sculta export is manifold with finite positions and normals', () => {
  const b = readFileSync(new URL('./redline.glb', import.meta.url))
  const model = readParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
  const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  assert.equal(json.nodes.length, 24)
  for (const node of json.nodes) {
    const { watertight, non_manifold_edges, tris } = node.extras.sculta
    assert.ok(watertight)
    assert.equal(non_manifold_edges, 0)
    const g = model(node.name)
    assert.equal(g.attributes.position.count, 3 * tris)
    for (const name of ['position', 'normal'])
      assert.ok(g.attributes[name].array.every(Number.isFinite))
  }
  const tire = model('tire')
  tire.computeBoundingBox()
  assert.ok(Math.abs(tire.boundingBox.max.y - 0.358) < 1e-4)
})
test('on a clear road the M4 accelerates into sunset and returns to normal after it', () => {
  const tune = { top: 81, Engine: 0, Nitro: 0, Stance: 0, Aero: 0 }
  const run = chassis()
  let v = 0,
    d = 0,
    vx = 0,
    x = 0,
    peak = 0,
    early = 0,
    late = 0
  for (let tick = 0; d < 5000 && tick < 15000; tick++) {
    const steer = Math.max(-1, Math.min(1, -x * 0.8 - vx * 0.05))
    ;({ v, vx, x } = drive(
      run,
      tune,
      v,
      vx,
      x,
      d,
      steer,
      false,
      false,
      false,
      1 / 120,
    ))
    d += v / 120
    if (d < 2000) early = Math.max(early, v)
    if (d >= 3000) late = Math.max(late, v)
    peak = Math.max(peak, v)
  }
  assert.ok(d >= 5000)
  assert.equal(early, 62)
  assert.equal(peak, 77.5)
  assert.ok(late <= 62.1)
  assert.equal(v, 62)
})
