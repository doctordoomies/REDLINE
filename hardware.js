import * as T from './three.js'
import { mergeGeometries } from './utils.js'
import { band, top, sideAt } from './m4.js?v=1'

// Model each rigid group once, batching the hardware by pivot.
const black = 0x101322,
  carbon = 0x252b40,
  graphite = 0x424962,
  steel = 0x8996af,
  silver = 0xe7eeff,
  gold = 0xffb252,
  red = 0xf52d45,
  ice = 0x38eaff,
  blue = 0x2584ff
const pi = Math.PI,
  up = -pi / 2
const metal = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.32,
  metalness: 0.32,
})
const glow = new T.MeshBasicMaterial({ vertexColors: true })
function pivot(parent, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  parent.add(node)
  node.position.set(x, y, z)
  return node
}
function factory(part) {
  let pieces = []
  function add(g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (typeof g === 'string') g = part(g)
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z)
    const rgb = new T.Color(color),
      attr = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < attr.length; i += 3) rgb.toArray(attr, i)
    g.setAttribute('color', new T.BufferAttribute(attr, 3))
    pieces.push(g)
  }
  const box = (c, x, y, z, w, h, d, ...r) =>
    add(new T.BoxGeometry(w, h, d), c, x, y, z, ...r)
  const cyl = (c, x, y, z, r, h, rot = 0) =>
    add(new T.CylinderGeometry(r, r, h, 24), c, x, y, z, rot)
  const ring = (c, x, y, z, r, t, rot = 0) =>
    add(new T.TorusGeometry(r, t, 6, 28), c, x, y, z, rot)
  const bolt = (x, y, z) => add('fastener', silver, x, y, z, up)
  function pipe(c, thickness, points, steps = 20) {
    const curve = new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a)))
    add(new T.TubeGeometry(curve, steps, thickness, 8, false), c)
  }
  function flush(parent, material = metal) {
    const m = new T.Mesh(mergeGeometries(pieces), material)
    m.matrixAutoUpdate = false
    parent.add(m)
    pieces = []
  }
  return { add, box, cyl, ring, bolt, pipe, flush }
}
function engineBay(f, root) {
  const { box, cyl, ring, add, pipe, bolt, flush } = f
  // Fixed firewall, radiator and strut towers.
  box(black, 0, 0.377, 0, 1.69, 0.105, 1.115)
  box(carbon, 0, 0.61, 0.509, 1.66, 0.53, 0.065)
  box(black, 0, 0.61, -0.507, 1.57, 0.285, 0.067)
  box(graphite, 0, 0.731, -0.464, 1.39, 0.044, 0.067)
  for (let j = -15; j <= 15; j++)
    box(black, 0.034 * j, 0.755, -0.465, 0.018, 0.012, 0.053)
  for (const s of [-1, 1]) {
    box(carbon, s * 0.721, 0.635, 0, 0.227, 0.375, 1.05)
    box(black, s * 0.562, 0.597, 0, 0.216, 0.282, 0.94)
    box(graphite, s * 0.714, 0.816, 0.264, 0.19, 0.069, 0.45)
    cyl(black, s * 0.638, 0.828, 0.251, 0.121, 0.068)
    ring(steel, s * 0.638, 0.869, 0.251, 0.089, 0.011, up)
    cyl(red, s * 0.638, 0.872, 0.251, 0.052, 0.029)
    bolt(s * 0.638, 0.891, 0.251)
    for (let j = 0; j < 3; j++) {
      const theta = (j * pi * 2) / 3
      bolt(
        s * 0.638 + Math.cos(theta) * 0.086,
        0.881,
        0.251 + Math.sin(theta) * 0.086,
      )
    }
    box(carbon, s * 0.628, 0.772, -0.202, 0.221, 0.152, 0.344)
    for (let j = 0; j < 8; j++)
      box(graphite, s * 0.628, 0.854, -0.337 + 0.038 * j, 0.191, 0.018, 0.017)
    cyl(black, s * 0.425, 0.77, 0.318, 0.081, 0.12)
    cyl(s < 0 ? gold : blue, s * 0.425, 0.852, 0.318, 0.064, 0.045)
    ring(steel, s * 0.425, 0.872, 0.318, 0.057, 0.005, up)
    pipe(s < 0 ? red : blue, 0.013, [
      [0.575 * s, 0.788, -0.383],
      [0.49 * s, 0.725, -0.441],
      [0.268 * s, 0.734, -0.419],
      [0.231 * s, 0.64, -0.37],
    ])
    pipe(steel, 0.022, [
      [0.621 * s, 0.866, 0.306],
      [0.442 * s, 0.856, 0.421],
      [0.216 * s, 0.864, 0.438],
      [0, 0.851, 0.433],
    ])
    for (let j = 0; j < 5; j++) bolt(0.73 * s, 0.842, -0.378 + 0.186 * j)
  }
  box(graphite, 0, 0.566, 0, 0.398, 0.25, 0.694)
  box(black, 0, 0.675, 0.003, 0.371, 0.095, 0.702)
  cyl(steel, 0, 0.562, -0.365, 0.104, 0.047, pi / 2)
  cyl(carbon, 0, 0.562, -0.395, 0.079, 0.026, pi / 2)
  for (let j = -5; j <= 5; j++)
    box(steel, 0.041 * j, 0.851, 0.476, 0.022, 0.022, 0.056)
  flush(root)
  const six = pivot(root),
    eight = pivot(root)
  for (const s of [-1, 1]) {
    for (let j = 0; j < 6; j++) {
      const z = -0.255 + 0.094 * j
      pipe(
        s < 0 ? steel : graphite,
        0.029,
        [
          [s * 0.129, 0.728, z],
          [s * 0.217, 0.734, z],
          [s * 0.269, 0.625, z + 0.032],
          [s * 0.343, 0.54, z + 0.028],
        ],
        10,
      )
      bolt(s * 0.194, 0.763, z)
    }
  }
  flush(six)
  // Paired V8 banks with individual coil packs and polished intake runners.
  for (const s of [-1, 1]) {
    box(carbon, 0.204 * s, 0.693, 0, 0.133, 0.132, 0.61, 0, 0, -s * 0.24)
    box(blue, 0.221 * s, 0.762, 0, 0.07, 0.014, 0.566, 0, 0, -s * 0.24)
    for (let i = 0; i < 4; i++) {
      const z = -0.214 + 0.142 * i
      pipe(
        steel,
        0.035,
        [
          [s * 0.049, 0.732, z],
          [s * 0.115, 0.764, z],
          [s * 0.179, 0.73, z],
          [s * 0.23, 0.62, z + 0.03],
        ],
        10,
      )
      box(black, 0.209 * s, 0.765, z, 0.085, 0.031, 0.082, 0, 0, -s * 0.24)
      bolt(0.226 * s, 0.781, z)
      pipe(
        graphite,
        0.022,
        [
          [s * 0.264, 0.681, z],
          [s * 0.304, 0.662, z],
          [s * 0.358, 0.577, z + 0.026],
        ],
        8,
      )
    }
  }
  flush(eight)
  eight.visible = false
  const cover = pivot(root, 0, 0.753, 0.028)
  add('cover', carbon, 0, 0, 0, up)
  add('spine', black, 0, 0.052, 0.008, up)
  for (const side of [-1, 1]) {
    box(steel, side * 0.102, 0.046, -0.028, 0.009, 0.006, 0.435)
    for (let i = 0; i < 6; i++)
      box(graphite, side * 0.135, 0.047, -0.22 + i * 0.069, 0.044, 0.012, 0.035)
  }
  cyl(black, 0, 0.068, 0.192, 0.047, 0.016)
  ring(silver, 0, 0.078, 0.192, 0.042, 0.004, up)
  cyl(blue, 0, 0.078, 0.192, 0.023, 0.008)
  for (let i = 0; i < 3; i++)
    box(
      [ice, blue, red][i],
      0,
      0.066,
      -0.133 + 0.029 * i,
      0.112,
      0.007,
      0.019,
      0,
      0.27,
    )
  for (let i = 0; i < 6; i++)
    box(
      silver,
      0.009,
      0.065,
      0.005 + i * 0.018,
      i === 5 ? 0.087 : 0.064,
      0.007,
      0.007,
    )
  flush(cover)
  box(ice, 0, 0.068, -0.224, 0.073, 0.004, 0.008)
  flush(cover, glow)
  const banks = pivot(cover)
  for (const side of [-1, 1]) {
    box(graphite, 0.151 * side, 0.01, -0.018, 0.079, 0.084, 0.535)
    box(blue, 0.169 * side, 0.055, -0.018, 0.038, 0.008, 0.53)
    for (let i = 0; i < 4; i++) {
      const z = -0.215 + i * 0.134
      box(silver, 0.148 * side, 0.061, z, 0.065, 0.01, 0.013)
      bolt(0.17 * side, 0.062, z + 0.026)
    }
  }
  flush(banks)
  banks.visible = false
  return { cover, six, eight, banks }
}
function turbos(f, root) {
  const { box, cyl, ring, add, pipe, flush } = f
  return [-1, 1].map((s) => {
    const housing = pivot(root, s * 0.338, 0.757, -0.112)
    const snail = pivot(housing)
    snail.rotation.x = -2.2
    add('scroll', silver)
    flush(snail)
    cyl(black, 0, 0, 0.035, 0.069, 0.017, pi / 2)
    flush(snail, glow)
    ring(steel, 0, 0, 0.111, 0.084, 0.006)
    ring(red, 0, 0, 0.106, 0.074, 0.004)
    for (let i = 0; i < 9; i++) {
      const theta = (i * 2 * pi) / 9
      add(
        'fastener',
        graphite,
        Math.cos(theta) * 0.122,
        Math.sin(theta) * 0.122,
        0.058,
      )
    }
    flush(snail)
    const impeller = pivot(snail, 0, 0, 0.049)
    for (let i = 0; i < 10; i++)
      add('vane', silver, 0, 0, 0, 0, 0, (i * pi) / 5)
    cyl(gold, 0, 0, 0.026, 0.018, 0.036, pi / 2)
    flush(impeller)
    cyl(graphite, 0, -0.068, 0.106, 0.1, 0.153, pi / 4)
    pipe(steel, 0.046, [
      [0, 0.037, 0.101],
      [s * 0.079, 0.054, 0.201],
      [s * 0.128, 0.021, 0.269],
      [s * 0.125, -0.049, 0.317],
    ])
    pipe(red, 0.034, [
      [s * 0.079, 0.029, -0.072],
      [s * 0.15, 0.009, -0.16],
      [s * 0.132, -0.018, -0.235],
      [s * 0.007, -0.029, -0.291],
      [-s * 0.125, -0.04, -0.271],
    ])
    add('nozzle', graphite, s * 0.132, -0.013, -0.224, 0.1, 0.46 * s)
    ring(silver, s * 0.122, 0.023, 0.265, 0.05, 0.008, 0.46)
    box(black, 0, -0.103, 0, 0.194, 0.064, 0.182)
    flush(housing)
    return { housing, impeller }
  })
}
function supercharger(f, root) {
  const { box, cyl, ring, add, pipe, bolt, flush } = f
  const compressor = pivot(root, 0, 0.81, -0.03)
  add('blower', steel)
  box(carbon, 0, 0.094, 0.012, 0.474, 0.024, 0.275)
  for (let j = -6; j <= 6; j++)
    box(silver, j * 0.033, 0.115, 0.03, 0.012, 0.025, 0.241)
  for (const s of [-1, 1]) {
    for (let j = -2; j <= 2; j++)
      box(graphite, 0.252 * s, 0.018, j * 0.065, 0.037, 0.133, 0.021)
    for (const z of [-0.132, 0.142]) bolt(s * 0.228, 0.094, z)
    pipe(carbon, 0.042, [
      [0.213 * s, 0, 0.055],
      [0.324 * s, -0.014, 0.047],
      [0.372 * s, -0.091, 0.045],
      [0.418 * s, -0.112, -0.08],
    ])
    ring(steel, 0.409 * s, -0.109, -0.059, 0.046, 0.008)
  }
  cyl(black, 0, -0.113, -0.217, 0.085, 0.041, pi / 2)
  for (const s of [-1, 1])
    box(black, s * 0.077, -0.076, -0.222, 0.014, 0.216, 0.033)
  flush(compressor)
  const pulley = pivot(compressor, 0, -0.006, -0.218)
  add('sheave', gold)
  cyl(steel, 0, 0, 0, 0.032, 0.071, pi / 2)
  flush(pulley)
  const inlet = pivot(compressor, 0, 0.166, -0.128)
  inlet.rotation.x = -2.26
  add('snout', silver)
  for (const x of [-0.139, 0, 0.139]) {
    ring(red, x, 0, 0.073, 0.058, 0.007)
    box(steel, x, 0, 0.052, 0.11, 0.011, 0.008)
  }
  flush(inlet)
  for (const x of [-0.139, 0, 0.139])
    cyl(black, x, 0, 0.012, 0.056, 0.029, pi / 2)
  flush(inlet, glow)
  return { compressor, pulley, inlet }
}
function bottles(f, root) {
  const { box, cyl, ring, pipe, add, flush } = f
  box(black, 0, 0.571, 0, 1.605, 0.103, 0.593)
  box(carbon, 0, 0.793, -0.265, 1.616, 0.393, 0.042)
  box(carbon, 0, 0.698, 0.26, 1.618, 0.221, 0.056)
  for (const s of [-1, 1]) {
    box(black, 0.666 * s, 0.804, 0, 0.247, 0.39, 0.57)
    box(steel, 0.295 * s, 0.642, 0, 0.074, 0.05, 0.462)
    pipe(s === 1 ? blue : red, 0.015, [
      [0.515 * s, 0.808, -0.25],
      [0.51 * s, 0.681, -0.147],
      [0.572 * s, 0.67, 0.18],
    ])
    for (let j = -2; j <= 2; j++)
      box(graphite, s * 0.686, 0.998, j * 0.08, 0.138, 0.015, 0.044)
  }
  flush(root)
  // Two tanks from Overdrive up; Twin-stage is the gold pair.
  return [blue, red, 0xa059ff, gold].map((color, index) => {
    const carrier = pivot(root, 0, 0.775, 0),
      tanks = []
    for (let i = 0; i < (index >= 2 ? 2 : 1); i++) {
      const tank = pivot(carrier, 0, 0, index >= 2 ? (i ? -0.126 : 0.126) : 0)
      tank.rotation.y = pi / 2
      tank.scale.setScalar([0.81, 1, 0.84, 0.84][index])
      add('bottle', color)
      for (const z of [-0.273, 0.257]) {
        add('clamp', carbon, 0, 0, z)
        ring(silver, 0, 0, z - 0.022, 0.143, 0.005)
        ring(silver, 0, 0, z + 0.022, 0.143, 0.005)
      }
      for (let k = 0; k < 3; k++)
        ring(silver, 0, 0, -0.173 + 0.022 * k, 0.134, 0.005)
      add('nozzle', gold, 0, 0, 0.45)
      box(gold, 0, 0, 0.492, 0.074, 0.061, 0.094)
      cyl(red, 0, 0.041, 0.496, 0.052, 0.026)
      cyl(silver, 0.066, 0, 0.479, 0.054, 0.035, pi / 2)
      cyl(black, 0.066, 0, 0.498, 0.043, 0.008, pi / 2)
      box(ice, 0.071, 0.012, 0.504, 0.008, 0.039, 0.005, 0, 0, -0.5)
      flush(tank)
      const mark = pivot(tank)
      mark.rotation.z = 0.68
      box(black, 0, 0.132, 0.038, 0.085, 0.015, 0.25)
      for (let j = 0; j < 3; j++)
        box(
          j === 2 ? ice : silver,
          0,
          0.142,
          -0.021 + 0.054 * j,
          0.072,
          0.008,
          0.026,
          0,
          -0.42,
        )
      flush(mark, glow)
      tanks.push(tank)
    }
    return { carrier, tanks }
  })
}
function suspension(f, root) {
  const { add, cyl, box, pipe, ring, flush } = f
  return [steel, red, 0x4edbff, gold].map((color) => {
    const damper = pivot(root)
    cyl(graphite, 0, -0.172, 0, 0.08, 0.232)
    cyl(gold, 0, -0.045, 0, 0.063, 0.186)
    cyl(silver, 0, 0.125, 0, 0.031, 0.326)
    for (let j = 0; j < 4; j++)
      ring(black, 0, -0.171 + 0.02 * j, 0, 0.077, 0.008, up)
    box(steel, 0, -0.282, 0, 0.128, 0.071, 0.106)
    add('seat', black, 0, -0.095, 0, up)
    flush(damper)
    const spring = pivot(damper)
    const path = Array.from({ length: 121 }, (_, j) => [
      0.095 * Math.cos((j * pi) / 10),
      -0.095 + (0.319 * j) / 120,
      0.095 * Math.sin((j * pi) / 10),
    ])
    pipe(color, 0.017, path, 136)
    flush(spring)
    const cap = pivot(damper, 0, 0.245, 0)
    add('seat', carbon, 0, 0, 0, up)
    add('seat', color, 0, 0.021, 0, up)
    cyl(steel, 0, 0.046, 0, 0.053, 0.034)
    add('fastener', graphite, 0, 0.066, 0, up)
    flush(cap)
    return { damper, spring, cap }
  })
}
// The coupe's nose tapers, so its fixed bay parts tuck inside that skin.
// Both shapes are kept and swapped with the model.
function tuck(mesh, z0 = 0) {
  const sedan = mesh.geometry,
    coupe = sedan.clone(),
    p = coupe.attributes.position
  for (let i = 0; i < p.count; i++) {
    const z = Math.max(-2.27, p.getZ(i) + z0),
      x = p.getX(i),
      y = p.getY(i)
    const wide = band(sideAt(z), Math.min(y, 0.7)).x - 0.1,
      u = Math.min(Math.abs(x), wide)
    // Halve heights near the lid instead of cutting them, so caps keep shape.
    const lid = top(u, z) - 0.03,
      over = Math.max(0, y - lid + 0.08)
    p.setXYZ(i, Math.sign(x) * u, Math.min(lid, y - over / 2), z - z0)
  }
  coupe.computeBoundingSphere()
  return (model) => {
    mesh.geometry = model === 'coupe' ? coupe : sedan
  }
}
export function makeHardware(part) {
  const f = factory(part),
    root = new T.Group()
  const engine = pivot(root, 0, 0, -1.74),
    cargo = pivot(root, 0, 0, 2),
    strut = pivot(root, 1, 0.5, -1.48)
  const bay = engineBay(f, engine),
    twins = turbos(f, engine),
    blower = supercharger(f, engine)
  const bottlesByLevel = bottles(f, cargo),
    shocks = suspension(f, strut),
    braces = new T.Group()
  for (const s of [-1, 1]) {
    f.pipe(graphite, 0.021, [
      [s * 0.71, 0.868, -1.26],
      [s * 0.628, 0.881, -1.57],
      [s * 0.339, 0.808, -2.14],
      [s * 0.123, 0.754, -2.245],
    ])
    f.pipe(black, 0.014, [
      [s * 0.515, 0.881, -1.29],
      [s * 0.348, 0.85, -1.51],
      [s * 0.347, 0.786, -1.971],
    ])
  }
  f.flush(braces)
  const shapes = [
    tuck(engine.children[0], -1.74),
    tuck(cargo.children[0], 2),
    tuck(braces.children[0]),
  ]
  return {
    fit: (model) => shapes.forEach((set) => set(model)),
    root,
    engine,
    ...bay,
    twins,
    blower,
    cargo,
    bottlesByLevel,
    strut,
    shocks,
    braces,
  }
}
