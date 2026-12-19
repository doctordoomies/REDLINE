// Generates tools/m4.sculta, the realistic M4 body, from a handful of
// measured stations. Run from the repository root:
//   node tools/m4.mjs && sculta eval --strict --scene --out m4.glb tools/m4.sculta
//
// Game frame: metres, X right, Y up, +Z towards the rear. Wheel centres sit
// at x ±0.874, y 0.36, z ±1.48, so the body keeps the existing wheels,
// hinges and garage animations. Proportions follow a current two-door
// sports coupe of this class; the styling (grille, lamps, vents) is REDLINE's own.
import { writeFileSync } from 'node:fs'

// z, bottom, half-width, shoulder, belt height, belt half-width, top (roof or
// hood/deck centreline), roof-edge half-width.
const keys = [
  [-2.37, 0.215, 0.74, 0.55, 0.585, 0.66, 0.6, 0.46],
  [-2.345, 0.165, 0.86, 0.62, 0.665, 0.76, 0.69, 0.55],
  [-2.29, 0.14, 0.935, 0.685, 0.745, 0.845, 0.765, 0.6],
  [-2.17, 0.13, 0.985, 0.74, 0.808, 0.895, 0.83, 0.62],
  [-1.95, 0.13, 1.006, 0.78, 0.85, 0.918, 0.872, 0.63],
  [-1.7, 0.13, 1.018, 0.806, 0.874, 0.926, 0.896, 0.632],
  [-1.48, 0.13, 1.026, 0.822, 0.889, 0.929, 0.911, 0.634],
  [-1.2, 0.13, 1.016, 0.836, 0.905, 0.921, 0.926, 0.64],
  [-0.9, 0.13, 1.0, 0.846, 0.927, 0.91, 0.942, 0.66],
  [-0.62, 0.13, 0.99, 0.852, 0.952, 0.9, 0.962, 0.74],
  [-0.3, 0.13, 0.986, 0.857, 0.96, 0.892, 1.2, 0.7],
  [0.0, 0.13, 0.986, 0.861, 0.965, 0.89, 1.36, 0.665],
  [0.3, 0.13, 0.99, 0.866, 0.97, 0.892, 1.392, 0.648],
  [0.62, 0.13, 1.002, 0.872, 0.976, 0.898, 1.378, 0.645],
  [0.95, 0.13, 1.024, 0.879, 0.984, 0.91, 1.28, 0.625],
  [1.25, 0.13, 1.042, 0.885, 0.99, 0.92, 1.135, 0.6],
  [1.48, 0.13, 1.05, 0.888, 0.988, 0.926, 1.04, 0.612],
  [1.62, 0.132, 1.046, 0.887, 0.968, 0.922, 0.985, 0.612],
  [1.9, 0.138, 1.028, 0.882, 0.956, 0.91, 0.975, 0.612],
  [2.2, 0.15, 0.992, 0.866, 0.955, 0.88, 0.982, 0.6],
  [2.31, 0.165, 0.955, 0.83, 0.93, 0.845, 0.955, 0.565],
  [2.4, 0.205, 0.9, 0.74, 0.82, 0.78, 0.83, 0.5],
  [2.455, 0.255, 0.83, 0.63, 0.69, 0.7, 0.7, 0.45],
]
// Cabin stations: windscreen base and top, roof end, rear glass base.
const zA = -0.62,
  zB = 0.0,
  zC = 0.78,
  zD = 1.56
// Monotone cubic interpolation keeps every profile free of overshoot.
function pchip(xs, ys) {
  const n = xs.length,
    h = [],
    d = [],
    m = new Array(n)
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i])
    d.push((ys[i + 1] - ys[i]) / h[i])
  }
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0
    else {
      const w1 = 2 * h[i] + h[i - 1],
        w2 = h[i] + 2 * h[i - 1]
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    }
  }
  return (x) => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const t = (x - xs[i]) / h[i],
      t2 = t * t,
      t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h[i] * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h[i] * m[i + 1]
    )
  }
}
const zs = keys.map((k) => k[0])
const curves = [1, 2, 3, 4, 5, 6, 7].map((j) =>
  pchip(
    zs,
    keys.map((k) => k[j]),
  ),
)
const at = (z) => curves.map((f) => f(z))

// Half profile from the bottom centre around to the top centre. A `true`
// flag marks a crease that subdivision must keep sharp.
function half(z) {
  const [yb, hw, sh, belt, bw, top, rw] = at(z)
  const H = sh - yb,
    rise = Math.max(0, top - belt),
    crown = Math.min(1, rise / 0.4)
  const edge = top - 0.012 - 0.03 * crown
  return [
    [0, yb, true],
    [hw * 0.82, yb, true],
    [hw * 0.92, yb + 0.03, false],
    [hw * 0.952, yb + 0.1 * H, true],
    [hw * 0.968, yb + 0.36 * H, false],
    [hw * 0.996, yb + 0.72 * H, false],
    [hw, yb + 0.9 * H, false],
    [hw * 0.993, sh, true],
    [hw * 0.958, sh + 0.03, false],
    [bw, belt, true],
    [bw - (bw - rw) * 0.55 + 0.012 * crown, belt + (edge - belt) * 0.6, false],
    [rw, edge, true],
    [rw * 0.62, top - 0.004, false],
    [rw * 0.3, top, false],
    [0, top, true],
  ]
}
// Centripetal Catmull-Rom between creases: smooth panels, crisp lines.
function refine(points, steps = 3) {
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1]
    out.push([a[0], a[1]])
    const p0 = a[2] ? a : (points[i - 1] ?? a)
    const p3 = b[2] ? b : (points[i + 2] ?? b)
    for (let s = 1; s < steps; s++) {
      const t = s / steps,
        t2 = t * t,
        t3 = t2 * t
      const f = (k) =>
        0.5 *
        (2 * a[k] +
          (-p0[k] + b[k]) * t +
          (2 * p0[k] - 5 * a[k] + 4 * b[k] - p3[k]) * t2 +
          (-p0[k] + 3 * a[k] - 3 * b[k] + p3[k]) * t3)
      out.push([f(0), f(1)])
    }
  }
  const last = points.at(-1)
  out.push([last[0], last[1]])
  return out
}
// Offset a closed ring along its 2D normals (outwards for d > 0).
function offset(ring, d) {
  const n = ring.length
  return ring.map((p, i) => {
    const a = ring[(i - 1 + n) % n],
      b = ring[(i + 1) % n]
    let tx = b[0] - a[0],
      ty = b[1] - a[1]
    const l = Math.hypot(tx, ty) || 1
    // Counter-clockwise ring: the outward normal is (ty, -tx).
    return [p[0] + (ty / l) * d, p[1] - (tx / l) * d]
  })
}
function ring(z) {
  const side = refine(half(z))
  // Right side runs bottom to top; the left mirror runs back down. The
  // shared centre points are kept once.
  const right = side.slice(0, -1)
  const left = side
    .slice(1)
    .reverse()
    .map(([x, y]) => [-x, y])
  return [...right, ...left.slice(0, -1)].map(([x, y]) => [x, y])
}
// Stations: dense at the nose and tail, 4 cm along the cabin.
const stations = []
for (let z = -2.37; z < -2.17; z += 0.02) stations.push(z)
for (let z = -2.17; z < 2.25; z += 0.04) stations.push(z)
for (let z = 2.25; z < 2.455; z += 0.02) stations.push(z)
stations.push(2.455)
const r4 = (v) => Math.round(v * 10000) / 10000
function loft(d) {
  return (
    'loft([' +
    stations
      .map((z, i) => {
        // Offset shells also grow past both end caps.
        const zz = i === 0 ? z - d : i === stations.length - 1 ? z + d : z
        const pts = offset(ring(z), d)
          .map(([x, y]) => '(' + r4(x) + ',' + r4(y) + ')')
          .join(',')
        return '(' + r4(zz) + ',[' + pts + '])'
      })
      .join(',\n') +
    '])'
  )
}
// Side surface lookup: x of the body at height y for station z.
function surfaceX(z, y) {
  const side = refine(half(z))
  for (let i = 3; i < 10; i++) {
    const [x0, y0] = side[i],
      [x1, y1] = side[i + 1]
    if ((y - y0) * (y - y1) <= 0 && y0 !== y1)
      return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0)
  }
  return at(z)[1]
}
const pt = ([x, y, z]) => '(' + r4(x) + ',' + r4(y) + ',' + r4(z) + ')'
// A door shut line: a 4 mm groove that follows the curved side.
function groove(path) {
  const pts = []
  for (let i = 0; i < path.length - 1; i++) {
    const [z0, y0] = path[i],
      [z1, y1] = path[i + 1],
      n = Math.max(1, Math.ceil(Math.hypot(z1 - z0, y1 - y0) / 0.05))
    for (let s = 0; s < n; s++) {
      const z = z0 + ((z1 - z0) * s) / n,
        y = y0 + ((y1 - y0) * s) / n
      pts.push([surfaceX(z, y), y, z])
    }
  }
  const [z, y] = path.at(-1)
  pts.push([surfaceX(z, y), y, z])
  return pts
}
const xy = (poly) =>
  '[' + poly.map(([a, b]) => '(' + r4(a) + ',' + r4(b) + ')').join(',') + ']'
const mirrorX = (poly) => poly.map(([x, y]) => [-x, y]).reverse()
// Door: front shut line behind the front wheel, rear line ahead of the
// quarter panel, both running up to the glass trim.
const door = [
  [-0.7, at(-0.7)[3] + 0.005],
  [-0.73, 0.62],
  [-0.71, 0.3],
  [-0.65, 0.262],
  [0.7, 0.262],
  [0.77, 0.32],
  [0.81, 0.6],
  [0.79, at(0.79)[3] + 0.005],
]
const doorPaths = [1, -1].map((s) =>
  groove(door).map(([x, y, z]) => [s * x, y, z]),
)
// The hood runs from the nose to the scuttle just ahead of the screen.
const hood = [
  [0.8, -0.67],
  [0.82, -1.1],
  [0.81, -1.5],
  [0.79, -1.88],
  [0.7, -2.1],
  [0.5, -2.2],
  [-0.5, -2.2],
  [-0.7, -2.1],
  [-0.79, -1.88],
  [-0.81, -1.5],
  [-0.82, -1.1],
  [-0.8, -0.67],
]
const deck = [
  [0.6, 1.66],
  [0.62, 2.0],
  [0.6, 2.22],
  [0.5, 2.3],
  [-0.5, 2.3],
  [-0.6, 2.22],
  [-0.62, 2.0],
  [-0.6, 1.66],
]
function inset(poly, d) {
  const cx = 0,
    cz = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return poly.map(([x, z]) => {
    const dx = x - cx,
      dz = z - cz,
      l = Math.hypot(dx, dz)
    return [x - (dx / l) * d, z - (dz / l) * d]
  })
}
const plan = (poly) => xy(poly.map(([x, z]) => [x, -z]))
// Daylight openings follow the roof edge: windscreen and rear glass in
// plan, side glass in (z, y), each leaving painted pillars and rails.
const roofEdge = (z) => {
  const [, , , belt, , top, rw] = at(z)
  return [rw, top - 0.012 - 0.03 * Math.min(1, Math.max(0, top - belt) / 0.4)]
}
const screen = [
  [at(zA + 0.03)[4] - 0.075, zA + 0.03],
  [roofEdge(zB - 0.02)[0] - 0.05, zB - 0.02],
  [-(roofEdge(zB - 0.02)[0] - 0.05), zB - 0.02],
  [-(at(zA + 0.03)[4] - 0.075), zA + 0.03],
]
const backlight = [
  [roofEdge(zC + 0.03)[0] - 0.09, zC + 0.03],
  [at(zD - 0.03)[4] - 0.24, zD - 0.03],
  [-(at(zD - 0.03)[4] - 0.24), zD - 0.03],
  [-(roofEdge(zC + 0.03)[0] - 0.09), zC + 0.03],
]
const roofPlan = [
  [roofEdge(zB + 0.02)[0] - 0.035, zB + 0.025],
  [roofEdge(zC - 0.02)[0] - 0.035, zC - 0.025],
  [-(roofEdge(zC - 0.02)[0] - 0.035), zC - 0.025],
  [-(roofEdge(zB + 0.02)[0] - 0.035), zB + 0.025],
]
// Side glass: the A-pillar line, the roof rail 3 cm below the edge, then a
// forward-raked C-pillar that ends in a sharp rear corner.
const sideGlass = []
for (let i = 0; i <= 8; i++) {
  const z = zA + 0.16 + ((zB - 0.06 - zA - 0.16) * i) / 8
  const t = i / 8
  const y = at(z)[3] + 0.012 + (roofEdge(z)[1] - 0.03 - at(z)[3] - 0.012) * t
  if (i === 0 || i === 8) sideGlass.push([z, y])
}
for (let z = zB + 0.05; z <= zC - 0.05; z += 0.1)
  sideGlass.push([z, roofEdge(z)[1] - 0.03])
sideGlass.push([zC + 0.12, roofEdge(zC + 0.12)[1] - 0.04])
sideGlass.push([1.3, at(1.3)[3] + 0.03])
sideGlass.push([1.22, at(1.22)[3] + 0.012])
for (let z = 1.0; z >= zA + 0.14; z -= 0.3)
  sideGlass.push([z, at(z)[3] + 0.012])
sideGlass.push([zA + 0.16, at(zA + 0.16)[3] + 0.012])
const side = (poly) => xy(poly.map(([z, y]) => [-z, y]))
const grow = (poly, d) => {
  const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length,
    cy = poly.reduce((s, p) => s + p[1], 0) / poly.length
  return poly.map(([x, y]) => {
    const l = Math.hypot(x - cx, y - cy)
    return [x + ((x - cx) / l) * d, y + ((y - cy) / l) * d]
  })
}
// Front: one wide grille, two outer intakes and a low centre duct.
const grille = [
  [-0.3, 0.6],
  [0.3, 0.6],
  [0.43, 0.5],
  [0.37, 0.37],
  [-0.37, 0.37],
  [-0.43, 0.5],
]
const intake = [
  [0.5, 0.215],
  [0.84, 0.235],
  [0.9, 0.43],
  [0.66, 0.47],
  [0.5, 0.36],
]
const duct = [
  [-0.4, 0.19],
  [0.4, 0.19],
  [0.36, 0.31],
  [-0.36, 0.31],
]
// Lamps in front and rear elevation (x, y).
const headlamp = [
  [0.45, 0.655],
  [0.82, 0.672],
  [0.97, 0.735],
  [0.95, 0.772],
  [0.56, 0.752],
  [0.44, 0.7],
]
const drl = [
  [0.5, 0.735],
  [0.9, 0.748],
  [0.92, 0.758],
  [0.52, 0.748],
]
const drlLow = [
  [0.48, 0.68],
  [0.6, 0.684],
  [0.6, 0.694],
  [0.49, 0.692],
]
const taillamp = [
  [0.4, 0.8],
  [0.92, 0.79],
  [1.1, 0.83],
  [1.1, 0.93],
  [0.84, 0.9],
  [0.4, 0.875],
]
const tailBlade = [
  [0.44, 0.842],
  [0.9, 0.832],
  [1.1, 0.866],
  [1.1, 0.876],
  [0.9, 0.843],
  [0.44, 0.853],
]
const tailHook = [
  [0.84, 0.8],
  [0.86, 0.8],
  [0.92, 0.86],
  [0.9, 0.86],
]
const both = (poly, f) => f(poly) + ', ' + f(mirrorX(poly))
const front = (poly, z0, z1) =>
  'extrude2d(' + xy(poly) + ',' + z0 + ',' + z1 + ')'
const hexes = []
for (let r = 0; r < 6; r++)
  for (let c = -9; c <= 9; c++) {
    const x = c * 0.044 + (r % 2) * 0.022,
      y = 0.392 + r * 0.038
    if (Math.abs(x) < 0.36 - (Math.abs(y - 0.485) > 0.07 ? 0.04 : 0))
      hexes.push([x, y])
  }

const src = `# REDLINE realistic M4. Generated by tools/m4.mjs; edit that file instead.
# Metres, X right, Y up, +Z rear (game frame). Wheel centres x ±0.874, y 0.36,
# z ±1.48. Styling is REDLINE's own: no manufacturer marks.
_S = ${loft(0)}
_O1 = ${loft(0.0012)}
_O2 = ${loft(0.0028)}
_O4 = ${loft(0.0046)}
_I = ${loft(-0.016)}
_I3 = ${loft(-0.03)}
def plan(poly, y0, y1) = extrude2d(poly, y0, y1) | rot(-90, 0, 0)
def side(poly, x0, x1) = extrude2d(poly, x0, x1) | rot(0, 90, 0)
def inlay(shell, zone) = shell | intersect(zone) | cut(_I)

# Openings
_arches = cyl(0.43, 0.95, axis=x, at=[(0.98,0.36,-1.48),(0.98,0.36,1.48),(-0.98,0.36,-1.48),(-0.98,0.36,1.48)], segs=48)
_bay = plan(${plan(hood)}, 0.4, 2)
_trunk = plan(${plan(deck)}, 0.62, 2)
_fascia = [${front(grille, -2.6, -2.27)}, ${both(intake, (p) => front(p, -2.6, -2.2))}, ${front(duct, -2.6, -2.22)}]
_rear = [box(1.86, 0.2, 0.34, at=(0,0.135,2.32)), cyl(0.075, 0.5, axis=z, at=[(0.46,0.232,2.5),(0.615,0.232,2.5),(-0.46,0.232,2.5),(-0.615,0.232,2.5)])]
_plate = box(0.54, 0.13, 0.06, at=(0,0.6,2.48))
_seams = [${doorPaths.map((p) => 'tube([' + p.map(pt).join(',') + '], r=0.0035)').join(', ')}]
_gills = [${[1, -1]
  .map(
    (s) =>
      `extrude2d(${side([
        [-1.05, 0.61],
        [-0.93, 0.62],
        [-0.94, 0.7],
        [-1.04, 0.69],
      ])}, ${s > 0 ? 0.9 : -1.2}, ${s > 0 ? 1.2 : -0.9}) | rot(0,90,0) | move(${s > 0 ? 0.014 : -0.014},0,0)`,
  )
  .join(', ')}]
_handles = [${[1, -1].map((s) => `box(0.03, 0.024, 0.16, at=(${s * (surfaceX(0.52, 0.82) + 0.005)},0.82,0.52))`).join(', ')}]

m4Body = _S | cut(_arches) | cut(_bay) | cut(_trunk) | cut(_fascia) | cut(_rear) | cut(_plate) | cut(_seams) | cut(_gills) | cut(_handles)
  | mat("paint", color=(1.0,0.71,0.04), metallic=0.3, roughness=0.3) | smooth(angle=30)
m4Hood = _S | intersect(plan(${plan(inset(hood, 0.005))}, 0.4, 2)) | cut(_I3)
  | mat("paint", color=(1.0,0.71,0.04), metallic=0.3, roughness=0.3) | smooth(angle=30)
m4Deck = _S | intersect(plan(${plan(inset(deck, 0.005))}, 0.62, 2)) | cut(_I3)
  | mat("paint", color=(1.0,0.71,0.04), metallic=0.3, roughness=0.3) | smooth(angle=30)

# Glass and the trim that frames it
_dlo = [plan(${plan(screen)}, 0.8, 2), plan(${plan(backlight)}, 0.8, 2), side(${side(sideGlass)}, 0.4, 1.3), side(${side(sideGlass)}, -1.3, -0.4)]
m4Glass = inlay(_O4, _dlo) | decimate(ratio=0.4) | mat("glass", color=(0.05,0.06,0.1), metallic=0.1, roughness=0.05) | smooth(angle=30)
_frame = [plan(${plan(grow(screen, 0.035))}, 0.8, 2), plan(${plan(grow(backlight, 0.03))}, 0.8, 2), side(${side(grow(sideGlass, 0.022))}, 0.4, 1.3), side(${side(grow(sideGlass, 0.022))}, -1.3, -0.4)]
m4Frame = inlay(_O2, _frame) | decimate(ratio=0.4) | mat("trim", color=(0.05,0.05,0.07), roughness=0.35) | smooth(angle=30)
m4Roof = inlay(_O2, plan(${plan(roofPlan)}, 1.1, 2)) | decimate(ratio=0.4) | mat("roof", color=(0.08,0.08,0.1), roughness=0.3) | smooth(angle=30)

# Lamps: lenses flush with the body, light guides 3 mm proud
m4Lens = inlay(_O1, [${both(headlamp, (p) => front(p, -2.6, -2.0))}]) | decimate(ratio=0.4) | mat("lens", color=(0.12,0.13,0.18), metallic=0.4, roughness=0.1) | smooth(angle=30)
m4Drl = inlay(_O4, [${both(drl, (p) => front(p, -2.6, -2.0))}, ${both(drlLow, (p) => front(p, -2.6, -2.0))}]) | decimate(ratio=0.4) | mat("drl", color=(0.9,0.97,1), emissive=(0.9,0.97,1)) | smooth(angle=30)
m4Tail = inlay(_O1, [${both(taillamp, (p) => front(p, 1.9, 2.6))}]) | decimate(ratio=0.4) | mat("tail", color=(0.45,0.02,0.06), roughness=0.15) | smooth(angle=30)
m4TailGlow = inlay(_O4, [${both(tailBlade, (p) => front(p, 1.9, 2.6))}, ${both(tailHook, (p) => front(p, 2.2, 2.6))}]) | decimate(ratio=0.4) | mat("glow", color=(1,0.1,0.15), emissive=(1,0.1,0.15)) | smooth(angle=30)

# Front grille: hex mesh on a dark backing, intake and duct slats
m4Grille = [extrude2d(${xy(grow(grille, -0.005))}, -2.285, -2.27) | cut(cyl(0.017, 0.2, segs=6, axis=z, at=[${hexes.map(([x, y]) => '(' + r4(x) + ',' + r4(y) + ',-2.28)').join(',')}])), ${[1, -1].map((s) => `union([box(0.36, 0.008, 0.04, at=(${s * 0.69}, 0.27 + 0.05 * j, -2.235)) for j in range(4)])`).join(', ')}, union([box(0.74, 0.008, 0.04, at=(0, 0.215 + 0.04 * j, -2.255)) for j in range(3)])]
  | mat("mesh", color=(0.16,0.16,0.19), metallic=0.6, roughness=0.4) | flat()
m4Cavity = [extrude2d(${xy(grow(grille, -0.004))}, -2.272, -2.26), ${both(intake, (p) => `extrude2d(${xy(grow(p, -0.004))}, -2.215, -2.205)`)}, extrude2d(${xy(grow(duct, -0.004))}, -2.235, -2.225)]
  | mat("cavity", color=(0.02,0.02,0.03), roughness=0.9) | flat()

# Flared arch lips, flush with the fender just above each opening
_lip = torus(0.45, 0.024, segs=64, rings=10) | rot(0, 90, 0) | cut(box(1, 1, 1, at=(0, -0.5 + 0.16, 0)))
m4Flare = [${[
  [-1.48, 1],
  [1.48, 1],
  [-1.48, -1],
  [1.48, -1],
]
  .map(([z, s]) => `_lip | move(${r4(s * (at(z)[1] - 0.012))},0.36,${z})`)
  .join(', ')}]
  | mat("paint", color=(1.0,0.71,0.04), metallic=0.3, roughness=0.3) | smooth(angle=40)

# Wheel houses, sills, mirrors
_tub = cyl(0.428, 0.44, axis=x, segs=48) | cut(cyl(0.418, 0.45, axis=x, segs=48, at=(0.02,0,0))) | cut(box(1, 1, 1, at=(0,-0.66,0)))
m4Liner = [_tub | move(0.78,0.36,-1.48), _tub | move(0.78,0.36,1.48), _tub | mirror(x) | move(-0.78,0.36,-1.48), _tub | mirror(x) | move(-0.78,0.36,1.48)]
  | mat("liner", color=(0.03,0.03,0.04), roughness=0.95) | flat()
m4Sill = inlay(_O2, [side(${side([
  [-1.03, 0.112],
  [1.03, 0.112],
  [1.03, 0.205],
  [-1.03, 0.195],
])}, 0.3, 1.3), side(${side([
  [-1.03, 0.112],
  [1.03, 0.112],
  [1.03, 0.205],
  [-1.03, 0.195],
])}, -1.3, -0.3)]) | decimate(ratio=0.4) | mat("trim", color=(0.05,0.05,0.07), roughness=0.35) | smooth(angle=30)
_cap = box(0.085, 0.1, 0.19) | bevel(all, 0.03, segs=3)
m4Mirror = [${[1, -1].map((s) => `_cap | rot(0, ${s * -10}, 0) | move(${s * 1.045},1.04,-0.47), box(0.15, 0.022, 0.07) | rot(0, 0, ${s * 14}) | move(${s * 0.965},1.0,-0.5)`).join(', ')}]
  | mat("paint", color=(1.0,0.71,0.04), metallic=0.3, roughness=0.3) | smooth(angle=40)
m4MirrorGlass = [${[1, -1].map((s) => `box(0.072, 0.082, 0.006) | rot(0, ${s * -10}, 0) | move(${s * 1.06},1.04,-0.374)`).join(', ')}] | mat("glass", color=(0.05,0.06,0.1), metallic=0.1, roughness=0.05) | flat()
`
writeFileSync(new URL('./m4.sculta', import.meta.url), src)
console.log(
  'wrote tools/m4.sculta',
  (src.length / 1024).toFixed(0) + ' KB,',
  stations.length,
  'stations x',
  ring(0).length,
  'points',
)
