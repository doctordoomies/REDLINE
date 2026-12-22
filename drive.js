import { hourAt, peakBonus, sunsetPower } from './cycle.js'
// Longitudinal speed and lane offset are in metres/second and metres.
// Render the road in the local tangent frame so the physics never needs
// to reconstruct a lane from projected screen coordinates.
export const wavelength = 125
export const amplitude = 34
export const curvature = (d) =>
  (amplitude / (wavelength * wavelength)) * Math.sin(d / wavelength)
export function horizon(d, distance) {
  const t = d / wavelength,
    delta = distance / wavelength
  return amplitude * (Math.sin(t) + delta * Math.cos(t) - Math.sin(t + delta))
}
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
const approach = (v, target, rate, dt) =>
  v + (target - v) * (1 - Math.exp(-rate * dt))
const ratios = [0, 13, 23, 34, 46, 59, 74, 88, 105]
export function chassis() {
  return {
    wheel: 0,
    roll: 0,
    pitch: 0,
    yaw: 0,
    rpm: 900,
    gear: 1,
    shift: 0,
    road: 0,
    scrub: 0,
    boostTime: 0,
    stage: 0,
    spin: 0,
    speed: 0,
    ax: 0,
    slip: 0,
    sling: 0,
    slingPower: 0,
  }
}
export function drive(
  state,
  tune,
  speed,
  side,
  x,
  d,
  input,
  brake,
  boost,
  draft,
  dt,
) {
  // Garage stats arrive as numbers. Older callers pass only slot indices,
  // so every default reproduces the original factory and upgrade values.
  const induction = tune.induction ?? tune.Engine,
    boostTop = tune.boostTop ?? (tune.Nitro === 2 ? 5 : 0),
    boostAccel = tune.boostAccel ?? (tune.Nitro === 2 ? 6 : 0)
  const twin = tune.Nitro === 3
  state.boostTime = twin && boost && !brake ? state.boostTime + dt : 0
  state.stage = !boost || brake ? 0 : state.boostTime >= 1 - 1e-8 ? 2 : 1
  const bend = curvature(d),
    handling =
      (tune.handling ?? [1, 1.19, 0.85][tune.Stance]) * (tune.grip ?? 1)
  const aero = tune.aero ?? (tune.Aero ? 0.14 : 0)
  const grip = handling * (1 + aero * clamp((speed - 25) / 25, 0, 1))
  state.wheel = approach(state.wheel, input, (input ? 16 : 22) * grip, dt)
  const turn = state.wheel
  const maxSide = Math.min(
    speed * 0.44,
    10.3 + 1.9 * grip - Math.max(0, speed - 53) * 0.047,
  )
  // Small outward load on bends. Releasing steer recentres the wheels.
  const load = bend * speed * speed
  const lateralTarget = turn * maxSide - (load * 0.108) / grip
  const response = (brake ? 8.5 : 11.8) * grip
  let lateral = clamp((lateralTarget - side) * response, -68 * grip, 68 * grip)
  let vx = side + lateral * dt
  // Only the player's engine changes. Traffic, braking, the race timer,
  // and resource consumption always use the normal fixed timestep.
  const sunset = sunsetPower(hourAt(d))
  const scale = 1 + peakBonus * sunset
  const vmax = (tune.top - 19 - boostTop) * scale
  // A slipstream slingshot lifts the cruise cap and fades over 0.4 s.
  // Braking ends it. Nitro top speed stays the absolute limit.
  if (brake) state.sling = 0
  const sling = state.slingPower * clamp(state.sling / 0.4, 0, 1)
  state.sling = state.sling > dt + 1e-9 ? state.sling - dt : 0
  const cap = vmax + 8 * sling
  const power =
    (induction === 1
      ? 5.4 * clamp((speed - 17) / 14, 0, 1)
      : induction === 2
        ? 6.7 - 4.1 * clamp(speed / 37, 0, 1)
        : 0) * (tune.power ?? 1)
  const torque =
    13.1 + (tune.torque ?? 0) + 6 * sunset + power - 9.7 * (speed / vmax) ** 1.5
  if (speed > ratios[state.gear] + 0.25 && state.gear < 8) {
    state.gear++
    state.shift = 0.105
  }
  if (state.gear > 1 && speed < ratios[state.gear - 1] - 2.3) state.gear--
  state.shift = Math.max(0, state.shift - dt)
  const rpm = clamp(speed / ratios[state.gear], 0, 1)
  state.rpm = approach(state.rpm, 950 + 6630 * rpm, 24, dt)
  let ax = brake
    ? -(tune.brake ?? 31)
    : boost
      ? 23 + 6 * sunset + power + boostAccel + (state.stage === 2 ? 7 : 0)
      : speed > cap
        ? -9
        : torque * (state.shift > 0 ? 0.25 : 1) + 11 * sling
  if (draft && !brake && !boost && speed < vmax + 3) ax += 4
  // Rolling and cornering loss grow with slip angle.
  ax -= Math.abs(vx * turn) * 0.13 + Math.abs(load) * 0.065
  let v = clamp(speed + ax * dt, 0, tune.top * scale)
  if (!boost && !brake && speed <= cap && !draft) v = Math.min(cap, v)
  let nx = x + vx * dt
  state.scrub = Math.max(0, state.scrub - dt)
  if (Math.abs(nx) > 8.64) {
    const sign = Math.sign(nx),
      severity = Math.max(0, sign * vx)
    nx = sign * 8.64
    v = Math.max(
      0,
      v -
        (tune.wall ?? (tune.Stance === 2 ? 0.4 : 1)) *
          (dt * 15 + severity * 0.39),
    )
    vx = -sign * severity * 0.16
    if (severity > 2) state.scrub = 0.28
  }
  if (v < 0.1) vx = 0
  state.ax = ax
  state.roll = approach(
    state.roll,
    clamp(-(lateral + load) * 0.00125, -0.058, 0.058),
    9,
    dt,
  )
  state.pitch = approach(
    state.pitch,
    v > 1 ? clamp(ax * 0.0018, -0.047, 0.032) : 0,
    8,
    dt,
  )
  state.yaw = approach(
    state.yaw,
    -Math.atan2(vx, Math.max(v, 28)) * 0.58,
    13,
    dt,
  )
  state.spin = (state.spin - (v * dt) / 0.36) % (2 * Math.PI)
  state.road = approach(state.road, bend, 4, dt)
  state.slip = approach(
    state.slip,
    Math.min(1, Math.abs(lateral) / 60) * Math.min(1, v / 30),
    12,
    dt,
  )
  state.speed = v
  return { v, vx, x: nx }
}

const lanes = [-8, -4, 0, 4, 8]
function resetCar(a, lane, z, speed, cooldown) {
  Object.assign(a, {
    lane,
    x: lane,
    z,
    v: speed,
    cruise: speed,
    target: lane,
    passed: false,
    nearest: Infinity,
    signal: 0,
    warning: 0,
    move: 0,
    wait: cooldown,
    braking: false,
    spin: 0,
    dx: 0,
  })
}
export function setGrid(cars) {
  cars.forEach((a, i) => {
    resetCar(
      a,
      [-4, 4, 0, 8, -8, 4, 0, -4, -8, 8, 4, 0, -4, 8, 0, 4][i],
      [
        16, 25, 53, 65, 83, 107, 126, 145, 169, 180, 198, 214, 232, 259, 274,
        298,
      ][i],
      [32, 27, 21, 28, 30, 22, 31, 24, 22, 32, 26, 21, 32, 25, 30, 23][i],
      1 + i * 0.13,
    )
  })
}
function occupies(a, lane) {
  return a.lane === lane || a.target === lane
}
function leader(cars, a) {
  let next = null
  for (const b of cars) {
    if (b === a || b.z <= a.z) continue
    if (!occupies(b, a.lane) && !occupies(b, a.target)) continue
    if (!next || b.z < next.z) next = b
  }
  return next
}
// Reserve both lanes for the entire signal and manoeuvre. Check the
// closest approach at either end of the three-second merge window.
function clearLane(cars, a, lane, playerSpeed, playerX) {
  if (Math.abs(lane) > 8 || a.z < 38) return false
  const closing = Math.max(0, playerSpeed - a.v)
  if (Math.abs(lane - playerX) < 3.3 && a.z < closing * 2.75 + 18) return false
  for (const b of cars) {
    if (a === b || !occupies(b, lane)) continue
    const dist = b.z - a.z
    if (Math.abs(dist) < 16 || Math.sign(dist) * (dist + (b.v - a.v) * 3) < 12)
      return false
  }
  return true
}
function spawn(cars, a, random) {
  const first = Math.floor(random() * 5)
  let best = Infinity,
    lane
  for (let i = 0; i < 5; i++) {
    let z = 231 + random() * 55
    const l = lanes[(first + i) % 5]
    let obstacle
    while (
      (obstacle = cars.find(
        (b) => b !== a && occupies(b, l) && Math.abs(b.z - z) < 23,
      ))
    )
      z = obstacle.z + 24
    if (z < best) {
      best = z
      lane = l
    }
  }
  resetCar(a, lane, best, 18 + random() * 17, 1 + random() * 2.3)
}
export function trafficStep(cars, dt, playerSpeed, playerX, random) {
  for (const a of cars) {
    a.wait = Math.max(0, a.wait - dt)
    const front = leader(cars, a)
    const gap = front ? front.z - a.z : Infinity
    // Overtake slower vehicles when possible. The indicator comes on
    // before any sideways motion, even if the lane later becomes unsafe.
    if (
      !a.signal &&
      a.wait <= 0 &&
      a.z > 48 &&
      a.z < 205 &&
      gap < 56 &&
      a.cruise > front.v + 1.5
    ) {
      const pref = a.lane === -8 || (a.lane !== 8 && random() > 0.65) ? 4 : -4
      for (const offset of [pref, -pref]) {
        if (!clearLane(cars, a, a.lane + offset, playerSpeed, playerX)) continue
        a.target = a.lane + offset
        a.signal = Math.sign(offset)
        a.warning = 1.05
        break
      }
      a.wait = 0.45
    }
    if (a.warning > 0) {
      a.warning = Math.max(0, a.warning - dt)
      if (!a.warning && !clearLane(cars, a, a.target, playerSpeed, playerX)) {
        a.signal = 0
        a.target = a.lane
        a.wait = 1.5
      }
    } else if (a.signal) {
      const f = (a.move = Math.min(1, a.move + dt / 1.55))
      a.dx = ((a.target - a.lane) * 6 * f * (1 - f)) / 1.55
      a.x = a.lane + (a.target - a.lane) * f * f * (3 - 2 * f)
      if (f >= 1) {
        a.lane = a.x = a.target
        a.move = a.signal = a.dx = 0
        a.wait = 4
      }
    }
    let goal = a.cruise
    if (front) goal = Math.min(goal, front.v + (gap - 10 - 0.33 * a.v) * 0.68)
    let change = clamp((goal - a.v) * 2, -9, 3.6)
    a.braking = change < -1.4
    a.v = Math.max(0, a.v + change * dt)
    if (gap < 8 && a.v > front.v) a.v = front.v
    a.spin = (a.spin - (a.v * dt) / 0.36) % (Math.PI * 2)
    a.z += (a.v - playerSpeed) * dt
  }
  for (const a of cars) if (a.z < -16 || a.z > 400) spawn(cars, a, random)
}

// Place the active camera between the first two chunks and keep the rest
// ahead. Adjacent chunks meet at the same station even across the wrap.
export function chunkIndex(d, i) {
  const first = Math.floor((d + 16) / 32) - 1
  return first + ((i - first + 200) % 10)
}
