// The car as a real body on four separate tyres. Each tyre has its own load, its
// own spinning wheel and one grip budget shared by turning, driving and braking,
// so understeer, power slides, handbrake turns and spins are results and not
// animations. Nothing steers for the driver. Metres, seconds, newtons, radians;
// steering, slip and turn rate are positive to the right.
import { centre, height, locate, slope, surface, walls } from './course.js'

export const radius = 0.352
// Everything worth tuning.
export const tune = {
  mass: 1650,
  inertia: 2900,
  front: 1.43, // centre of mass to front axle
  rear: 1.53,
  track: 0.81, // half
  tall: 0.5, // centre of mass height
  rollFront: 0.57, // share of sideways weight shift the front axle takes
  gripFront: 1.34,
  gripRear: 1.47,
  gravel: 0.6, // share of asphalt grip
  overload: 0.07, // grip lost as a tyre is loaded beyond its share
  peakAngle: 0.135, // slip where grip peaks: sideways, then along the wheel
  peakSpin: 0.11,
  shape: 1.34, // how far grip falls once sliding: higher falls further
  wheel: 1.4, // wheel inertia
  engine: 0.11, // engine inertia
  lock: 900, // differential locking torque
  brake: 5200, // whole car, per axle balance below
  balance: 0.68,
  handbrake: 3800,
  uneven: 0.1, // difference between the two rear tyres on the handbrake
  steerLock: 0.6,
  tractionFrom: 0.72, // rear tyre effort, 1 is the most it can give, where power is cut
  tractionTo: 1.12,
  stability: 2600, // most braking torque on one wheel to hold the car straight
  driftFree: 0.07, // slide angle stability control leaves alone
  fade: 0.6, // seconds for the aids to come back after the handbrake
  gears: [5, 3.2, 2.143, 1.72, 1.314, 1, 0.822, 0.64],
  back: 4.2,
  final: 3.15,
  limit: 7200,
}
const g = 9.81
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const mix = (a, b, t) => a + (b - a) * t
const ramp = (a, b, x) => clamp((x - a) / (b - a), 0, 1)
// Magic Formula scaled so that slip 1 is the peak; past it the tyre slides.
const stiff = Math.tan(Math.PI / 2 / tune.shape)
const bite = (slip) => Math.sin(tune.shape * Math.atan(stiff * slip))
const torque = (rpm) =>
  rpm > tune.limit ? 0 : Math.min(650 * mix(0.55, 1, ramp(900, 2600, rpm)), 375000 / (rpm * 0.10472))
// Same order as the wheels on the model: left front, left rear, right front, right rear.
export const wheels = [
  { side: -1, front: true },
  { side: -1, front: false },
  { side: 1, front: true },
  { side: 1, front: false },
]

export function vehicle(z, d) {
  const s = slope(z),
    k = 1 / Math.hypot(1, s)
  return {
    ...{ x: 0, y: height(z), wz: 0, yaw: Math.atan(s), vx: 0, vz: 0, turn: 0 },
    ...{ z, d, k, wheel: 0, steer: 0, gear: 0, rpm: 900, shift: 0, wait: 0, gas: 0, pedal: 0 },
    ...{
      u: 0,
      w: 0,
      speed: 0,
      ax: 0,
      ay: 0,
      loose: 0,
      over: 0,
      slide: 0,
      rest: 0,
      wild: 0,
      work: 0,
      tail: 1,
    },
    ...{ roll: 0, rollV: 0, nose: 0, noseV: 0, lift: 0, liftV: 0, hit: 0, scrape: 0 },
    omega: [0, 0, 0, 0], // wheel speeds
    angle: [0, 0, 0, 0],
    skid: [0, 0, 0, 0], // 0 rolling, 1 fully sliding
  }
}
// Give a car a forward speed with its wheels already turning.
export function launch(c, v) {
  c.vx = -Math.sin(c.yaw) * v
  c.vz = -Math.cos(c.yaw) * v
  c.u = c.speed = v
  c.omega.fill(v / radius)
  c.gear = 0
  while (c.gear < 7 && (v / radius) * tune.gears[c.gear] * tune.final * 9.5493 > 5600) c.gear++
  return c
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

// input: steer -1..1, gas 0..1, brake 0..1, hand true while the handbrake is on,
// free true to drive without traction and stability control.
export function step(c, input, dt) {
  const t = tune,
    sn = Math.sin(c.yaw),
    cs = Math.cos(c.yaw),
    fx = -sn,
    fz = -cs,
    rx = cs,
    rz = -sn
  let u = c.vx * fx + c.vz * fz,
    w = c.vx * rx + c.vz * rz
  const speed = Math.hypot(u, w)

  // Holding the brake at a standstill selects reverse.
  let gas = input.gas,
    brake = input.brake
  c.rest = speed < 0.6 ? c.rest + dt : 0
  if (c.gear >= 0 && brake > 0.1 && gas < 0.1 && c.rest > 0.3 && !input.hand) c.gear = -1
  else if (c.gear < 0 && u > -0.6 && (gas > 0.1 || brake < 0.1)) c.gear = 0
  if (c.gear < 0) [gas, brake] = [brake, gas]
  // Feet are quick, not instant.
  c.gas += clamp(gas - c.gas, -9 * dt, 6 * dt)
  c.pedal += clamp(brake - c.pedal, -12 * dt, 8 * dt)
  gas = c.gas
  brake = c.pedal

  // Steering. The driver turns the wheel at a human rate and, at speed, by no
  // more than is useful. Opposite lock is only there if the driver asks for it;
  // with hands off, the front wheels trail towards the way the car is moving.
  const towards = Math.sign(input.steer) === Math.sign(c.wheel) || !c.wheel
  c.wheel += clamp(input.steer - c.wheel, -(towards ? 5 : 8) * dt, (towards ? 5 : 8) * dt)
  const travel = Math.atan2(w + t.front * c.turn, Math.max(Math.abs(u), 2.5)) * (u < 0 ? -1 : 1)
  const useful = ((t.front + t.rear) * 10.5) / Math.max(1, u * u) + mix(0.09, 0.055, ramp(20, 65, speed)),
    counter = Math.max(0, travel * Math.sign(c.wheel)) * ramp(4, 9, u)
  // On the handbrake the driver grips the wheel, so nothing straightens the car.
  const free = u > 0 && !input.hand ? (1 - Math.abs(c.wheel)) * 0.75 * ramp(4, 10, u) : 0
  const want = c.wheel * Math.min(t.steerLock, useful + counter) + travel * free
  c.steer += (clamp(want, -t.steerLock, t.steerLock) - c.steer) * (1 - Math.exp(-24 * dt))

  // Automatic gearbox, revs from the driven wheels, and the clutch slipping away from rest.
  c.wait = Math.max(0, c.wait - dt)
  c.shift = Math.max(0, c.shift - dt)
  const ratio = (c.gear < 0 ? -t.back : t.gears[c.gear]) * t.final,
    axle = (c.omega[1] + c.omega[3]) / 2,
    geared = Math.max(0, axle * ratio * 9.5493)
  const idle = c.gear < 1 || input.hand ? 950 + 3000 * gas : 950
  c.rpm +=
    (Math.min(t.limit + 150, Math.max(idle, input.hand ? 0 : geared)) - c.rpm) * (1 - Math.exp(-26 * dt))
  const road = (Math.max(0, u) / radius) * Math.abs(ratio) * 9.5493
  if (c.gear >= 0 && !c.wait && !input.hand) {
    if (c.gear < 7 && road > 2900 + 4000 * gas && c.slide < 0.5) (c.gear++, (c.shift = 0.11), (c.wait = 0.35))
    else if (c.gear > 0 && (road * t.gears[c.gear - 1]) / t.gears[c.gear] < 2600 + 3300 * gas)
      (c.gear--, (c.shift = 0.06), (c.wait = 0.25))
  }
  // Driver aids, as in a road car: they cut power and brake single wheels, and
  // never steer. The handbrake switches them off, and they fade back in once it is
  // released. With input.free they stay off.
  c.wild = input.hand || input.free ? 1 : Math.max(0, c.wild - dt / t.fade)
  const aid = 1 - c.wild,
    beta = Math.atan2(w - t.rear * c.turn, Math.max(Math.abs(u), 3)), // slide at the rear axle
    ahead = ramp(3, 8, u)
  const spinning = Math.max(Math.abs(c.omega[1]), Math.abs(c.omega[3])) * radius - Math.abs(u)
  // Traction control holds the rear tyres just short of sliding.
  const trim = mix(1, 1 - 0.97 * ramp(t.tractionFrom, t.tractionTo, c.work), aid)
  // Stability control compares the turn asked for with the turn happening.
  const asked = clamp(
    (u * c.steer) / (t.front + t.rear + 0.0035 * u * u),
    -13 / Math.max(u, 4),
    13 / Math.max(u, 4),
  )
  const over = c.turn - clamp(c.turn, Math.min(0, asked), Math.max(0, asked)),
    drift = beta - clamp(beta, -t.driftFree, t.driftFree)
  const catching = clamp(over * 3400 - drift * 26000, -t.stability, t.stability) * aid * ahead
  // Too much turn to the right is held by braking the left front wheel.
  const hold = [Math.max(0, catching), 0, Math.max(0, -catching), 0]
  let twist = input.hand ? 0 : torque(c.rpm) * gas * trim * (c.shift ? 0.1 : 1) * 0.9
  if (!input.hand) twist -= (1 - gas) * 62 * ramp(1000, 7200, geared)
  if (c.gear < 0 && u < -14) twist = 0
  twist *= ratio
  const split = clamp((c.omega[1] - c.omega[3]) * 260, -t.lock, t.lock)

  // Weight on each tyre: rest, then pitched by acceleration and leaned by cornering.
  const base = t.front + t.rear,
    long = (t.mass * clamp(c.ax, -13, 11) * t.tall) / base / 2,
    side = (t.mass * clamp(c.ay, -15, 15) * t.tall) / (2 * t.track),
    press = 0.4 * u * u
  const tilt = c.yaw - Math.atan(slope(c.z)),
    ct = Math.cos(tilt),
    st = Math.sin(tilt)
  const cd = Math.cos(c.steer),
    sd = Math.sin(c.steer)
  // Two locked tyres never drag equally. The difference is what starts a spin when
  // the wheel is straight; it goes the way the car was last turned.
  if (Math.abs(c.wheel) > 0.05) c.tail = Math.sign(c.wheel)
  let fu = 0,
    fw = 0,
    mz = 0,
    loose = 0,
    out = 0,
    work = 0
  for (let i = 0; i < 4; i++) {
    const { side: s, front } = wheels[i],
      ox = s * t.track,
      along = front ? t.front : -t.rear
    const rest = (t.mass * g * (front ? t.rear : t.front)) / base / 2 + press * (front ? 0.21 : 0.29)
    const load = Math.max(
      60,
      rest + (front ? -long : long) - s * side * (front ? t.rollFront : 1 - t.rollFront),
    )
    const soft = surface(c.d + ox * ct - along * st, c.z - ox * st - along * ct).loose
    loose += soft / 4
    const mu =
      (front ? t.gripFront : t.gripRear) *
      mix(1, t.gravel, soft) *
      (1 - t.overload * clamp(load / rest - 1, -1, 1.5)) *
      (input.hand && !front ? 1 + s * c.tail * t.uneven : 1)

    // Speed of the contact patch in the wheel's own frame.
    const vu = u - c.turn * ox,
      vw = w + c.turn * along
    const c1 = front ? cd : 1,
      s1 = front ? sd : 0
    const vx = vu * c1 + vw * s1,
      vy = -vu * s1 + vw * c1
    const pace = Math.max(Math.abs(vx), 3)
    const grip = (omega) => {
      const sx = (omega * radius - vx) / pace,
        sy = -vy / pace,
        nx = sx / t.peakSpin,
        ny = sy / t.peakAngle,
        slip = Math.hypot(nx, ny)
      if (slip < 1e-9) return [0, 0, 0, sx]
      // Below the peak each direction builds at its own rate; a sliding tyre
      // simply drags against the way it slides.
      const blend = ramp(1, 3, slip),
        plain = Math.hypot(sx, sy),
        force = mu * load * bite(slip)
      return [force * mix(nx / slip, sx / plain, blend), force * mix(ny / slip, sy / plain, blend), slip, sx]
    }
    // Wheel speed, solved implicitly because a tyre is far stiffer than a wheel is heavy.
    let [f, , , sx] = grip(c.omega[i])
    const mass = t.wheel + (front || input.hand ? 0 : 0.5 * t.engine * ratio * ratio * (c.shift ? 0.1 : 1))
    const firm = Math.max(200, Math.abs(f / (sx * pace || 1)))
    const heavy = mass + dt * radius * radius * firm
    const drive = front ? 0 : twist / 2 + s * split
    let next = c.omega[i] + (dt * (drive - radius * f)) / heavy
    const anti = ramp(-0.22, -0.1, sx * Math.sign(vx || 1)) // ABS on the foot brake only
    const stop =
      (brake * t.brake * (front ? t.balance : 1 - t.balance) * (speed > 2 ? anti : 1) +
        (input.hand && !front ? t.handbrake : 0) +
        hold[i]) *
      dt
    next = Math.abs(next) <= stop / heavy ? 0 : next - (Math.sign(next) * stop) / heavy
    c.omega[i] = next
    c.angle[i] += next * dt
    const [fx1, fy1, slip] = grip(next)
    c.skid[i] = ramp(1.15, 2.6, slip) * ramp(1, 5, Math.hypot(next * radius - vx, vy))
    if (!front) ((out = Math.max(out, Math.abs(vy) / pace)), (work = Math.max(work, slip)))

    const pu = fx1 * c1 - fy1 * s1,
      pw = fx1 * s1 + fy1 * c1
    fu += pu
    fw += pw
    mz += along * pw - ox * pu
  }
  c.loose = loose
  c.work = work
  c.over = Math.max(0, spinning)
  c.slide = Math.max(ramp(0.16, 0.32, out) * ramp(3, 7, speed), input.hand ? ramp(3, 7, speed) : 0)

  // Air, rolling drag and hills.
  const climb = (height(c.z - 0.5) - height(c.z + 0.5)) * ct
  const drag = 0.43 * speed + 2600 * loose * Math.min(1, 1 / Math.max(1, speed))
  let ax = (fu - drag * u - Math.sign(u) * Math.min(1, Math.abs(u)) * 190) / t.mass - g * climb,
    ay = (fw - drag * w) / t.mass
  c.vx += (fx * ax + rx * ay) * dt
  c.vz += (fz * ax + rz * ay) * dt
  c.turn += (mz / t.inertia - c.turn * 0.35) * dt
  if (speed < 0.35 && gas < 0.05) {
    c.vx = c.vz = 0
    c.turn *= Math.exp(-20 * dt)
    c.omega.fill(0)
    ax = ay = 0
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
      j = (-1.18 * into) / (1 / tune.mass + (arm * arm) / tune.inertia)
    c.vx += (nx * j) / tune.mass
    c.vz += (nz * j) / tune.mass
    c.turn -= (arm * j * 0.55) / tune.inertia
    const tx = -nz,
      tz = nx,
      along = vx * tx + vz * tz,
      grip = clamp((-along * tune.mass) / 4, -0.28 * j, 0.28 * j)
    c.vx += (tx * grip) / tune.mass
    c.vz += (tz * grip) / tune.mass
    c.hit = Math.max(c.hit, -into)
    c.scrape = Math.min(1, Math.abs(along) / 12)
  }
  Object.assign(c, locate(c.x, c.wz, c.z))
}
