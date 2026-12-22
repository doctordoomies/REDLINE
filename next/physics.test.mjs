import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { launch, put, step, vehicle, wheels } from './physics.js'
import { centre, half, locate, place, slope } from './course.js'

const dt = 1 / 240
const start = (v = 0, z = 430, d = 2) => launch(put(vehicle(z, d), z, d), v)
const none = { steer: 0, gas: 0, brake: 0, hand: false }
function run(c, seconds, input, watch) {
  for (let t = 0; t < seconds; t += dt) {
    step(c, { ...none, ...(typeof input === 'function' ? input(c, t) : input) }, dt)
    watch?.(c, t)
    if (!Number.isFinite(c.x + c.yaw + c.vx + c.turn + c.roll)) throw new Error('not finite')
  }
  return c
}
// A simple driver that follows a line across the road.
const keep = (line, more) => (c) => {
  const ahead = Math.max(8, c.speed * 0.7),
    z = c.z - ahead,
    [x, , wz] = place(line, z)
  const bearing = Math.atan2(-(x - c.x), -(wz - c.wz)),
    off = Math.atan2(Math.sin(c.yaw - bearing), Math.cos(c.yaw - bearing))
  return { steer: Math.max(-1, Math.min(1, off * 5 - c.turn * 0.25)), ...more }
}

test('road position is the inverse of place', () => {
  for (const [d, z] of [
    [0, 0],
    [9, 430],
    [-11, 777],
    [5, -3000],
  ]) {
    const [x, , wz] = place(d, z),
      p = locate(x, wz, wz)
    assert.ok(Math.abs(p.d - d) < 1e-3 && Math.abs(p.z - z) < 1e-3)
  }
})
test('stands still on its own and on a hill', () => {
  const c = start()
  run(c, 5, none)
  assert.ok(c.speed < 0.01 && Math.abs(c.z - 430) < 0.05)
})
test('accelerates, tops out and brakes like a fast road car', (t) => {
  const c = start()
  let sixty = 0
  run(c, 45, keep(2, { gas: 1 }), (c, t) => c.speed > 26.8 && (sixty ||= t))
  t.diagnostic(`0-60 ${sixty.toFixed(2)} s, top ${(c.speed * 2.237).toFixed(0)} mph`)
  assert.ok(sixty > 2.8 && sixty < 4.4)
  assert.ok(c.speed > 60 && c.speed < 95)
  const b = start(27.8),
    z = b.z
  run(b, 4, keep(2, { brake: 1 }), (c) => c.speed < 0.5 && (b.stop ||= z - c.z))
  t.diagnostic(`100-0 km/h in ${b.stop.toFixed(1)} m`)
  assert.ok(b.stop > 26 && b.stop < 42)
})
test('corners near the limit of its tyres without spinning', (t) => {
  for (const v of [15, 25, 40, 60]) {
    const c = start(v)
    c.d = 0
    let most = 0,
      slip = 0
    run(
      c,
      1.4,
      { steer: 1, gas: 0.4 },
      (c) =>
        c.hit < 0.1 &&
        ((most = Math.max(most, c.ay / 9.81)), (slip = Math.max(slip, Math.abs(Math.atan2(c.w, c.u))))),
    )
    t.diagnostic(`${v} m/s: ${most.toFixed(2)} g, body slip ${slip.toFixed(2)}`)
    assert.ok(most > 0.9 && most < 1.7 && slip < 0.4)
  }
})
test('answers the wheel quickly and settles straight afterwards', (t) => {
  const c = start(30)
  let first = 0
  run(c, 0.35, { steer: 1, gas: 0.3 }, (c, t) => c.turn > 0.12 && (first ||= t))
  t.diagnostic(`turns in after ${(first * 1000).toFixed(0)} ms`)
  assert.ok(first && first < 0.16)
  run(c, 1, { gas: 0.3 })
  assert.ok(Math.abs(c.turn) < 0.05)
})
const slide = (c) => Math.atan2(c.w, c.u)
// Keep the car away from the walls, to watch it on open ground.
const open = (c) => {
  if (Math.abs(c.d) < 5) return
  const { x, wz } = put({ ...c }, c.z, 0)
  Object.assign(c, { x, wz, d: 0 })
}
test('holding the handbrake and a direction spins the car right round', (t) => {
  for (const v of [16, 22, 30, 40])
    for (const steer of [-1, 1]) {
      const c = start(v, 430, 0),
        from = c.yaw
      let turned = 0,
        opposite = 0
      run(c, 3, { steer, hand: true }, (c) => {
        open(c)
        turned = Math.max(turned, (from - c.yaw) * steer)
        opposite = Math.max(opposite, -c.steer * steer)
      })
      t.diagnostic(`${v} m/s: turned ${(turned * 57.3).toFixed(0)} degrees`)
      assert.ok(turned > 2.1)
      assert.ok(opposite < 0.01, 'the wheels never steer against the driver')
    }
})
test('the handbrake alone spins the car, even at 100 mph and with the gas held', () => {
  for (const gas of [0, 1])
    for (const v of [20, 30, 44.7, 60]) {
      const c = start(v, 430, 0),
        from = c.yaw
      let turned = 0
      run(c, 4, { hand: true, gas }, (c) => (open(c), (turned = Math.max(turned, Math.abs(c.yaw - from)))))
      assert.ok(turned > 1.6, `${v} m/s turned ${turned}`)
    }
})
test('full power and full lock in a low gear breaks the tail loose with the aids off', (t) => {
  const c = start(9, 430, 0)
  let most = 0
  run(c, 3, { steer: 1, gas: 1, free: true }, (c) => (open(c), (most = Math.max(most, Math.abs(slide(c))))))
  t.diagnostic(`${(most * 57.3).toFixed(0)} degrees`)
  assert.ok(most > 0.5)
})
// Someone on a keyboard: sees the slide late and can only press left, right or nothing.
function person(v, tap, gas) {
  const c = start(v, 430, 0),
    seen = []
  let most = 0
  run(
    c,
    4,
    (c, t) => {
      seen.push(slide(c) - c.turn * 0.28)
      const e = seen[Math.max(0, seen.length - 44)]
      return t < tap ? { steer: -1, hand: true } : { steer: Math.abs(e) > 0.1 ? Math.sign(e) : 0, gas }
    },
    (c) => (open(c), (most = Math.max(most, Math.abs(slide(c))))),
  )
  return most
}
test('everyday keyboard driving grips: no slide without the handbrake', (t) => {
  const zigzag = (c, t) => ({ gas: 1, steer: Math.sin(t * 4) > 0 ? 1 : -1 })
  for (const v of [9, 13, 20, 27, 36, 45, 58])
    for (const [name, input] of Object.entries({
      power: { steer: -1, gas: 1 },
      lift: (c, t) => ({ steer: -1, gas: +(t < 1) }),
      zigzag,
      brake: { steer: -1, brake: 1 },
    })) {
      const c = start(v, 430, 0)
      let most = 0
      run(c, 3, input, (c) => {
        open(c)
        // Slide of the rear axle, which is zero in a slow, tight turn.
        if (c.u > 5) most = Math.max(most, Math.abs(Math.atan2(c.w - 1.53 * c.turn, c.u)))
      })
      assert.ok(most < 0.26, `${name} at ${v} m/s slid ${(most * 57.3).toFixed(0)} degrees`)
    }
})
test('a short slide can be caught with opposite lock and a long one cannot', (t) => {
  const short = person(20, 0.4, 0.3),
    long = person(24, 0.8, 0.3)
  t.diagnostic(`short ${(short * 57.3).toFixed(0)}, long ${(long * 57.3).toFixed(0)} degrees`)
  assert.ok(short > 0.2 && short < 1)
  assert.ok(long > 1.6)
})
test('locked wheels stop turning and mark the road', () => {
  const c = start(25, 430, 0)
  run(c, 0.4, { hand: true })
  wheels.forEach((w, i) => assert.ok(w.front ? c.omega[i] > 30 : c.omega[i] === 0 && c.skid[i] > 0.5))
})
test('walls stop the car, never add speed, and never let it through', () => {
  for (const angle of [0.1, 0.4, 0.9, 1.5, -0.2, -0.8, -1.5]) {
    const c = start(45, 430, 0)
    c.yaw -= angle
    c.vx = -Math.sin(c.yaw) * 45
    c.vz = -Math.cos(c.yaw) * 45
    run(c, 4, { gas: 1 }, (c) => {
      assert.ok(c.d < half + 1.2 && c.d > -half - 3)
      assert.ok(c.speed < 70)
    })
  }
})
test('reverses after stopping and drives off again', () => {
  const c = start(8)
  run(c, 4, { brake: 1 })
  assert.ok(c.u < -3 && c.gear < 0)
  run(c, 4, { gas: 1 })
  assert.ok(c.u > 10 && c.gear >= 0)
})
test('a careful driver laps the whole loop', (t) => {
  const c = start(20)
  let far = 0
  run(
    c,
    40,
    (c) => keep(3)(c).steer !== undefined && { ...keep(3)(c), gas: c.speed < 42 ? 0.8 : 0 },
    (c) => (far = Math.max(far, Math.abs(c.d - 3))),
  )
  t.diagnostic(`kept within ${far.toFixed(2)} m of the line over ${(430 - c.z).toFixed(0)} m`)
  assert.ok(far < 1.6 && 430 - c.z > 1200)
  assert.ok(Math.abs(centre(c.z)) < 80 && Math.abs(slope(c.z)) < 1)
})
test('every script on the page carries the same version', () => {
  const page = readFileSync(new URL('index.html', import.meta.url), 'utf8')
  const own = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.js'))
  const versions = own.map((f) => page.match(new RegExp(`"\\./${f}\\?v=(\\d+)"`))?.[1])
  assert.ok(versions[0] && versions.every((v) => v === versions[0]), own + ' ' + versions)
})
