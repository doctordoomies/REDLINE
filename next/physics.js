// The car as a real body on four tyres. Forces come from tyre slip, the load on
// each axle, the engine and the ground, so grip, slides and weight shift are
// results and not animations. Units are metres, seconds, newtons and radians.
// Steering, slip and turn rate are positive to the right.
import { centre, height, locate, slope, surface, walls } from './course.js'

export const mass = 1650,
  radius = 0.352
const g = 9.81,
  inertia = 2500,
  front = 1.43, // centre of mass to front axle
  rear = 1.53,
  base = front + rear,
  tall = 0.5,
  gears = [5, 3.2, 2.143, 1.72, 1.314, 1, 0.822, 0.64],
  final = 3.15,
  limit = 7200
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const mix = (a, b, t) => a + (b - a) * t
const ramp = (a, b, x) => clamp((x - a) / (b - a), 0, 1)
// Grip against slip angle: builds quickly, peaks near 8 degrees, then fades gently.
const bite = (slip, stiff, shape) => Math.sin(shape * Math.atan(stiff * slip))
const torque = (rpm) =>
  rpm > limit ? 0 : Math.min(650 * mix(0.55, 1, ramp(900, 2600, rpm)), 375000 / (rpm * 0.10472))

export function vehicle(z, d) {
  const s = slope(z),
    k = 1 / Math.hypot(1, s)
  return {
    ...{ x: 0, y: height(z), wz: 0, yaw: Math.atan(s), vx: 0, vz: 0, turn: 0 },
    ...{ z, d, k, wheel: 0, steer: 0, gear: 0, rpm: 900, shift: 0, wait: 0, spinF: 0, spinR: 0, over: 0 },
    ...{ u: 0, w: 0, speed: 0, ax: 0, ay: 0, slide: 0, slipF: 0, slipR: 0, loose: 0, hand: 0, gas: 0 },
    ...{ roll: 0, rollV: 0, nose: 0, noseV: 0, lift: 0, liftV: 0, hit: 0, scrape: 0 },
  }
}
export function put(c, z, d) {
  const s = slope(z),
    k = 1 / Math.hypot(1, s)
  Object.assign(c, vehicle(z, d))
  c.x = centre(z) + d * k
  c.wz = z - d * s * k
  c.y = surface(d, z).h
  return c
}
const corners = [
  [-0.92, -2.28],
  [0.92, -2.28],
  [-0.92, 2.32],
  [0.92, 2.32],
]
const bump = (x, z) =>
  Math.sin(x * 2.1 + z * 1.3) + Math.sin(z * 2.9 - x * 1.7) * 0.7 + Math.sin(z * 0.61) * 1.2

// input: steer -1..1, gas 0..1, brake 0..1, hand true while the handbrake is on.
export function step(c, input, dt) {
  const sn = Math.sin(c.yaw),
    cs = Math.cos(c.yaw)
  const fx = -sn,
    fz = -cs,
    rx = cs,
    rz = -sn
  let u = c.vx * fx + c.vz * fz,
    w = c.vx * rx + c.vz * rz
  const speed = Math.hypot(u, w),
    dir = u < 0 ? -1 : 1

  // The brake pedal becomes reverse once the car has stopped.
  let gas = input.gas,
    brake = input.brake
  const back = c.gear < 0
  if (!back && brake > 0.1 && gas < 0.1 && u < 0.6 && !input.hand) c.gear = -1
  if (back && gas > 0.1 && u > -0.6) c.gear = 0
  if (c.gear < 0) [gas, brake] = [brake, gas]
  if (c.gear < 0 && input.brake < 0.1 && u > -0.6) c.gear = 0
  c.gas = gas

  // Steering: the wheel turns at a human rate, and the driver keeps the front
  // tyres near their best angle, so a slide is caught with opposite lock.
  const rate = Math.sign(input.steer) === Math.sign(c.wheel) || !c.wheel ? 5.2 - 2 * ramp(10, 70, speed) : 9
  c.wheel += clamp(input.steer - c.wheel, -rate * dt, rate * dt)
  const travel = Math.atan2(w + front * c.turn, Math.max(u, 2.5))
  const quick = ramp(3, 9, u)
  const want = mix(c.wheel * 0.55, travel * 0.94 + c.wheel * mix(0.155, 0.085, ramp(15, 70, u)), quick)
  c.steer += (clamp(want, -0.62, 0.62) - c.steer) * (1 - Math.exp(-26 * dt))

  // Ground under each axle.
  const at = (dx, dz) => {
    const p =
      c.d + dx * Math.cos(c.yaw - Math.atan(slope(c.z))) + dz * Math.sin(c.yaw - Math.atan(slope(c.z)))
    return surface(p, c.z).loose
  }
  const looseF = (at(-0.8, -front) + at(0.8, -front)) / 2,
    looseR = (at(-0.8, rear) + at(0.8, rear)) / 2
  c.loose = (looseF + looseR) / 2
  const gripF = mix(1.34, 0.8, looseF),
    gripR = mix(1.4, 0.8, looseR)

  // Weight moves back under power and forward under braking.
  const shiftLoad = (mass * clamp(c.ax, -13, 11) * tall) / base,
    press = 0.42 * u * u
  const loadF = Math.max(900, (mass * g * rear) / base - shiftLoad + press * 0.45),
    loadR = Math.max(900, (mass * g * front) / base + shiftLoad + press * 0.55)
  const capF = gripF * loadF,
    capR = gripR * loadR

  // Automatic gearbox.
  c.wait = Math.max(0, c.wait - dt)
  c.shift = Math.max(0, c.shift - dt)
  const ratio = (c.gear < 0 ? 4.2 : gears[c.gear]) * final,
    turning = ((Math.abs(u) / radius + c.over) * ratio) / 0.10472
  const free = c.gear < 1 ? 1000 + 2600 * gas : 1000
  c.rpm += (Math.min(limit + 120, Math.max(free, turning)) - c.rpm) * (1 - Math.exp(-28 * dt))
  const road = ((Math.abs(u) / radius) * ratio) / 0.10472
  if (c.gear >= 0 && !c.wait) {
    if (c.gear < 7 && road > 2900 + 4100 * gas) (c.gear++, (c.shift = 0.11), (c.wait = 0.32))
    else if (c.gear > 0 && road < 1500 + 2300 * gas && (road * gears[c.gear - 1]) / gears[c.gear] < 6500)
      (c.gear--, (c.shift = 0.06), (c.wait = 0.22))
  }

  // Tyre slip angles.
  const flow = Math.max(Math.abs(u), 2.5)
  const slipF = Math.atan2(w + front * c.turn, flow) - c.steer * dir,
    slipR = Math.atan2(w - rear * c.turn, flow)
  c.hand = input.hand ? 0.35 : Math.max(0, c.hand - dt)
  const sliding = Math.max(ramp(0.13, 0.26, Math.abs(slipR)), c.hand > 0 ? 1 : 0) * ramp(4, 9, speed)
  c.slide = sliding

  // Engine, traction control and brakes. Control backs off once the tail is out,
  // which lets the throttle hold a drift.
  const biteR = bite(slipR, 14, 1.42)
  let push = ((torque(c.rpm) * gas * ratio * 0.9) / radius) * (c.shift ? 0.15 : 1)
  if (c.rpm > limit) push = 0
  const room =
    capR *
    mix(
      Math.max(
        mix(0.45, 0.86, gas * gas * Math.abs(c.wheel) * ramp(55, 25, speed)),
        0.97 * Math.sqrt(Math.max(0, 1 - biteR * biteR)),
      ),
      0.74,
      sliding,
    )
  const excess = push / Math.max(1, room)
  const over = input.hand
    ? -Math.abs(u) / radius
    : excess > 1
      ? (Math.min(excess, 2.4) - 1) * mix(4, 24, Math.max(sliding, 0.3 * ramp(6, 0, speed)))
      : 0
  c.over += (over - c.over) * (1 - Math.exp(-14 * dt))
  push = Math.min(push, room) * (c.gear < 0 ? -0.8 : 1)
  if (c.gear < 0 && u < -14) push = 0
  if (!gas && speed > 1) push -= (dir * (c.rpm / limit) * 60 * ratio) / radius
  const stop = brake * (1 - 0.3 * Math.abs(c.wheel)) * 0.83,
    hold = (mass * Math.abs(u)) / dt // never brakes past a standstill
  let brakeF = stop * capF,
    brakeR = stop * capR * 0.9 + (input.hand ? capR * 0.55 : 0)
  const scale = Math.min(1, hold / Math.max(1, brakeF + brakeR))
  brakeF *= scale
  brakeR *= scale
  const alongF = -dir * brakeF,
    alongR = push - dir * brakeR
  const leftF = Math.sqrt(Math.max(0.04, 1 - (alongF / capF) ** 2)),
    leftR = Math.sqrt(Math.max(0.04, 1 - (alongR / capR) ** 2)) * (input.hand ? 0.36 : 1)
  const sideF = -capF * bite(slipF, 11.5, 1.45) * leftF,
    sideR = -capR * biteR * leftR
  c.slipF = Math.abs(slipF)
  c.slipR = Math.abs(slipR)

  // Air, rolling drag and hills.
  const heading = c.yaw - Math.atan(slope(c.z)),
    climb = ((height(c.z - 0.5) - height(c.z + 0.5)) / 1) * Math.cos(heading)
  const drag = 0.43 * u * Math.abs(u) + Math.min(1, speed) * dir * (190 + 2600 * c.loose)
  const cd = Math.cos(c.steer),
    sd = Math.sin(c.steer)
  let ax = (alongF * cd - sideF * sd * dir * 0.55 + alongR - drag) / mass - g * climb
  const ay = (sideF * cd + alongF * sd + sideR) / mass
  let spin = (front * (sideF * cd + alongF * sd) - rear * sideR) / inertia
  spin -= c.turn * 0.7
  // Stability aid: strong while gripping, light in a slide, firm before a spin.
  const most = (1.25 * 1.35 * g) / Math.max(6, speed)
  spin -= (c.turn - clamp(c.turn, -most, most)) * mix(9, 2.5, sliding)
  const angle = Math.atan2(w, Math.max(0.1, u))
  if (u > 6) spin += (angle - clamp(angle, -0.62, 0.62)) * 26

  c.vx += (fx * ax + rx * ay) * dt
  c.vz += (fz * ax + rz * ay) * dt
  c.turn += spin * dt
  if (speed < 0.35 && !gas) {
    c.vx = c.vz = 0
    c.turn *= Math.exp(-20 * dt)
    ax = 0
  }
  c.x += c.vx * dt
  c.wz += c.vz * dt
  c.yaw -= c.turn * dt
  c.ax += (ax - c.ax) * (1 - Math.exp(-13 * dt))
  c.ay += (ay - c.ay) * (1 - Math.exp(-13 * dt))
  Object.assign(c, locate(c.x, c.wz, c.z))
  c.hit *= Math.exp(-6 * dt)
  c.scrape *= Math.exp(-9 * dt)
  collide(c)

  // The body on its springs.
  const live = Math.min(1, speed / 12),
    rough = mix(0.0016, 0.011, c.loose) * live
  const spring = (p, v, to, k, damp) => c[v] + ((to - c[p]) * k - c[v] * damp) * dt
  c.rollV = spring(
    'roll',
    'rollV',
    clamp(c.ay * 0.0043, -0.075, 0.075) + bump(c.z * 1.3, c.z * 0.7) * rough,
    150,
    11,
  )
  c.noseV = spring(
    'nose',
    'noseV',
    clamp(c.ax * 0.0036, -0.055, 0.05) + bump(c.z, c.z * 0.9) * rough * 0.5,
    130,
    10,
  )
  c.liftV = spring('lift', 'liftV', bump(c.z * 0.4, c.z * 1.1) * rough - press * 1.2e-6, 190, 12)
  c.roll += c.rollV * dt
  c.nose += c.noseV * dt
  c.lift += c.liftV * dt

  u = c.vx * fx + c.vz * fz
  w = c.vx * rx + c.vz * rz
  c.u = u
  c.w = w
  c.speed = Math.hypot(u, w)
  c.spinF += (u / radius) * dt
  c.spinR += (u / radius + c.over * (c.gear < 0 ? -1 : 1)) * dt
}
// Guardrail and rock: each corner of the car can touch, scrape and be turned.
function collide(c) {
  const sn = Math.sin(c.yaw),
    cs = Math.cos(c.yaw)
  for (const [ox, oz] of corners) {
    const px = cs * ox + sn * oz,
      pz = -sn * ox + cs * oz
    const p = locate(c.x + px, c.wz + pz, c.z)
    const deep = p.d > walls.right ? p.d - walls.right : p.d < walls.left ? p.d - walls.left : 0
    if (!deep) continue
    const s = slope(p.z),
      k = 1 / Math.hypot(1, s),
      side = -Math.sign(deep)
    const nx = side * k,
      nz = -side * s * k,
      push = Math.abs(deep)
    c.x += nx * push
    c.wz += nz * push
    const vx = c.vx - c.turn * pz,
      vz = c.vz + c.turn * px
    const into = vx * nx + vz * nz
    if (into >= 0) continue
    const arm = pz * nx - px * nz,
      j = (-1.18 * into) / (1 / mass + (arm * arm) / inertia)
    c.vx += (nx * j) / mass
    c.vz += (nz * j) / mass
    c.turn -= (arm * j * 0.55) / inertia
    const tx = -nz,
      tz = nx,
      along = vx * tx + vz * tz,
      grip = clamp((-along * mass) / 4, -0.28 * j, 0.28 * j)
    c.vx += (tx * grip) / mass
    c.vz += (tz * grip) / mass
    c.hit = Math.max(c.hit, -into)
    c.scrape = Math.min(1, Math.abs(along) / 12)
  }
  Object.assign(c, locate(c.x, c.wz, c.z))
}
