import * as T from './three.js'
import { mergeGeometries } from './utils.js'

// The M4 shell. Metres, +Y up, nose toward -Z, on the shared wheelbase.
// Three smooth surfaces describe the car: a band that wraps the front, side
// and rear, a lid (hood, shoulders, deck) and the greenhouse. Openings are
// cut from those surfaces, so glass, lamps and grilles follow the body and
// reflections run unbroken across every shut line. One half is modelled and
// then mirrored.
const { smoothstep, lerp, clamp } = T.MathUtils
const bell = (x, w) => Math.exp(-((x / w) ** 2))
const axles = [-1.48, 1.48]
export const archRadius = 0.427

// Shape-preserving cubic through [position, value] stations.
export function curve(rows) {
  const slope = rows
    .slice(1)
    .map((r, i) => (r[1] - rows[i][1]) / (r[0] - rows[i][0]))
  const tangent = rows.map((_, i) => {
    if (!i) return slope[0]
    if (i === slope.length) return slope[i - 1]
    const a = slope[i - 1],
      b = slope[i]
    return a * b <= 0 ? 0 : 2 / (1 / a + 1 / b)
  })
  return (x) => {
    if (x <= rows[0][0]) return rows[0][1]
    if (x >= rows.at(-1)[0]) return rows.at(-1)[1]
    const j = rows.findIndex((r) => r[0] > x),
      i = j - 1,
      span = rows[j][0] - rows[i][0],
      t = (x - rows[i][0]) / span,
      s = 1 - t
    return (
      s * s * (1 + 2 * t) * rows[i][1] +
      t * t * (3 - 2 * t) * rows[j][1] +
      span * (s * s * t * tangent[i] - s * t * t * tangent[j])
    )
  }
}

// ---- Plan outline, by arc length from the centre of the nose ----
const outline = [
  [0, -2.385],
  [0.3, -2.374],
  [0.57, -2.335],
  [0.765, -2.25],
  [0.878, -2.09],
  [0.93, -1.83],
  [0.952, -1.48],
  [0.95, -1.05],
  [0.94, -0.5],
  [0.94, 0.1],
  [0.95, 0.7],
  [0.968, 1.2],
  [0.972, 1.5],
  [0.958, 1.82],
  [0.915, 2.06],
  [0.82, 2.235],
  [0.62, 2.33],
  [0.32, 2.366],
  [0, 2.375],
]
const mirrorEnds = (p) => [
  [-p[1][0], p[1][1]],
  ...p,
  [-p.at(-2)[0], p.at(-2)[1]],
]
const planCurve = new T.CatmullRomCurve3(
  mirrorEnds(outline).map(([x, z]) => new T.Vector3(x, 0, z)),
  false,
  'centripetal',
)
const plan = []
{
  const n = 1800,
    first = 1 / (outline.length + 1)
  let s = 0,
    last
  for (let i = 0; i <= n; i++) {
    const p = planCurve.getPoint(lerp(first, 1 - first, i / n))
    if (last) s += p.distanceTo(last)
    plan.push([s, p.x, p.z])
    last = p
  }
}
export const girth = plan.at(-1)[0]
// Outward normals are stored per sample and interpolated: any step in them
// would show up as a stair in the reflections.
plan.forEach((p, i) => {
  const a = plan[Math.max(0, i - 20)],
    b = plan[Math.min(plan.length - 1, i + 20)],
    l = Math.hypot(b[1] - a[1], b[2] - a[2])
  p.push((b[2] - a[2]) / l, -(b[1] - a[1]) / l)
})
for (const [i, z] of [
  [0, -1],
  [plan.length - 1, 1],
])
  plan[i].splice(3, 2, 0, z)
for (let i = 1; i < 20; i++)
  for (const [end, j] of [
    [plan[0], i],
    [plan.at(-1), plan.length - 1 - i],
  ]) {
    const anchor = plan[end === plan[0] ? 20 : plan.length - 21],
      nx = (anchor[3] * i) / 20
    plan[j].splice(3, 2, nx, end[4] * Math.sqrt(1 - nx * nx))
  }
function around(s) {
  s = clamp(s, 0, girth)
  let lo = 0,
    hi = plan.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (plan[mid][0] <= s) lo = mid
    else hi = mid
  }
  const a = plan[lo],
    b = plan[hi],
    t = (s - a[0]) / (b[0] - a[0])
  const nx = lerp(a[3], b[3], t),
    nz = lerp(a[4], b[4], t)
  return { x: lerp(a[1], b[1], t), z: lerp(a[2], b[2], t), nx, nz }
}
// Arc length of the side of the car at a longitudinal station.
export const sideAt = curve(
  plan
    .filter(([, x, z], i) => i % 30 === 0 && x > 0.5 && Math.abs(z) < 2.3)
    .map(([s, , z]) => [z, s]),
)
// Arc length of the front (or rear) face at a lateral offset.
const frontAt = curve(
  plan
    .filter(([, x, z], i) => i % 20 === 0 && z < -2.05)
    .map(([s, x]) => [x, s]),
)
export const rearAt = curve(
  plan
    .filter(([, x, z], i) => i % 20 === 0 && z > 2.06)
    .map(([s, x]) => [x, s])
    .reverse(),
)

// ---- Lid height ----
const spine = curve([
  [-2.4, 0.735],
  [-2.25, 0.79],
  [-2.05, 0.838],
  [-1.7, 0.884],
  [-1.2, 0.921],
  [-0.6, 0.93],
  [0.2, 0.945],
  [1, 0.975],
  [1.5, 1.0],
  [1.75, 1.008],
  [2.05, 1.004],
  [2.25, 0.992],
  [2.4, 0.965],
])
const crown = curve([
  [-2.4, 0.03],
  [-1.9, 0.055],
  [-1.2, 0.05],
  [0, 0.03],
  [1.2, 0.045],
  [1.9, 0.045],
  [2.4, 0.02],
])
export function top(x, z) {
  const u = Math.abs(x)
  let y = spine(z) - crown(z) * (u / 0.93) ** 2.4
  // Two hood creases run from the kidneys to the windscreen pillars, with a
  // shallow valley outside each and a raised centre between them.
  const hood = smoothstep(z, -2.34, -1.95) * (1 - smoothstep(z, -1.32, -1.08))
  if (hood) {
    const ridge = 0.235 + 0.27 * smoothstep(z, -2.35, -1.15),
      d = u - ridge
    y +=
      hood *
      (0.017 / (1 + Math.exp(d / 0.02)) +
        0.008 * bell(d, 0.045) -
        0.012 * bell(d - 0.1, 0.075))
  }
  // Fender crowns stand proud of the hood; the rear haunches rise into the deck.
  y += 0.026 * bell(u - 0.83, 0.12) * bell(z + 1.5, 0.52)
  y += 0.03 * bell(u - 0.86, 0.13) * bell(z - 1.42, 0.55)
  return y
}
const roll = (s) => {
  const { nx } = around(s)
  return lerp(0.036, 0.062, nx * nx)
}

const waistAt = (z) => 0.775 + 0.026 * z

// ---- Band: outward offset from the plan outline ----
function sculpt(p, y) {
  const side = p.nx * p.nx,
    front = p.nz < 0 ? 1 - side : 0,
    rear = p.nz > 0 ? 1 - side : 0
  let o = 0
  // Doors: shoulder line, hollow flank and a lower crease kicking up aft.
  const waist = waistAt(p.z),
    w = y - waist,
    body = bell(p.z - 0.05, 1.75)
  o +=
    side *
    (0.016 * Math.exp(-Math.hypot(w, 0.012) / 0.05) -
      (w > 0 ? 0.95 * w * w : 0))
  o -= side * 0.03 * body * bell(y - 0.55, 0.13)
  const kick = y - (0.335 + 0.12 * smoothstep(p.z, -0.5, 1.15))
  o +=
    side *
    0.02 *
    bell(p.z - 0.15, 0.95) *
    Math.exp(-Math.hypot(kick, 0.018) / 0.055)
  o -= side * 0.5 * Math.max(0, 0.27 - y) ** 1.6
  // Flared arches fade into the panels and end in a flat rolled lip.
  for (const [i, z] of axles.entries()) {
    const r = Math.hypot(p.z - z, y - 0.36),
      reach = i ? 0.33 : 0.27
    const f = 1 - smoothstep(r, archRadius + 0.028, archRadius + reach)
    o += side * f * (i ? 0.062 : 0.058)
  }
  // Nose: the kidney surround leads, with the hood edge laid back above it
  // and the chin tucked under. Outer corners fall away toward the fenders.
  if (front) {
    o -=
      front *
      (0.85 * Math.max(0, y - 0.5) ** 2 + 0.9 * Math.max(0, 0.27 - y) ** 1.5)
    o +=
      front *
      0.034 *
      (1 - smoothstep(p.x, 0.2, 0.36)) *
      smoothstep(y, 0.2, 0.34)
    o -= front * 0.02 * bell(y - 0.585, 0.045) * smoothstep(p.x, 0.32, 0.45)
    o += front * 0.02 * bell(y - 0.47, 0.05) * smoothstep(p.x, 0.3, 0.6)
  }
  // Tail: a lip along the deck, a hollow lamp band and a full bumper.
  if (rear) {
    o += rear * 0.012 * bell(y - 0.955, 0.03)
    o -=
      rear * 0.034 * smoothstep(y, 0.56, 0.68) * (1 - smoothstep(y, 0.86, 0.97))
    o += rear * 0.02 * bell(y - 0.5, 0.1)
    o -= rear * 0.6 * Math.max(0, 0.36 - y) ** 1.5
  }
  return o
}
const sill = 0.17
const bandTop = (s) => {
  const p = around(s)
  return top(p.x, p.z) - roll(s)
}
// A point on the band. depth is measured inward along the outline normal.
export function band(s, y, depth = 0) {
  const p = around(s),
    o = sculpt(p, y) - depth
  return new T.Vector3(Math.max(0, p.x + p.nx * o), y, p.z + p.nz * o)
}
// j below 1 sweeps the rolled shoulder by angle; 1 to 2 runs to the spine.
function lid(s, j) {
  const e = band(s, bandTop(s)),
    axis = clamp(e.z, -2.02, 1.98),
    r = roll(s),
    length = Math.hypot(e.x, e.z - axis)
  const d =
    j < 1 ? r * (1 - Math.cos((j * Math.PI) / 2)) : lerp(r, length, j - 1)
  const k = d / length,
    x = e.x * (1 - k),
    z = lerp(e.z, axis, k),
    u = 1 - Math.min(1, d / r)
  // Meet the band exactly, then settle onto the height field.
  const edge = e.y + r - top(e.x, e.z),
    fall = r * (1 - Math.sqrt(1 - u * u))
  return new T.Vector3(x, top(x, z) - fall + edge * u, z)
}

// A flat plate hugging the body from arc length a to b: splitter, skirts.
// inner and outer are depths along the outline normal; ends taper in.
export function plate(a, b, y, inner, outer, thick = 0.016, n = 24) {
  const pos = [],
    ring = (i) => {
      const t = i / n,
        ease = Math.min(1, Math.min(a > 0 ? t : 1, b < girth ? 1 - t : 1) * 7),
        s = lerp(a, b, t),
        out = lerp(inner, outer, ease)
      return [
        [inner, 0],
        [out, 0],
        [out, thick],
        [inner, thick],
      ].map(([d, up]) => band(s, y, d).add(new T.Vector3(0, up, 0)))
    }
  let last = ring(0)
  for (let i = 1; i <= n; i++) {
    const next = ring(i)
    for (let k = 0; k < 4; k++) {
      const [p, q, r, t] = [
        last[k],
        last[(k + 1) % 4],
        next[k],
        next[(k + 1) % 4],
      ]
      for (const v of [p, r, q, q, r, t]) pos.push(v.x, v.y, v.z)
    }
    last = next
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}
// A spoiler that follows the trailing edge of the boot and lifts at its ends.
function spoiler(height, chord) {
  const pos = [],
    ring = (x) => {
      const p = around(rearAt(x)),
        end = 1 - smoothstep(x, 0.76, 0.86),
        z = p.z - 0.012,
        h = 0.008 + height * end * (0.72 + 0.28 * smoothstep(x, 0.3, 0.74))
      const at = (d, up) => new T.Vector3(x, top(x, z - d) + up, z - d)
      return [
        at(0.004, -0.02),
        at(-0.012, h),
        at(0.002, h + 0.007),
        at(chord * 0.45, h * 0.42 + 0.003),
        at(chord, -0.002),
      ]
    }
  const xs = [...Array(23)].map((_, i) => (0.86 * i) / 22)
  let last = ring(0)
  for (const x of xs.slice(1)) {
    const next = ring(x)
    for (let k = 0; k < 4; k++)
      for (const v of [
        last[k],
        next[k],
        last[k + 1],
        last[k + 1],
        next[k],
        next[k + 1],
      ])
        pos.push(v.x, v.y, v.z)
    last = next
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

// ---- Greenhouse ----
const roofline = curve([
  [-1.17, 0.9],
  [-1.05, 0.965],
  [-0.8, 1.1],
  [-0.52, 1.243],
  [-0.28, 1.335],
  [0, 1.383],
  [0.28, 1.396],
  [0.58, 1.378],
  [0.88, 1.318],
  [1.18, 1.218],
  [1.45, 1.108],
  [1.68, 1.008],
  [1.8, 0.95],
])
const waistline = curve([
  [-1.17, 0.8],
  [-0.9, 0.83],
  [-0.4, 0.848],
  [0.3, 0.856],
  [0.9, 0.85],
  [1.35, 0.812],
  [1.8, 0.735],
])
// q runs 0-1 up the side, 1-2 around the roof rail and 2-3 to the centre.
export function cabin(z, q) {
  const h = roofline(z),
    w = waistline(z),
    base = Math.min(h - 0.004, top(w, z) - 0.035),
    H = h - base,
    lean = w - 0.4 * H,
    drop = Math.min(0.05, 0.16 * H)
  const A = [w, base],
    C = [lean, h - drop]
  const side = Math.hypot(A[0] - C[0], C[1] - A[1]),
    r = Math.min(0.1, 0.45 * side),
    a = 1 - r / side,
    b = r / lean
  const low = [lerp(A[0], C[0], a), lerp(A[1], C[1], a)]
  const over = (t) => [C[0] * (1 - t), h - drop * (1 - t) ** 2]
  const high = over(b)
  let x, y
  if (q <= 1) {
    x =
      lerp(A[0], low[0], q) +
      0.02 * Math.min(1, H * 2.4) * Math.sin((Math.PI * q) / 1.15)
    y = lerp(A[1], low[1], q)
  } else if (q <= 2) {
    const t = q - 1,
      s = 1 - t,
      bulge = 0.02 * Math.min(1, H * 2.4) * Math.sin(Math.PI / 1.15)
    x =
      s * s * (low[0] + bulge) +
      2 * s * t * (C[0] + bulge * 0.7) +
      t * t * high[0]
    y = s * s * low[1] + 2 * s * t * C[1] + t * t * high[1]
  } else [x, y] = over(lerp(b, 1, q - 2))
  // The windscreen and rear glass bow in plan like the real panes.
  const bow =
    -0.1 * (1 - smoothstep(z, -0.6, 0.1)) + 0.085 * smoothstep(z, 0.6, 1.3)
  return new T.Vector3(
    x,
    y,
    z + bow * (1 - Math.min(1, x / Math.max(0.05, lean)) ** 2),
  )
}

// ---- Meshing. Triangles carry position, normal and surface parameters ----
function sheet(us, vs, at, flip, fixNormal) {
  const n = us.length,
    m = vs.length,
    pos = [],
    par = [],
    idx = []
  for (const u of us)
    for (const v of vs) {
      const p = at(u, v)
      pos.push(p.x, p.y, p.z)
      par.push(u, typeof v === 'number' ? v : 0)
    }
  for (let i = 1; i < n; i++)
    for (let j = 1; j < m; j++) {
      const a = (i - 1) * m + j - 1,
        b = a + 1,
        c = a + m,
        d = c + 1
      idx.push(...(flip ? [a, b, c, b, d, c] : [a, c, b, b, c, d]))
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const N = g.attributes.normal,
    v = new T.Vector3()
  for (let i = 0; i < n * m; i++) {
    v.fromBufferAttribute(N, i)
    // Keep both halves tangent across the centreline.
    if (Math.abs(pos[i * 3]) < 1e-5) v.x = 0
    fixNormal?.(v, (i / m) | 0, i % m, pos[i * 3], pos[i * 3 + 2])
    v.normalize()
    N.setXYZ(i, v.x, v.y, v.z)
  }
  const tris = []
  for (const i of idx)
    tris.push([
      pos[i * 3],
      pos[i * 3 + 1],
      pos[i * 3 + 2],
      N.getX(i),
      N.getY(i),
      N.getZ(i),
      par[i * 2],
      par[i * 2 + 1],
    ])
  return { tris, normal: N, m }
}
// Split triangles where f changes sign. Returns [f < 0, f >= 0].
function cut(tris, f) {
  const inside = [],
    outside = []
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  for (let i = 0; i < tris.length; i += 3) {
    const t = [tris[i], tris[i + 1], tris[i + 2]],
      d = t.map(f)
    if (d.every((v) => v < 0)) inside.push(...t)
    else if (d.every((v) => v >= 0)) outside.push(...t)
    else {
      const parts = [[], []]
      for (let k = 0; k < 3; k++) {
        const j = (k + 1) % 3
        parts[d[k] < 0 ? 0 : 1].push(t[k])
        if (d[k] < 0 !== d[j] < 0) {
          const p = mix(t[k], t[j], d[k] / (d[k] - d[j]))
          parts[0].push(p)
          parts[1].push(p)
        }
      }
      for (const [k, poly] of parts.entries())
        for (let j = 2; j < poly.length; j++)
          (k ? outside : inside).push(poly[0], poly[j - 1], poly[j])
    }
  }
  return [inside, outside]
}
// Signed distance to a closed polygon, negative inside.
function polygon(points) {
  return (x, y) => {
    let best = Infinity,
      inside = false
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [ax, ay] = points[j],
        [bx, by] = points[i],
        dx = bx - ax,
        dy = by - ay
      const t = clamp(
        ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1),
        0,
        1,
      )
      best = Math.min(best, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2)
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
        inside = !inside
    }
    return (inside ? -1 : 1) * Math.sqrt(best)
  }
}
// Fillet the corners of a polygon and resample its edges.
function rounded(points, radius, gap = 0.03) {
  const out = [],
    n = points.length
  points.forEach((p, i) => {
    const a = points[(i + n - 1) % n],
      b = points[(i + 1) % n],
      r = p[2] ?? radius
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]),
      lb = Math.hypot(b[0] - p[0], b[1] - p[1])
    const ta = Math.min(0.48, r / la),
      tb = Math.min(0.48, r / lb)
    const s = [lerp(p[0], a[0], ta), lerp(p[1], a[1], ta)],
      e = [lerp(p[0], b[0], tb), lerp(p[1], b[1], tb)]
    for (let k = 0; k <= 5; k++) {
      const t = k / 5,
        u = 1 - t
      out.push([
        u * u * s[0] + 2 * u * t * p[0] + t * t * e[0],
        u * u * s[1] + 2 * u * t * p[1] + t * t * e[1],
      ])
    }
  })
  const dense = []
  out.forEach((p, i) => {
    const q = out[(i + 1) % out.length],
      k = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / gap))
    for (let j = 0; j < k; j++)
      dense.push([lerp(p[0], q[0], j / k), lerp(p[1], q[1], j / k)])
  })
  return dense
}
function geometry(tris, depth = 0) {
  const g = new T.BufferGeometry()
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      tris.flatMap((t) => [
        t[0] - t[3] * depth,
        t[1] - t[4] * depth,
        t[2] - t[5] * depth,
      ]),
      3,
    ),
  )
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      tris.flatMap((t) => [t[3], t[4], t[5]]),
      3,
    ),
  )
  return g
}
export function mirrored(g) {
  const m = g.clone().scale(-1, 1, 1)
  for (const a of Object.values(m.attributes))
    for (let i = 0; i < a.count; i += 3) {
      const p = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]
      a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2))
      a.setXYZ(i + 2, ...p)
    }
  return m
}
const range = (a, b, n) =>
  Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n))
const grid = (list) =>
  [...new Set(list.map((v) => Math.round(v * 1e5) / 1e5))].sort((a, b) => a - b)

export function sculptM4() {
  // Every finished piece, grouped by material and by the panel it moves with.
  const out = { body: {}, hood: {}, deck: {}, lip: {}, duck: {}, cabin: {} }
  const put = (panel, mat, g) => {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    ;(out[panel][mat] ??= []).push(g)
  }
  const pipe = (panel, mat, points, radius, closed = false, sides = 5) => {
    const c = new T.CatmullRomCurve3(points, closed, 'catmullrom', 0.3)
    put(
      panel,
      mat,
      new T.TubeGeometry(c, Math.max(6, points.length), radius, sides, closed),
    )
  }
  const box = (panel, mat, p, size, rot = [0, 0, 0]) =>
    put(
      panel,
      mat,
      new T.BoxGeometry(...size)
        .rotateX(rot[0])
        .rotateY(rot[1])
        .rotateZ(rot[2])
        .translate(...p),
    )
  const ball = (panel, mat, p, size, rot = [0, 0, 0], power = 1) => {
    const g = new T.SphereGeometry(1, 20, 12),
      a = g.attributes.position
    const soft = (v) => Math.sign(v) * Math.abs(v) ** power
    for (let i = 0; i < a.count; i++)
      a.setXYZ(i, soft(a.getX(i)), soft(a.getY(i)), soft(a.getZ(i)))
    g.scale(...size)
    g.computeVertexNormals()
    put(
      panel,
      mat,
      g
        .rotateX(rot[0])
        .rotateY(rot[1])
        .rotateZ(rot[2])
        .translate(...p),
    )
  }

  // Band and lid grids are denser around the arches, lamps and corners.
  const ss = grid([
    ...range(0, girth, 104),
    ...axles.flatMap((z) => range(sideAt(z) - 0.47, sideAt(z) + 0.47, 32)),
    ...range(sideAt(-1.0), sideAt(-0.85), 8),
    ...range(girth - 0.985, girth - 0.895, 7),
  ])
  const vs = grid([...range(0, 0.79, 30), ...range(0.79, 1, 8)]),
    ks = [...range(0, 1, 7), ...range(1, 2, 26).slice(1)]
  // One row runs exactly along the shoulder crease, and normals come from the
  // surface itself, so reflections stay clean where the mesh is coarse.
  const height = (s, v) => {
    const roof = bandTop(s),
      mid = Math.min(waistAt(around(s).z), roof - 0.035)
    return v < 0.79
      ? lerp(sill, mid, v / 0.79)
      : lerp(mid, roof, (v - 0.79) / 0.21)
  }
  const wall = sheet(
    ss,
    vs,
    (s, v) => band(s, height(s, v)),
    true,
    (n, i, j) => {
      const s = clamp(ss[i], 0.003, girth - 0.003),
        y = height(ss[i], vs[j]),
        e = 0.003
      const along = band(s + e, y).sub(band(s - e, y)),
        up = band(s, y + e).sub(band(s, y - e))
      n.copy(up.cross(along))
      if (ss[i] < 1e-6 || ss[i] > girth - 1e-6) n.x = 0
    },
  )
  const cover = sheet(ss, ks, lid, true, (v, i, j, x, z) => {
    const e = 0.004
    if (ks[j] > 1.001)
      v.set(top(x - e, z) - top(x + e, z), 2 * e, top(x, z - e) - top(x, z + e))
    else {
      const s = clamp(ss[i], e, girth - e),
        j0 = Math.max(0, ks[j] - 0.02),
        j1 = Math.min(1, ks[j] + 0.02)
      const along = lid(s + e, ks[j]).sub(lid(s - e, ks[j])),
        inward = lid(s, j1).sub(lid(s, j0))
      v.copy(inward.cross(along))
    }
    if (v.y < 0) v.negate()
    if (Math.abs(x) < 1e-5) v.x = 0
  })
  // Share normals along the shoulder so the highlight rolls over it.
  const seam = new Map()
  ss.forEach((s, i) => {
    const a = new T.Vector3().fromBufferAttribute(
        wall.normal,
        i * wall.m + wall.m - 1,
      ),
      b = new T.Vector3().fromBufferAttribute(cover.normal, i * cover.m)
    seam.set(s, a.add(b).normalize())
  })
  for (const t of wall.tris) {
    // Second parameter becomes the real height, so openings use metres.
    const edge = t[7] > 1 - 1e-6 && seam.get(t[6])
    if (edge) ((t[3] = edge.x), (t[4] = edge.y), (t[5] = edge.z))
    t[7] = t[1]
  }
  for (const t of cover.tris) {
    const edge = t[7] < 1e-6 && seam.get(t[6])
    if (edge) ((t[3] = edge.x), (t[4] = edge.y), (t[5] = edge.z))
  }

  let shell = wall.tris
  // Cut an outline (arc length, height) out of the band. The removed skin
  // drops back as the floor of the recess, with a wall around its edge.
  function opening(
    points,
    { depth = 0.05, floor, wallMat = floor, rim, rimSize = 0.004 },
  ) {
    const f = polygon(points)
    // Only skin near the outline needs the exact distance.
    const box = [0, 1].flatMap((k) => {
      const v = points.map((p) => p[k])
      return [Math.min(...v) - 0.12, Math.max(...v) + 0.12]
    })
    const [inside, rest] = cut(shell, (t) =>
      t[6] < box[0] || t[6] > box[1] || t[7] < box[2] || t[7] > box[3]
        ? 1
        : f(t[6], t[7]),
    )
    shell = rest
    if (floor) put('body', floor, geometry(inside, depth))
    if (wallMat && depth) {
      const pos = []
      points.forEach((p, i) => {
        const q = points[(i + 1) % points.length]
        // Openings that cross the centreline continue on the other half.
        if ((p[0] <= 0 && q[0] <= 0) || (p[0] >= girth && q[0] >= girth)) return
        const [a, b, c, d] = [
          band(...p),
          band(...q),
          band(...p, depth),
          band(...q, depth),
        ]
        for (const v of [a, b, c, b, d, c]) pos.push(v.x, v.y, v.z)
      })
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.computeVertexNormals()
      // Outlines may wind either way; recess walls are seen from inside.
      put('body', wallMat, g)
      const back = g.clone()
      for (const a of Object.values(back.attributes))
        for (let i = 0; i < a.count; i += 3) {
          const x = [a.getX(i), a.getY(i), a.getZ(i)]
          a.setXYZ(i, a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1))
          a.setXYZ(i + 1, ...x)
        }
      back.computeVertexNormals()
      put('body', wallMat, back)
    }
    if (rim)
      pipe(
        'body',
        rim,
        points.map((p) => band(...p, -0.001)),
        rimSize,
        true,
      )
    return inside
  }
  // Lines are resampled before projection so they never dip under the skin.
  const trace = (points, step = 0.03, tension = 0.25) => {
    const c = new T.CatmullRomCurve3(
      points.map(([s, y]) => new T.Vector3(s, y, 0)),
      false,
      'catmullrom',
      tension,
    )
    return c
      .getSpacedPoints(Math.max(3, Math.ceil(c.getLength() / step)))
      .map((p) => [p.x, p.y])
  }
  const line = (panel, mat, points, radius, depth = 0, sides = 5) =>
    pipe(
      panel,
      mat,
      trace(points).map(([s, y]) => band(s, y, depth)),
      radius,
      false,
      sides,
    )

  // Wheel openings with a rolled lip.
  for (const z of axles) {
    const s0 = sideAt(z)
    ;[, shell] = cut(shell, (t) =>
      Math.abs(t[6] - s0) > 0.6
        ? 1
        : Math.hypot(t[2] - z, t[1] - 0.36) - archRadius,
    )
    const lip = [],
      inner = []
    for (let i = 0; i <= 36; i++) {
      const a = lerp(-0.47, Math.PI + 0.47, i / 36),
        y = 0.36 + archRadius * Math.sin(a)
      if (y < sill) continue
      // Solve the arc length whose sculpted point sits over this station.
      const at = z + archRadius * Math.cos(a)
      let s = sideAt(at)
      for (let k = 0; k < 4; k++) s += at - band(s, y).z
      const p = band(s, y)
      lip.push(p)
      inner.push(new T.Vector3(p.x - 0.07, p.y, p.z))
    }
    pipe(
      'body',
      'paint',
      lip.map((p) => new T.Vector3(p.x - 0.006, p.y, p.z)),
      0.007,
    )
    const pos = []
    for (let i = 1; i < lip.length; i++)
      for (const v of [
        lip[i - 1],
        inner[i - 1],
        lip[i],
        lip[i],
        inner[i - 1],
        inner[i],
      ])
        pos.push(v.x, v.y, v.z)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    put('body', 'rubber', g)
  }

  // ---- Front ----
  const F = (x) => frontAt(x)
  const kidney = rounded(
    [
      [F(0.03), 0.672, 0.02],
      [F(0.19), 0.694, 0.03],
      [F(0.258), 0.652, 0.035],
      [F(0.25), 0.5, 0.05],
      [F(0.205), 0.318, 0.04],
      [F(0.15), 0.27, 0.025],
      [F(0.036), 0.262, 0.02],
    ],
    0.04,
    0.02,
  )
  opening(kidney, {
    depth: 0.075,
    floor: 'rubber',
    wallMat: 'gloss',
    rim: 'gloss',
    rimSize: 0.0095,
  })
  const inKidney = polygon(kidney)
  // Paired horizontal bars, clipped to the frame.
  for (let i = 0; i < 9; i++)
    for (const [dy, r, mat] of [
      [0, 0.0065, 'gloss'],
      [0.0135, 0.0035, 'graphite'],
    ]) {
      const y = 0.3 + i * 0.0435 + dy
      const xs = range(0.0, 0.3, 60).filter((x) => inKidney(F(x), y) < -0.004)
      if (xs.length > 2)
        pipe(
          'body',
          mat,
          range(xs[0], xs.at(-1), 5).map((x) => band(F(x), y, 0.022)),
          r,
        )
    }
  const lamp = rounded(
    [
      [F(0.335), 0.628, 0.008],
      [F(0.35), 0.668, 0.012],
      [0.62, 0.686, 0.05],
      [0.9, 0.708, 0.05],
      [1.13, 0.744, 0.008],
      [1.1, 0.7, 0.03],
      [0.95, 0.638, 0.05],
      [0.66, 0.609, 0.04],
    ],
    0.03,
    0.02,
  )
  const lens = opening(lamp, {
    depth: 0.045,
    floor: 'gloss',
    wallMat: 'black',
    rim: 'rubber',
    rimSize: 0.0045,
  })
  put('body', 'lens', geometry(lens, 0.002))
  // Hooked light guides under dark projector lenses.
  for (const [s, y, w, h] of [
    [0.555, 0.645, 0.068, 0.023],
    [0.79, 0.663, 0.076, 0.026],
  ]) {
    const hook = [
      [s - w * 0.86, y + h * 1.0],
      [s - w * 0.98, y - h * 0.1],
      [s - w * 0.72, y - h * 0.86],
      [s + w * 0.3, y - h * 0.62],
      [s + w * 0.98, y - h * 0.4],
    ]
    pipe(
      'body',
      'white',
      trace(hook, 0.008, 0.02).map((p) => band(...p, 0.012)),
      0.0045,
    )
    const c = band(s, y + 0.003, 0.032),
      n = around(s),
      turn = Math.atan2(n.nx, n.nz)
    put(
      'body',
      'steel',
      new T.TorusGeometry(0.0185, 0.003, 6, 24)
        .rotateY(turn)
        .translate(c.x, c.y, c.z),
    )
    ball(
      'body',
      'graphite',
      [c.x, c.y, c.z],
      [0.0165, 0.0165, 0.012],
      [0, turn, 0],
    )
  }
  // Corner intakes, their fins and the lower grille.
  const intake = rounded(
    [
      [F(0.335), 0.258, 0.03],
      [F(0.37), 0.4, 0.03],
      [0.62, 0.452, 0.05],
      [0.9, 0.532, 0.015],
      [0.925, 0.44, 0.03],
      [0.86, 0.268, 0.04],
      [0.72, 0.232, 0.04],
    ],
    0.03,
    0.02,
  )
  opening(intake, {
    depth: 0.09,
    floor: 'rubber',
    wallMat: 'black',
    rim: 'black',
    rimSize: 0.006,
  })
  const inIntake = polygon(intake)
  for (let i = 0; i < 5; i++) {
    const y = 0.278 + i * 0.045,
      xs = range(0.35, 1, 90).filter(
        (s) => inIntake(s, y + (s - 0.6) * 0.1) < -0.006,
      )
    if (xs.length > 2)
      pipe(
        'body',
        'graphite',
        range(xs[0], xs.at(-1), 5).map((s) =>
          band(s, y + (s - 0.6) * 0.1, 0.03),
        ),
        0.0055,
      )
  }
  const chin = rounded(
    [
      [-0.05, 0.188],
      [-0.05, 0.236],
      [F(0.34), 0.236, 0.02],
      [F(0.3), 0.188, 0.02],
    ],
    0.005,
    0.02,
  )
  opening(chin, { depth: 0.05, floor: 'rubber', wallMat: 'black' })
  // Black splitter follows the chin around the corners.
  put('body', 'gloss', plate(0, 1.04, 0.15, 0.03, -0.034, 0.02))
  put('body', 'black', plate(0, 1.0, 0.128, 0.05, -0.05, 0.012))
  // Fender blade behind the front wheel.
  const vent = rounded(
    [
      [-0.985, 0.72, 0.01],
      [-0.865, 0.735, 0.01],
      [-0.93, 0.6, 0.02],
      [-0.955, 0.42, 0.01],
      [-0.985, 0.42, 0.01],
      [-0.97, 0.6, 0.02],
    ].map(([z, y, r]) => [sideAt(z), y, r]),
    0.01,
    0.02,
  )
  opening(vent, {
    depth: 0.03,
    floor: 'rubber',
    wallMat: 'gloss',
    rim: 'gloss',
    rimSize: 0.0035,
  })
  line(
    'body',
    'gloss',
    [
      [sideAt(-0.978), 0.665],
      [sideAt(-0.93), 0.672],
      [sideAt(-0.885), 0.69],
    ],
    0.008,
    0.004,
  )

  // ---- Rear ----
  const R = (x) => rearAt(x)
  const E = (d) => girth - d
  const tail = rounded(
    [
      [E(0.335), 0.788, 0.008],
      [E(0.36), 0.822, 0.012],
      [E(0.7), 0.846, 0.05],
      [E(1.0), 0.876, 0.05],
      [E(1.2), 0.866, 0.02],
      [E(1.17), 0.79, 0.03],
      [E(1.02), 0.725, 0.04],
      [E(0.8), 0.722, 0.04],
      [E(0.7), 0.762, 0.04],
    ],
    0.03,
    0.02,
  )
  const tailLens = opening(tail, {
    depth: 0.03,
    floor: 'rear',
    wallMat: 'black',
    rim: 'rubber',
    rimSize: 0.0045,
  })
  put('body', 'smoke', geometry(tailLens, 0.002))
  // An L of light: a slim arm along the deck that drops at the corner.
  for (const [r, d, mat] of [
    [0.0105, 0.008, 'red'],
    [0.0042, -0.003, 'hot'],
  ]) {
    line(
      'body',
      mat,
      [
        [E(0.37), 0.803],
        [E(0.55), 0.808],
        [E(0.76), 0.818],
        [E(0.96), 0.836],
        [E(1.1), 0.836],
        [E(1.12), 0.812],
        [E(1.06), 0.778],
        [E(0.95), 0.752],
        [E(0.83), 0.746],
      ],
      r,
      d,
    )
  }
  // Lower bumper insert, reflectors and boot shut line.
  const skirt = rounded(
    [
      [E(-0.05), 0.171],
      [E(-0.05), 0.392],
      [R(0.7), 0.392, 0.03],
      [R(0.755), 0.31, 0.03],
      [E(1.02), 0.268, 0.03],
      [E(1.12), 0.2, 0.01],
      [E(1.12), 0.171],
    ],
    0.004,
    0.02,
  )
  opening(skirt, { depth: 0.012, floor: 'gloss', wallMat: 'black' })
  line(
    'body',
    'graphite',
    [
      [E(0), 0.39],
      [R(0.35), 0.39],
      [R(0.66), 0.39],
      [R(0.705), 0.378],
      [R(0.75), 0.315],
      [R(0.79), 0.3],
      [E(1.03), 0.266],
      [E(1.11), 0.205],
    ],
    0.0075,
    -0.002,
  )
  // Diffuser floor and fins; the tailpipes are fitted with the shared parts.
  put('body', 'black', plate(E(0.86), girth, 0.142, 0.2, -0.006, 0.016))
  for (const x of [0.07, 0.205, 0.69])
    box(
      'body',
      'gloss',
      [x, 0.235, band(R(x), 0.24).z - 0.055],
      [0.015, 0.19, 0.16],
      [0.16, 0, 0],
    )
  const reflector = rounded(
    [
      [E(0.915), 0.41],
      [E(0.915), 0.6],
      [E(0.95), 0.605],
      [E(0.965), 0.42],
    ],
    0.012,
    0.02,
  )
  opening(reflector, {
    depth: 0.016,
    floor: 'rear',
    wallMat: 'black',
    rim: 'rubber',
    rimSize: 0.003,
  })
  line(
    'body',
    'red',
    [
      [E(0.932), 0.43],
      [E(0.934), 0.585],
    ],
    0.006,
    0.006,
  )
  line(
    'body',
    'rubber',
    [
      [R(0.645), 0.735],
      [R(0.62), 0.64],
      [R(0.55), 0.567],
      [R(0.42), 0.545],
      [R(0.2), 0.54],
      [E(0), 0.54],
    ],
    0.0032,
  )
  line(
    'body',
    'rubber',
    [
      [R(0.645), 0.725],
      [R(0.655), 0.79],
      [R(0.655), 0.86],
      [R(0.665), 0.935],
    ],
    0.0034,
    -0.003,
  )
  line(
    'body',
    'rubber',
    [
      [E(1.17), 0.8],
      [E(1.24), 0.72],
      [E(1.29), 0.62],
      [E(1.3), 0.53],
    ],
    0.0024,
  )
  for (const x of [0.24, 0.66]) {
    const p = band(R(x), 0.47),
      n = around(R(x))
    put(
      'body',
      'black',
      new T.CircleGeometry(0.0105, 16)
        .rotateY(Math.atan2(n.nx, n.nz))
        .translate(p.x + n.nx * 0.001, p.y, p.z + n.nz * 0.001),
    )
  }

  // ---- Sides ----
  const S = (z) => sideAt(z)
  line(
    'body',
    'rubber',
    [
      [S(-0.77), 0.83],
      [S(-0.79), 0.72],
      [S(-0.775), 0.5],
      [S(-0.74), 0.31],
      [S(-0.68), 0.245],
      [S(-0.4), 0.235],
      [S(0.2), 0.235],
      [S(0.6), 0.245],
      [S(0.72), 0.33],
      [S(0.79), 0.52],
      [S(0.8), 0.7],
      [S(0.775), 0.85],
    ],
    0.0032,
  )
  // Flush handle in a shallow cup.
  const cup = rounded(
    [
      [S(0.54), 0.79],
      [S(0.54), 0.826],
      [S(0.735), 0.832],
      [S(0.735), 0.796],
    ],
    0.016,
    0.02,
  )
  opening(cup, { depth: 0.012, floor: 'black', wallMat: 'black' })
  line(
    'body',
    'paint',
    [
      [S(0.55), 0.811],
      [S(0.64), 0.814],
      [S(0.725), 0.816],
    ],
    0.0095,
    0.002,
  )
  // Side skirt blade.
  put('body', 'gloss', plate(S(-1.03), S(1.03), 0.146, 0.04, -0.026, 0.032))
  put('body', 'paint', geometry(shell))

  // ---- Lid: hood, deck, cowl and the opening under the glass ----
  const hoodEdge = curve([
    [-2.3, 0.3],
    [-2.12, 0.5],
    [-1.85, 0.615],
    [-1.5, 0.685],
    [-1.1, 0.75],
  ])
  const hoodBack = (x) => -1.25 + 0.13 * (x / 0.75) ** 2
  const hoodFront = (x) => -2.255 + 0.3 * x * x
  const inHood = (x, z) =>
    Math.max(Math.abs(x) - hoodEdge(z), z - hoodBack(x), hoodFront(x) - z)
  const deckEdge = curve([
    [1.6, 0.6],
    [1.8, 0.665],
    [2.1, 0.69],
    [2.4, 0.69],
  ])
  const inDeck = (x, z) =>
    Math.max(Math.abs(x) - deckEdge(z), 1.7 + 0.03 * bell(x, 0.5) - z)
  const inCabin = (x, z) =>
    Math.max(Math.abs(x) - waistline(z) + 0.05, hoodBack(x) - z, z - 1.68)
  let rest = cover.tris
  for (const [panel, f] of [
    ['hood', inHood],
    ['deck', inDeck],
    [null, inCabin],
  ]) {
    const [inside, other] = cut(rest, (t) => f(t[0], t[2]))
    rest = other
    if (panel) put(panel, 'paint', geometry(inside))
  }
  put('body', 'paint', geometry(rest))
  const over = (x, z, d = 0) => new T.Vector3(x, top(x, z) + d, z)
  const fine = 0.0032
  const hoodLine = [
    ...range(0, 0.36, 6).map((x) => [x, hoodFront(x)]),
    ...range(-2.15, -1.2, 18).map((z) => [hoodEdge(z), z]),
    ...range(0.72, 0, 9).map((x) => [x, hoodBack(x)]),
  ]
  pipe(
    'hood',
    'rubber',
    hoodLine.map(([x, z]) => over(x, z)),
    fine,
  )
  pipe(
    'deck',
    'rubber',
    range(1.72, 2.28, 9).map((z) => over(deckEdge(z), z)),
    fine,
  )
  put('lip', 'black', spoiler(0.026, 0.1))
  put('duck', 'carbon', spoiler(0.07, 0.17))
  // Black cowl at the base of the screen.
  const cowl = []
  for (const x of range(0, 0.76, 16))
    cowl.push([
      over(x, hoodBack(x), -0.006),
      new T.Vector3(x, 0.905, hoodBack(x) + 0.17),
    ])
  const pos = []
  for (let i = 1; i < cowl.length; i++) {
    const [[a, b], [c, d]] = [cowl[i - 1], cowl[i]]
    for (const v of [a, c, b, c, d, b]) pos.push(v.x, v.y, v.z)
  }
  const cowlGeo = new T.BufferGeometry()
  cowlGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  cowlGeo.computeVertexNormals()
  put('body', 'black', cowlGeo)

  // ---- Greenhouse ----
  const zs = range(-1.17, 1.8, 74),
    qs = grid([...range(0, 1, 9), ...range(1, 2, 9), ...range(2, 3, 9)])
  const canopy = sheet(zs, qs, cabin, true)
  const screen = [1.62, -0.335],
    back = [1.7, 0.72]
  const frontGlass = (z, q) =>
    Math.max(screen[0] - q, z - screen[1] - 0.012 * (3 - q))
  const rearGlass = (z, q) => Math.max(back[0] - q, back[1] - z, z - 1.655)
  const roofTop = (z, q) => Math.max(1.4 - q, -0.36 - z, z - 0.75)
  // Side glass: belt, pillar and roof rail, closed by the kink at the rear.
  const belt = (z) => top(waistline(z), z) + 0.012
  const railQ = 0.96
  const dlo = [
    ...range(-0.86, 0.955, 26).map((z) => [z, belt(z)]),
    [1.03, 1.028],
    [1.095, 1.072],
    [1.135, 1.115],
    [1.13, 1.148],
    ...range(1.075, -0.86, 32)
      .map((z) => [z, cabin(z, railQ).y])
      .filter(([z, y]) => y > belt(z) + 0.004),
  ]
  const inSide = polygon(dlo)
  let frame = canopy.tris
  const panes = []
  let part
  ;[part, frame] = cut(frame, (t) => (t[7] > 1.05 ? 1 : inSide(t[6], t[1])))
  const [post, side] = cut(
    part,
    (t) => Math.abs(t[6] - 0.24 - 0.12 * (t[1] - 1.1)) - 0.034,
  )
  panes.push(side)
  put('cabin', 'gloss', geometry(post, 0.002))
  for (const f of [frontGlass, rearGlass]) {
    ;[part, frame] = cut(frame, (t) => f(t[6], t[7]))
    panes.push(part)
  }
  ;[part, frame] = cut(frame, (t) => roofTop(t[6], t[7]))
  put('cabin', 'roof', geometry(part))
  put('cabin', 'paint', geometry(frame))
  for (const p of panes) put('cabin', 'glass', geometry(p, 0.006))
  // Gaskets follow each pane.
  const surface = (z, y) => {
    let lo = 0,
      hi = 1
    for (let i = 0; i < 22; i++) {
      const m = (lo + hi) / 2
      if (cabin(z, m).y < y) lo = m
      else hi = m
    }
    return cabin(z, lo)
  }
  pipe(
    'cabin',
    'gloss',
    dlo.map(([z, y]) => surface(z, y)),
    0.0075,
    true,
  )
  pipe(
    'cabin',
    'gloss',
    range(-0.95, 1.05, 24).map((z) => surface(z, belt(z) - 0.004)),
    0.0105,
  )
  for (const [z0, z1, q] of [
    [-1.12, -0.35, screen[0]],
    [0.72, 1.655, back[0]],
  ])
    pipe(
      'cabin',
      'rubber',
      range(z0, z1, 18).map((z) => cabin(z, q)),
      0.0055,
    )
  for (const z of [-0.345, 0.72])
    pipe(
      'cabin',
      'rubber',
      range(1.5, 3, 12).map((q) => cabin(z, q)),
      0.005,
    )
  pipe(
    'cabin',
    'rubber',
    range(back[0], 3, 12).map((q) => cabin(1.655, q)),
    0.008,
  )
  // Carbon roof channel strips and shark-fin aerial.
  pipe(
    'cabin',
    'rubber',
    range(-0.35, 0.74, 14).map((z) => cabin(z, 1.4)),
    0.004,
  )
  // Heater lines and the high stop lamp behind the rear glass.
  for (const z of range(0.86, 1.56, 13))
    pipe(
      'cabin',
      'graphite',
      range(2.02, 3, 5).map((q) =>
        cabin(z, q).add(new T.Vector3(0, 0.0008, 0)),
      ),
      0.0011,
      false,
      3,
    )
  pipe(
    'cabin',
    'red',
    range(2.62, 3, 4).map((q) =>
      cabin(0.79, q).add(new T.Vector3(0, -0.012, 0)),
    ),
    0.0085,
  )

  // Mirrors: a housing on a slim pair of arms.
  ball(
    'cabin',
    'gloss',
    [1.075, 1.032, -0.7],
    [0.116, 0.064, 0.08],
    [0, -0.22, 0.05],
    0.7,
  )
  ball(
    'cabin',
    'silver',
    [1.064, 1.032, -0.626],
    [0.096, 0.05, 0.007],
    [0, -0.22, 0.05],
  )
  for (const y of [0.957, 0.985])
    pipe(
      'cabin',
      'gloss',
      [
        [0.85, y - 0.012, -0.72],
        [0.93, y, -0.725],
        [1.01, y + 0.018, -0.715],
      ].map((p) => new T.Vector3(...p)),
      0.0095,
    )

  // Wheel housings, floor and the exhaust hardware.
  for (const z of axles) {
    const liner = new T.CylinderGeometry(
      0.412,
      0.412,
      0.36,
      40,
      1,
      true,
      -Math.PI / 2,
      Math.PI,
    )
    liner
      .rotateY(Math.PI / 2)
      .scale(1, -1, 1)
      .rotateZ(Math.PI / 2)
    put('body', 'rubber', liner.translate(0.79, 0.36, z))
    box('body', 'black', [0.589, 0.483, z], [0.098, 0.6, 0.84])
  }
  box('body', 'black', [0.36, 0.165, 0], [0.72, 0.03, 4.3])

  // Mirror every half, then merge by panel and material.
  const done = {}
  for (const [panel, mats] of Object.entries(out)) {
    done[panel] = {}
    for (const [mat, list] of Object.entries(mats))
      done[panel][mat] = mergeGeometries([...list, ...list.map(mirrored)])
  }
  return done
}
