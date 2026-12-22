// The road is a closed loop in z: every shape below repeats every `loop` metres,
// so the drive never ends. Forward is -z, the sea is on the right (+d).
export const loop = 1200,
  span = 100, // one streamed segment
  half = 9.6, // asphalt half width
  sea = -26
const tau = (2 * Math.PI) / loop
export const mod = (a, n) => ((a % n) + n) % n
export const centre = (z) => 46 * Math.sin(tau * z) + 17 * Math.sin(2 * tau * z + 1.1)
export const slope = (z) => tau * (46 * Math.cos(tau * z) + 34 * Math.cos(2 * tau * z + 1.1))
export const height = (z) => 2.6 * Math.sin(tau * z + 0.6) + 0.9 * Math.sin(3 * tau * z)
// World point at lateral offset d and height h above the road surface.
export function place(d, z, h = 0, out = []) {
  const s = slope(z),
    k = 1 / Math.hypot(1, s)
  out[0] = centre(z) + d * k
  out[1] = height(z) + h
  out[2] = z - d * s * k
  return out
}
// The road position (z along it, d across it) of a world point, from a nearby guess.
export function locate(x, wz, z = wz) {
  for (let i = 0; i < 4; i++) {
    const s = slope(z)
    z += ((x - centre(z)) * s + wz - z) / (1 + s * s)
  }
  const s = slope(z)
  return { z, d: (x - centre(z) - (wz - z) * s) / Math.hypot(1, s) }
}
// Height of the drivable ground and how loose it is: 0 asphalt, 1 gravel.
const verge = [
  [
    [half + 0.05, -0.03],
    [half + 1.6, -0.12],
    [half + 3, -0.45],
  ],
  [
    [half + 0.05, -0.03],
    [half + 1.3, -0.3],
    [half + 2.2, -0.42],
    [half + 3.2, 0.1],
  ],
]
export function surface(d, z) {
  const base = height(z),
    a = Math.abs(d)
  if (a <= half) return { h: base, loose: 0 }
  const v = verge[d > 0 ? 0 : 1]
  let i = 0
  while (i < v.length - 2 && a > v[i + 1][0]) i++
  const t = Math.min(1, Math.max(0, (a - v[i][0]) / (v[i + 1][0] - v[i][0])))
  return { h: base + v[i][1] + (v[i + 1][1] - v[i][1]) * t, loose: Math.min(1, (a - half) / 0.25) }
}
// Where a car's corner meets the guardrail and the rock face.
export const walls = { right: half + 0.96, left: -(half + 2.75) }
export const yaw = (z) => Math.atan(slope(z))
export const pitch = (z) => Math.atan((height(z - 0.5) - height(z + 0.5)) / 1)

const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const ease = (t) => t * t * t * (t * (t * 6 - 15) + 10)
// Smooth noise in -1..1 that repeats in z; n is the number of cells per loop.
export function noise(x, y, z, n) {
  const c = loop / n
  x /= c
  y /= c
  z /= c
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  const u = ease(x - i),
    v = ease(y - j),
    w = ease(z - k)
  const a = mod(k, n),
    b = mod(k + 1, n)
  const mix = (p, q, t) => p + (q - p) * t
  const face = (m) =>
    mix(mix(hash(i, j, m), hash(i + 1, j, m), u), mix(hash(i, j + 1, m), hash(i + 1, j + 1, m), u), v)
  return mix(face(a), face(b), w) * 2 - 1
}
export function rough(x, y, z, n, octaves, ridge = false) {
  let s = 0,
    a = 0.5
  for (let i = 0; i < octaves; i++) {
    const v = noise(x + i * 13.7, y - i * 9.1, z, n)
    s += a * (ridge ? 1 - 2 * Math.abs(v) : v)
    a *= 0.5
    n *= 2
  }
  return s
}
export const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
// How far the bluff reaches before it falls into the sea, and the cutting height.
export const bluff = (z) => 17 + 120 * step(0.05, 0.62, noise(3.3, 0, z, 6)) + 9 * noise(9, 0, z, 24)
export const cutting = (z) => 5 + 15 * step(-0.35, 0.55, noise(20, 5, z, 9)) + 3 * noise(2, 7, z, 40)

// Cross-section on each side as [offset, height, rockiness, gravel].
function rightProfile(z) {
  const w = bluff(z),
    drop = sea - 3 - height(z)
  return [
    [half - 0.15, -0.03, 0, 1],
    [half + 1.6, -0.12, 0, 1],
    [half + 3, -0.45, 0, 0.5],
    [half + 6, -1.3, 0, 0],
    [half + 6 + (w - 17) * 0.5, -1.6 - w * 0.03, 0, 0],
    [half + w * 0.94, -3 - w * 0.06, 0.25, 0],
    [half + w + 3, -7 - w * 0.07, 1, 0],
    [half + w + 10, drop * 0.62 - 3, 1, 0],
    [half + w + 19, drop * 0.93, 1, 0],
    [half + w + 34, drop - 2, 1, 0],
  ]
}
function leftProfile(z) {
  const c = cutting(z),
    hill = 46 + 20 * noise(5, 1, z, 7)
  return [
    [-(half - 0.15), -0.03, 0, 1],
    [-(half + 1.3), -0.3, 0, 1],
    [-(half + 2.2), -0.42, 0, 0.8],
    [-(half + 3.2), 0.1, 0.5, 0.2],
    [-(half + 4.2 + c * 0.1), c * 0.4, 1, 0],
    [-(half + 5.4 + c * 0.36), c * 0.93, 1, 0],
    [-(half + 8 + c * 0.55), c + 1, 0.4, 0],
    [-(half + 34 + c), c + 10 + hill * 0.14, 0, 0],
    [-(half + 100), c + 14 + hill * 0.62, 0, 0],
    [-(half + 230), c + 22 + hill * 1.5, 0, 0],
  ]
}
const across = [
  [
    0, 0.1, 0.35, 0.7, 1.05, 1.5, 1.95, 2.4, 2.8, 3.2, 3.6, 4, 4.15, 4.3, 4.45, 4.6, 4.75, 4.9, 5.05, 5.2,
    5.35, 5.5, 5.65, 5.8, 5.95, 6.1, 6.25, 6.4, 6.55, 6.7, 6.85, 7, 7.12, 7.24, 7.36, 7.48, 7.6, 7.75, 7.9,
    8.1, 8.4, 9,
  ],
  [
    0, 0.1, 0.35, 0.7, 1, 1.5, 2, 2.35, 2.7, 3, 3.15, 3.3, 3.45, 3.6, 3.75, 3.9, 4.05, 4.2, 4.35, 4.5, 4.65,
    4.8, 4.95, 5.1, 5.3, 5.5, 5.75, 6, 6.12, 6.24, 6.36, 6.48, 6.6, 6.72, 6.84, 7, 7.15, 7.3, 7.5, 7.7, 7.85,
    8, 8.2, 8.4, 8.6, 8.8, 9,
  ],
]
export const columns = (side, coarse) =>
  coarse ? across[side].filter((_, i, a) => i % 2 === 0 || i === a.length - 1) : across[side]
const lerp = (a, b, t) => a + (b - a) * t
// A point of the ground: side 0 is the sea side, 1 the hill side; u runs along
// the profile. Returns world position plus rock and gravel weights.
export function ground(side, u, z, out = []) {
  const p = side ? leftProfile(z) : rightProfile(z),
    i = Math.min(p.length - 2, Math.floor(u)),
    t = u - i
  const a = p[i],
    b = p[i + 1]
  let d = lerp(a[0], b[0], t),
    h = lerp(a[1], b[1], t)
  const rock = lerp(a[2], b[2], t),
    gravel = lerp(a[3], b[3], t)
  // Push the surface along its normal so cuttings get ledges and overhangs.
  let nx = -(b[1] - a[1]),
    ny = b[0] - a[0]
  if (ny < 0) ((nx = -nx), (ny = -ny))
  const k = 1 / Math.hypot(nx, ny)
  const far = step(2, 4, u)
  const big = rough(d, h, z, 60, 4, true) * 2.6 + rough(d + 40, h * 2.2, z, 260, 3, true) * 0.9
  const soft = rough(d, 0, z, 34, 4) * (0.35 + Math.min(9, Math.abs(d) * 0.045))
  const push = far * rock * (big + 0.4)
  d += nx * k * push
  h += ny * k * push + far * (1 - rock * 0.7) * soft
  place(d, z, h, out)
  out[3] = rock
  out[4] = gravel
  out[5] = d
  return out
}
