import * as T from './three.js'
import { mergeGeometries } from './utils.js'

// A swept body with independent wheel openings and continuous normals.
function loft(rows, profile, panels) {
  const vertices = [],
    faces = []
  let count
  rows.forEach((row, r) => {
    const side = profile(...row)
    const ring = [...side.map(([x, y]) => [-x, y]), ...side.slice().reverse()]
    count = ring.length
    const start = r * count
    ring.forEach(([x, y], i) => {
      vertices.push(x, y, row[0])
      if (r) {
        const a = start + i,
          b = start + ((i + 1) % count)
        const strip = [a - count, b, b - count, a - count, a, b]
        faces.push(...strip)
        if (panels) {
          const top = i >= 8 && i < 13
          const key =
            top && row[0] <= -1.2
              ? 'hood'
              : top && row[0] > 1.72
                ? 'deck'
                : 'fixed'
          panels[key].push(...strip)
        }
      }
    })
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  // Split after smoothing, so both sides keep matching reflections at the seams.
  if (panels) {
    for (const name of ['hood', 'deck']) {
      g.setIndex(panels[name])
      panels[name] = g.toNonIndexed()
    }
    g.setIndex(panels.fixed)
  }
  // Separate end caps keep the crease along the trunk edge.
  const ends = []
  for (const r of [0, rows.length - 1]) {
    const o = r * count
    for (let i = 1; i < count - 1; i++) {
      for (const j of r ? [0, i + 1, i] : [0, i, i + 1])
        ends.push(...vertices.slice((o + j) * 3, (o + j) * 3 + 3))
    }
  }
  const caps = new T.BufferGeometry()
  caps.setAttribute('position', new T.Float32BufferAttribute(ends, 3))
  caps.computeVertexNormals()
  return mergeGeometries([g.toNonIndexed(), caps])
}
function swatch(color, roughness = 0.46, metalness = 0.18) {
  return new T.MeshStandardMaterial({ color, metalness, roughness })
}
// An inexpensive moving environment reflection, also used on the glass.
// A horizon, strip lights and a broad softbox stand in for a cube capture.
function enamel(color, glass = false, weave = false) {
  return new T.ShaderMaterial({
    defines: weave ? { CARBON: 1 } : {},
    uniforms: {
      base: { value: new T.Color(color) },
      prior: { value: new T.Color(color) },
      sweep: { value: 4 },
      glass: { value: glass ? 1 : 0 },
      travel: { value: 0 },
      night: { value: 0 },
      daylight: { value: 0 },
    },
    vertexShader: `
 varying vec3 P,N;
 varying float station;
 #ifdef CARBON
 varying vec2 fabric;
 #endif
 void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  #ifdef CARBON
  fabric=vec2(position.x+position.z,position.x-position.z)*47.;
  #endif
  station=position.z; P=world.xyz; N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*world;
 }`,
    fragmentShader: `
 varying vec3 P,N;
 varying float station;
 #ifdef CARBON
 varying vec2 fabric;
 #endif
 uniform vec3 base,prior;
 uniform float sweep;
 uniform float glass,travel,night,daylight;
 void main(){
   vec3 n=normalize(N),v=normalize(cameraPosition-P);
   vec3 R=reflect(-v,n);
   float f=pow(1.-max(0.,dot(v,n)),3.);
   float y=R.y+.02*sin(R.x*28.+R.z*5.);
   float belt=smoothstep(-.07,.035,y);
   vec3 sky=mix(vec3(1.,.38,.14),vec3(.22,.18,.56),smoothstep(0.,.65,y));
   sky=mix(sky,mix(vec3(.92,.96,1.),vec3(.09,.38,.8),smoothstep(0.,.65,y)),daylight);
   sky=mix(sky,vec3(.08,.13,.39),night);
   vec3 env=mix(vec3(.025,.012,.054),sky,belt);
   float arc=abs(R.x*.68+R.y-.73);
   float strip=1.-smoothstep(.0,.07,arc);
   float key=clamp(.65*n.y+.44*n.x-.19*n.z,0.,1.);
   float shine=pow(max(0.,dot(R,normalize(vec3(-.6,.63,-.35)))),24.);
   float light=smoothstep(.87,1.,cos(travel*.4+P.z*.5+R.x*7.+R.z*4.));
   vec3 layer=mix(prior,base,smoothstep(-.15,.15,sweep-station));
   #ifdef CARBON
   // Local-space twill stays attached to the hood as it hinges. Fade
   // sub-pixel patterns at a distance to avoid shimmering at speed.
   vec2 fuv=fract(fabric);
   float ply=mod(floor(fabric.x)-floor(fabric.y),4.);
   float thread=ply<2.?fuv.x:fuv.y;
   float contrast=1.-smoothstep(.23,.85,length(fwidth(fabric)));
   layer*=1.+contrast*((ply<2.?.48:-.32)-.28*cos(thread*6.283));
   #endif
   vec3 paint=layer*(.53+key*.78+.36*n.y+.20*n.z)*(.96-.4*night);
   vec3 result=mix(paint,vec3(.007,.006,.027),glass)+env*(.065+f*.62+.19*glass);
   result+=vec3(.58,.84,1.)*(strip*(.34+.15*glass)+.38*shine+.11*light*belt);
   vec3 glint=mix(vec3(.94,.4,.16),vec3(.66,.9,1.),daylight);
   glint=mix(glint,vec3(.28,.54,1.),night);
   result+=glint*pow(1.-clamp(abs(y),0.,1.),24.)*.55;
   // Strip light and passing streetlamp highlights on clear coat.
   float lamp=pow(max(0.,cos(travel*.19635+P.z*.36+R.x*4.)),12.);
   result+=glint*lamp*(.03+.23*night)*max(n.y+.18,0.);
   result+=vec3(.23,.025,.045)*night*pow(abs(n.x),4.);
   result*=.52+.48*smoothstep(.13,.69,P.y);
   #ifdef CARBON
   result=mix(layer,result,.32);
   #endif
   float seam=abs(sweep-station);
   result+=vec3(.27,.84,1.)*(1.-glass)*(1.-smoothstep(.0,.15,seam))*(.3+.8*(1.-smoothstep(0.,.04,seam)));
   gl_FragColor=vec4(result,1.);
   #include <colorspace_fragment>
 }`,
  })
}
export function makeCoupe(part, rimPart, m4Part) {
  const car = new T.Group(),
    body = new T.Group(),
    wing = new T.Group(),
    wheels = []
  car.add(body)
  function hinge(y, z) {
    const joint = new T.Group(),
      skin = new T.Group()
    joint.position.set(0, y, z)
    skin.position.set(0, -y, -z)
    joint.add(skin)
    body.add(joint)
    return { joint, skin }
  }
  const hood = hinge(0.908, -1.2),
    deck = hinge(1.006, 1.72),
    lip = new T.Group(),
    foil = new T.Group()
  const panels = { hood: [], deck: [], fixed: [] }
  // The original shared shell. The realistic M4 replaces it on the coupe.
  const legacy = new T.Group(),
    legacyHood = new T.Group()
  body.add(legacy)
  hood.skin.add(legacyHood)
  wing.add(foil)
  deck.skin.add(wing, lip)
  let batch = new Map()
  const black = swatch(0x141424, 0.34),
    rubber = swatch(0x0a0910, 0.95, 0),
    silver = swatch(0xd2d4e5, 0.27, 0.44),
    graphite = swatch(0x404053, 0.29, 0.47),
    steel = swatch(0x797989, 0.55, 0.32),
    caliper = swatch(0xff2815, 0.42, 0.12),
    calipers = swatch(0xff2815, 0.42, 0.12),
    disc = swatch(0x797989, 0.55, 0.32),
    carbon = swatch(0x1a1b29, 0.3, 0.3),
    gloss = swatch(0x15151c, 0.2, 0.5),
    gold = swatch(0xffc13b, 0.28, 0.5),
    paint = enamel(0xffb509),
    twill = enamel(0x272938, false, true),
    glass = enamel(0x101226, true)
  const basic = (c) => new T.MeshBasicMaterial({ color: c })
  const stripe = basic(0xffffff)
  stripe.visible = false
  const red = basic(0xff0b39),
    hot = basic(0xff8a69),
    rear = basic(0x4d0719),
    white = basic(0xdcfaff)
  function add(m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    if (!batch.has(m)) batch.set(m, [])
    batch.get(m).push(g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z))
  }
  function flush(parent) {
    for (const [mat, geos] of batch)
      parent.add(new T.Mesh(mergeGeometries(geos), mat))
    batch.clear()
  }
  function box(m, x, y, z, w, h, l, ...rot) {
    add(m, new T.BoxGeometry(w, h, l), x, y, z, ...rot)
  }
  function tube(m, points, radius) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      false,
      'catmullrom',
      0.32,
    )
    add(m, new T.TubeGeometry(curve, points.length * 4, radius, 7, false))
  }
  function arch(z) {
    const t = Math.abs(Math.abs(z) - 1.48)
    return t < 0.427 ? 0.36 + Math.sqrt(0.427 ** 2 - t ** 2) : 0.165
  }
  const sections = []
  for (let i = 0; i <= 114; i++) {
    const z = (i - 57) * 0.04,
      tail = Math.max(0, z - 2),
      nose = Math.max(0, -z - 1.78)
    const haunch = Math.exp(-(((Math.abs(z) - 1.47) / 0.58) ** 2))
    sections.push([
      z,
      0.958 + haunch * 0.06 - tail * tail * 1.13 - nose * nose * 0.37,
      0.91 +
        z * 0.032 +
        haunch * 0.052 -
        0.32 * nose * nose -
        0.64 * tail * tail,
    ])
  }
  add(
    paint,
    loft(
      sections,
      (z, w, h) => {
        const b = arch(z),
          a = h - b
        return [
          [w * 0.88, b],
          [w * 0.975, b],
          [w * 0.995, b + 0.056 * a],
          [w * 0.98, b + 0.28 * a],
          [w, b + 0.68 * a],
          [w, b + 0.82 * a],
          [w * 0.985, h - 0.065 * a],
          [w * 0.95, h],
          [w * 0.84, h + 0.012],
          [w * 0.63, h - 0.012],
          [w * 0.06, h + 0.004],
        ]
      },
      panels,
    ),
  )
  const lining = new T.MeshStandardMaterial({
    color: 0x1b1c32,
    roughness: 0.86,
    side: T.BackSide,
  })
  for (const [name, panel] of [
    ['hood', hood],
    ['deck', deck],
  ]) {
    panel.inside = new T.Mesh(panels[name], lining)
    panel.inside.position.y = -0.023
    panel.inside.visible = false
    panel.surface = new T.Mesh(panels[name], paint)
    panel.skin.add(panel.surface, panel.inside)
  }
  // Rear valance, deck, diffuser and number plate recess
  box(paint, 0, 0.566, 2.255, 1.78, 0.457, 0.141)
  box(black, 0, 0.28, 2.268, 1.71, 0.235, 0.19)
  box(black, 0, 0.55, 2.329, 0.626, 0.203, 0.02)
  add(graphite, part('tray'))
  box(black, 0, 0.173, 2.172, 1.76, 0.082, 0.34)
  box(graphite, 0, 0.422, 2.328, 1.35, 0.017, 0.022)
  box(red, 0, 0.289, 2.372, 0.185, 0.052, 0.012)
  for (let row = 0; row < 3; row++)
    for (let j = -3; j <= 3; j++)
      box(hot, j * 0.024, 0.273 + row * 0.016, 2.382, 0.014, 0.009, 0.006)
  for (let i = -3; i <= 3; i++)
    add(black, part('fin'), i * 0.105, 0.171, 2.299, 0, i * 0.055)
  for (let s of [-1, 1]) {
    box(black, s * 0.948, 0.149, 0, 0.132, 0.082, 2.1)
    box(black, s * 0.977, 0.673, -0.846, 0.037, 0.163, 0.076, 0.21)
    box(black, s * 0.981, 0.823, 0.71, 0.028, 0.033, 0.179)
    box(black, s * 0.906, 1.017, -0.797, 0.274, 0.05, 0.08)
    add(
      black,
      part('mirrorCap'),
      s * 1.073,
      1.045,
      -0.807,
      -Math.PI / 2,
      s * 0.31,
    )
    add(
      paint,
      part('mirrorCap').scale(1.015, 1.01, 0.62),
      s * 1.073,
      1.085,
      -0.807,
      -Math.PI / 2,
      s * 0.31,
    )
    box(glass, s * 1.055, 1.052, -0.711, 0.169, 0.06, 0.01, 0, s * 0.31)
    // The side vent sits flush with the curved shell.
    for (let j = 0; j < 3; j++)
      box(
        graphite,
        s * 0.995,
        0.621 + 0.044 * j,
        -0.884,
        0.012,
        0.012,
        0.133,
        0.074,
      )

    // Sculpted tail light housings and twin hooked LEDs
    box(
      black,
      s * 0.642,
      0.813,
      2.293,
      0.563,
      0.165,
      0.087,
      0,
      0.038 * s,
      0.05 * s,
    )
    box(
      rear,
      s * 0.635,
      0.818,
      2.341,
      0.535,
      0.131,
      0.029,
      0,
      0.038 * s,
      0.05 * s,
    )
    for (const off of [0, 0.048]) {
      const path = [
        [0.381, 0.832],
        [0.52, 0.834],
        [0.797, 0.871],
        [0.872, 0.866],
        [0.866, 0.831],
        [0.796, 0.808],
        [0.631, 0.787],
      ]
      tube(
        red,
        path.map(([x, y]) => [s * x, y - off, 2.37]),
        0.022,
      )
      tube(
        hot,
        path.map(([x, y]) => [s * x, y - off + 0.004, 2.39]),
        0.006,
      )
    }
    box(black, s * 0.841, 0.48, 2.314, 0.103, 0.206, 0.052, 0, 0, -0.29 * s)
    box(red, s * 0.841, 0.48, 2.346, 0.021, 0.166, 0.018, 0, 0, -0.29 * s)
    for (let h = 0; h < 4; h++)
      box(rubber, s * 0.742, 0.42 + h * 0.026, 2.333, 0.07, 0.011, 0.016)
    for (let x of [0.46, 0.615]) {
      add(silver, part('tip'), s * x, 0.232, 2.461)
      add(graphite, part('sleeve'), s * x, 0.232, 2.461)
      add(rubber, new T.CircleGeometry(0.061, 32), s * x, 0.232, 2.39)
    }
    // Wrap the lamps into the rear quarters and add a shoulder crease.
    tube(
      rear,
      [
        [0.91 * s, 0.825, 2.291],
        [0.947 * s, 0.849, 2.108],
        [0.969 * s, 0.88, 1.972],
      ],
      0.044,
    )
    tube(
      red,
      [
        [0.915 * s, 0.853, 2.31],
        [0.966 * s, 0.869, 2.108],
        [0.986 * s, 0.906, 1.972],
      ],
      0.012,
    )
    tube(
      paint,
      [
        [0.907 * s, 0.781, 2.302],
        [0.961 * s, 0.799, 2.123],
        [0.995 * s, 0.82, 1.75],
        [1.007 * s, 0.846, 1.41],
        [0.957 * s, 0.81, 0.46],
        [0.958 * s, 0.78, -0.78],
      ],
      0.014,
    )
    box(graphite, s * 0.955, 0.192, 0, 0.142, 0.038, 2.035)
    box(paint, s * 0.993, 0.215, 0, 0.025, 0.035, 2.045)
    const side = s === 1 ? 0 : Math.PI
    add(graphite, part('surround'), 0, 0, -2.324, 0, side)
    add(rubber, part('insert'), 0, 0, -2.304, 0, side)
    add(rubber, part('duct'), 0, 0, -2.293, 0, side)
    for (let j = 0; j < 7; j++) {
      const row = 0.284 + 0.058 * j
      box(graphite, s * 0.199, row, -2.334, 0.314 - 0.003 * j, 0.018, 0.026)
      box(
        steel,
        s * 0.194,
        row + 0.007,
        -2.348,
        0.293 - 0.004 * j,
        0.006,
        0.005,
      )
    }
    for (let j = 0; j < 3; j++)
      box(
        graphite,
        s * 0.673,
        0.269 + j * 0.052,
        -2.324,
        0.333,
        0.014,
        0.012,
        0,
        0,
        s * 0.053,
      )
    box(black, s * 0.651, 0.595, -2.281, 0.451, 0.132, 0.058, 0, 0, 0.14 * s)
    tube(
      white,
      [
        [s * 0.447, 0.588, -2.32],
        [s * 0.66, 0.616, -2.32],
        [s * 0.854, 0.647, -2.318],
      ],
      0.012,
    )
    for (let x of [0.552, 0.733]) {
      const y = 0.547 + (x - 0.552) * 0.14
      tube(
        white,
        [
          [s * (x - 0.028), y + 0.047, -2.324],
          [s * x, y, -2.324],
          [s * (x + 0.074), y + 0.006, -2.324],
          [s * (x + 0.095), y + 0.06, -2.323],
        ],
        0.011,
      )
    }
  }
  box(black, 0, 0.168, -2.289, 1.877, 0.068, 0.192)
  // Recessed liners stop light and the opposite brake assembly showing
  // through the axle opening, even at full lift and lock.
  for (const z of [-1.48, 1.48]) {
    for (const side of [-1, 1])
      box(black, 0.589 * side, 0.483, z, 0.098, 0.655, 0.94)
  }
  flush(legacy)
  for (const s of [-1, 1]) {
    tube(
      paint,
      [
        [0.342 * s, 0.777, -2.263],
        [0.389 * s, 0.871, -1.943],
        [0.456 * s, 0.915, -1.54],
        [0.528 * s, 0.906, -1.231],
      ],
      0.013,
    )
  }
  flush(legacyHood)
  add(black, part('lip'), 0, 0.998, 2.128)
  flush(lip)
  const duck = new T.Group()
  add(carbon, part('lip').scale(1.03, 2.6, 1.3), 0, 0.998, 2.128)
  flush(duck)
  duck.visible = false
  deck.skin.add(duck)
  for (const s of [-1, 1]) add(black, part('stand'), s * 0.568, 0.985, 1.977)
  flush(wing)
  for (const s of [-1, 1]) {
    add(black, part('endplate'), s * 1.017, 1.269, 1.975)
    box(paint, s * 1.03, 1.342, 1.961, 0.008, 0.017, 0.332, -0.125)
  }
  add(black, part('wing'), 0, 1.268, 1.975)
  flush(foil)

  // The discs spin with the wheel. Calipers steer with it but stay upright.
  const wheel = new T.Group(),
    axle = new T.Group()
  const wheelPart = (key, mat, angle = 0) =>
    add(
      mat,
      part(key)
        .rotateZ(angle)
        .rotateY(Math.PI / 2),
    )
  wheelPart('caliper', calipers)
  flush(axle)
  axle.children[0].name = 'caliper'
  wheelPart('tire', rubber)
  // Two raised sidewall ribs and the stepped brake disc share existing batches.
  for (const radius of [0.286, 0.313]) {
    add(
      rubber,
      new T.TorusGeometry(radius, 0.0021, 4, 48),
      0.137,
      0,
      0,
      0,
      Math.PI / 2,
    )
  }
  // A compound stripe between the ribs, hidden on street tires.
  add(
    stripe,
    new T.TorusGeometry(0.2995, 0.0045, 4, 48),
    0.139,
    0,
    0,
    0,
    Math.PI / 2,
  )
  const tread = new T.Group()
  tread.name = 'tread'
  flush(tread)
  wheel.add(tread)
  const brake = new T.Group()
  brake.name = 'brake'
  const rotor = new T.Group()
  rotor.name = 'rotor'
  wheelPart('rotor', disc)
  flush(rotor)
  brake.add(rotor)
  // One reusable inspection insert. The other wheels and race camera
  // never draw the drilled face or the ventilation channels.
  const detail = new T.Group(),
    drilled = new T.Group(),
    slots = new T.Group()
  detail.add(drilled, slots)
  detail.visible = false
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    for (let j = 0; j < 3; j++) {
      const r = 0.135 + j * 0.028,
        t = a + j * 0.063
      add(
        black,
        new T.CircleGeometry(0.006, 8),
        0.0726,
        r * Math.cos(t),
        r * Math.sin(t),
        0,
        Math.PI / 2,
      )
    }
    box(
      black,
      0.06,
      0.215 * Math.cos(a),
      0.215 * Math.sin(a),
      0.011,
      0.002,
      0.03,
      a,
    )
  }
  flush(drilled)
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7
    box(
      black,
      0.073,
      0.163 * Math.cos(a),
      0.163 * Math.sin(a),
      0.002,
      0.081,
      0.005,
      a + 0.5,
    )
  }
  flush(slots)
  // A bell sits behind the fasteners when the disc lifts off its hub.
  add(
    graphite,
    new T.RingGeometry(0.037, 0.115, 48),
    0.079,
    0,
    0,
    0,
    Math.PI / 2,
  )
  for (const radius of [0.112, 0.207])
    add(
      steel,
      new T.RingGeometry(radius, radius + 0.003, 64),
      0.073,
      0,
      0,
      0,
      Math.PI / 2,
    )
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4
    add(
      silver,
      new T.CylinderGeometry(0.009, 0.009, 0.016, 6),
      0.086,
      0.064 * Math.cos(a),
      0.064 * Math.sin(a),
      0,
      0,
      Math.PI / 2,
    )
  }
  flush(detail)
  const bridge = new T.Group()
  bridge.visible = false
  box(graphite, 0.107, 0, 0.174, 0.014, 0.145, 0.054)
  for (const sign of [-1, 1]) {
    box(calipers, 0.111, sign * 0.064, 0.173, 0.012, 0.023, 0.067)
    add(
      silver,
      new T.CylinderGeometry(0.008, 0.008, 0.009, 6),
      0.122,
      sign * 0.064,
      0.174,
      0,
      0,
      Math.PI / 2,
    )
  }
  for (let j = 0; j < 3; j++)
    box(
      j === 0 ? silver : j === 1 ? calipers : steel,
      0.116,
      (j - 1) * 0.017,
      0.174,
      0.005,
      0.01,
      0.043,
      -0.32,
    )
  flush(bridge)
  add(
    black,
    new T.CylinderGeometry(0.103, 0.103, 0.025, 28),
    0.075,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  add(steel, new T.RingGeometry(0.081, 0.089, 28), 0.088, 0, 0, 0, Math.PI / 2)
  add(
    black,
    new T.CylinderGeometry(0.036, 0.036, 0.046, 24),
    0.142,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  flush(brake)
  wheel.add(brake)
  // Build only designs the player has seen. The four mounts share both
  // material batches, and swapping faces never touches the tire or brake.
  const faces = new Map()
  function face(style) {
    if (faces.has(style)) return faces.get(style)
    const set = new T.Group()
    const main =
      style === 1
        ? swatch(0xdd8538, 0.29, 0.38)
        : style === 2
          ? swatch(0xfff9ed, 0.34, 0.16)
          : style === 3
            ? gloss
            : style === 4
              ? gold
              : graphite
    const accent =
      style === 1 || style === 4
        ? graphite
        : style === 2 || style === 3
          ? caliper
          : silver
    const forged = style === 1 || style === 4
    const insert = (key, mat, angle = 0) =>
      add(
        mat,
        rimPart(key)
          .rotateZ(angle)
          .rotateY(Math.PI / 2),
      )
    wheelPart('barrel', main)
    wheelPart('bead', style && style !== 3 ? main : accent)
    wheelPart('hub', main)
    for (let i = 0; i < 5; i++)
      wheelPart('lug', accent, i * Math.PI * 0.4 + 0.6)
    if (style === 2) {
      for (let i = 0; i < 10; i++) insert('turbine', main, i * Math.PI * 0.2)
      insert('rimband', main)
      insert('stripe', accent)
    } else if (forged) {
      for (let i = 0; i < 6; i++) {
        insert('bronze', main, (i * Math.PI) / 3)
        insert('inset', accent, (i * Math.PI) / 3)
      }
    } else {
      for (let i = 0; i < 5; i++) {
        wheelPart('fork', main, i * Math.PI * 0.4)
        wheelPart('facet', accent, i * Math.PI * 0.4)
      }
    }
    add(accent, new T.CircleGeometry(0.023, 16), 0.166, 0, 0, 0, Math.PI / 2)
    flush(set)
    faces.set(style, set)
    return set
  }
  let fitted
  for (let s of [-1, 1])
    for (let z of [-1.48, 1.48]) {
      const mount = axle.clone(),
        rim = wheel.clone()
      const rotor = rim.getObjectByName('rotor')
      if (s === 1 && z < 0) {
        rotor.add(detail)
        mount.getObjectByName('caliper').add(bridge)
      }
      mount.add(rim)
      mount.position.set(0.874 * s, 0.36, z)
      mount.scale.x = s
      wheels.push({
        mount,
        rim,
        brake: rim.getObjectByName('brake'),
        rotor,
        detail: s === 1 && z < 0 ? detail : null,
        bridge: s === 1 && z < 0 ? bridge : null,
        caliper: mount.getObjectByName('caliper'),
        tread: rim.getObjectByName('tread'),
        side: s,
        z,
      })
      car.add(mount)
    }
  // Each model's greenhouse, pillars, door shut lines, roof and badge.
  // The lower body, lamps, grille and every hinge are shared, so all of
  // the garage's exploded views and installs work on every model.
  const models = {
    coupe: {
      rows: [
        [-1.19, 0.83, 0.89, 0.9],
        [-1.12, 0.84, 0.87, 0.94],
        [-0.46, 0.727, 0.91, 1.334],
        [-0.29, 0.736, 0.918, 1.39],
        [0.37, 0.75, 0.94, 1.417],
        [0.69, 0.774, 0.946, 1.389],
        [1.44, 0.83, 0.977, 1.068],
        [1.66, 0.81, 0.98, 1.004],
      ],
      rail: [
        [0.849, 0.893, -1.13],
        [0.698, 1.344, -0.43],
        [0.643, 1.411, -0.235],
        [0.665, 1.414, 0.57],
        [0.712, 1.361, 0.8],
        [0.86, 1.012, 1.649],
      ],
      sail: [
        [0.743, 1.373, 0.735],
        [0.777, 1.24, 1.01],
        [0.84, 0.989, 1.41],
      ],
      sailWidth: 0.068,
      pillars: [[0.777, 1.166, 0.17]],
      doors: [
        [
          [-0.766, 0.866, 0.97],
          [-0.777, 0.746, 0.972],
          [-0.755, 0.482, 0.958],
          [-0.729, 0.269, 0.956],
          [-0.571, 0.23, 0.956],
          [0.59, 0.23, 0.956],
          [0.774, 0.267, 0.963],
          [0.852, 0.46, 0.96],
          [0.857, 0.686, 0.974],
          [0.81, 0.82, 0.977],
          [0.829, 0.92, 0.969],
        ],
      ],
      handles: [],
      roof: [1.433, 0.145, 0.79, -0.02],
      stop: [1.326, 0.927],
    },
    // A longer roof and a more upright rear window over a separate trunk,
    // with a B-pillar between front and rear doors.
    sedan: {
      rows: [
        [-1.19, 0.83, 0.89, 0.9],
        [-1.12, 0.84, 0.87, 0.94],
        [-0.52, 0.727, 0.91, 1.37],
        [-0.33, 0.736, 0.918, 1.445],
        [0.6, 0.752, 0.94, 1.47],
        [0.98, 0.774, 0.946, 1.43],
        [1.34, 0.822, 0.972, 1.14],
        [1.5, 0.812, 0.978, 1.02],
      ],
      rail: [
        [0.849, 0.893, -1.13],
        [0.698, 1.38, -0.49],
        [0.643, 1.466, -0.3],
        [0.662, 1.47, 0.62],
        [0.712, 1.418, 1],
        [0.856, 1.02, 1.5],
      ],
      sail: [
        [0.738, 1.415, 0.98],
        [0.79, 1.24, 1.2],
        [0.84, 1.0, 1.42],
      ],
      sailWidth: 0.062,
      trim: true,
      pillars: [[0.775, 1.175, 0.05]],
      doors: [
        [
          [-0.766, 0.866, 0.97],
          [-0.777, 0.746, 0.972],
          [-0.755, 0.482, 0.958],
          [-0.729, 0.269, 0.956],
          [-0.571, 0.23, 0.956],
          [-0.05, 0.23, 0.956],
          [0.04, 0.25, 0.958],
          [0.05, 0.48, 0.962],
          [0.05, 0.7, 0.975],
          [0.04, 0.85, 0.976],
          [0.05, 0.92, 0.969],
        ],
        [
          [0.1, 0.92, 0.969],
          [0.11, 0.85, 0.976],
          [0.11, 0.7, 0.975],
          [0.11, 0.48, 0.962],
          [0.12, 0.25, 0.958],
          [0.2, 0.23, 0.956],
          [0.59, 0.23, 0.956],
          [0.774, 0.267, 0.963],
          [0.852, 0.46, 0.96],
          [0.857, 0.686, 0.974],
          [0.81, 0.82, 0.977],
          [0.829, 0.92, 0.969],
        ],
      ],
      handles: [
        [0.972, -0.3],
        [0.978, 0.55],
      ],
      roof: [1.488, 0.32, 1.02, -0.01],
      stop: [1.418, 1.04],
    },
  }
  // A plain registration plate, without manufacturer marks.
  function plate(text, y, z) {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 128
    const g = c.getContext('2d')
    g.fillStyle = '#fdf5e0'
    g.fillRect(0, 0, 512, 128)
    g.strokeStyle = '#12122b'
    g.lineWidth = 6
    g.strokeRect(6, 6, 500, 116)
    g.fillStyle = '#12122b'
    g.font = '900 78px Arial'
    g.textAlign = 'center'
    g.fillText(text, 256, 92)
    const texture = new T.CanvasTexture(c)
    texture.colorSpace = T.SRGBColorSpace
    const mesh = new T.Mesh(
      new T.PlaneGeometry(0.52, 0.12),
      new T.MeshBasicMaterial({ map: texture }),
    )
    mesh.position.set(0, y, z)
    return mesh
  }
  const cabins = new T.Group(),
    builtCabins = new Map()
  body.add(cabins)
  function cabin(model, badgeText) {
    const id = model + badgeText
    if (builtCabins.has(id)) return builtCabins.get(id)
    if (m4Part && model === 'coupe') {
      const group = new T.Group()
      const roof = new T.Mesh(m4Part('m4Roof'), black)
      roof.name = 'roof'
      group.add(roof)
      group.add(plate('S7 • ' + badgeText, 0.6, 2.4515))
      group.visible = false
      cabins.add(group)
      builtCabins.set(id, group)
      return group
    }
    const m = models[model] ?? models.coupe,
      group = new T.Group()
    add(
      glass,
      loft(m.rows, (z, w, b, h) => [
        [w * 0.91, b],
        [w, b + 0.012],
        [w - 0.114 * (h - b), b + (h - b) * 0.8],
        [w * 0.89, h - 0.023],
        [w * 0.81, h],
        [w * 0.48, h + 0.015],
        [w * 0.07, h + 0.021],
      ]),
    )
    const [roofY, roofZ, roofLength, roofTilt] = m.roof
    const roof = new T.Mesh(new T.BoxGeometry(1.17, 0.024, roofLength), black)
    roof.position.set(0, roofY, roofZ)
    roof.rotation.x = roofTilt
    roof.name = 'roof'
    group.add(roof)
    box(red, 0, m.stop[0], m.stop[1], 0.63, 0.018, 0.027)
    for (const s of [-1, 1]) {
      tube(
        paint,
        m.rail.map(([x, y, z]) => [x * s, y, z]),
        0.039,
      )
      tube(
        paint,
        m.sail.map(([x, y, z]) => [x * s, y, z]),
        m.sailWidth,
      )
      for (const [x, y, z] of m.pillars)
        box(black, s * x, y, z, 0.032, 0.455, 0.093, 0.11, 0, s * 0.14)
      // Door shut lines sit flush with the curved shell.
      for (const door of m.doors)
        tube(
          graphite,
          door.map(([z, y, x]) => [s * x, y, z]),
          0.004,
        )
      // A bright window line along the base of the side glass.
      if (m.trim)
        tube(
          silver,
          m.rows
            .slice(1, -1)
            .map(([z, w, b]) => [s * (w + 0.006), b + 0.008, z]),
          0.008,
        )
      for (const [x, z] of m.handles)
        box(graphite, s * x, 0.8, z, 0.022, 0.028, 0.15)
    }
    flush(group)
    const c = document.createElement('canvas')
    c.width = 1536
    c.height = 512
    const g = c.getContext('2d')
    g.fillStyle = '#fdf5e0'
    g.fillRect(559, 241, 418, 130)
    g.fillStyle = '#12122b'
    g.font = '900 83px Arial'
    g.textAlign = 'center'
    g.fillText('S7 • ' + badgeText, 768, 336)
    g.beginPath()
    g.arc(768, 131, 48, 0, Math.PI * 2)
    g.fill()
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.moveTo(768, 131)
      g.arc(768, 131, 32, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2)
      g.fillStyle = i % 2 ? '#2694fc' : 'white'
      g.fill()
    }
    g.fillStyle = '#181629'
    g.font = 'italic 900 42px Arial'
    g.fillText(badgeText, 1265, 219)
    ;['#24bfff', '#212c84', '#fb2346'].forEach((v, i) => {
      g.fillStyle = v
      g.fillRect(1186 + i * 11, 188, 10, 31)
    })
    const texture = new T.CanvasTexture(c)
    texture.colorSpace = T.SRGBColorSpace
    const badge = new T.Mesh(
      new T.PlaneGeometry(2, 0.667),
      new T.MeshBasicMaterial({ map: texture, transparent: true }),
    )
    badge.position.set(0, 0.617, 2.362)
    group.add(badge)
    group.visible = false
    cabins.add(group)
    builtCabins.set(id, group)
    return group
  }

  // Body kits: 1 street aero, 2 GT widebody, 3 competition, 4 CS carbon.
  // Every piece records the direction it slides out in the exploded view.
  const kits = new T.Group(),
    hoodKits = new T.Group(),
    builtKits = new Map([[0, []]])
  body.add(kits)
  hood.skin.add(hoodKits)
  function kit(look) {
    if (builtKits.has(look)) return builtKits.get(look)
    const pieces = [],
      wide = look === 2,
      winglets = look === 2 || look === 4,
      vents = look >= 3,
      diffuser = look !== 3
    const piece = (parent, dir, make) => {
      const group = new T.Group()
      group.userData.dir = new T.Vector3(...dir)
      make()
      flush(group)
      group.userData.center = new T.Box3()
        .setFromObject(group)
        .getCenter(new T.Vector3())
      group.visible = false
      parent.add(group)
      pieces.push(group)
    }
    piece(kits, [0, -0.25, -1], () => {
      const width = wide ? 1.96 : 1.86
      box(carbon, 0, 0.122, -2.34, width, 0.022, wide ? 0.36 : 0.28)
      for (const s of [-1, 1]) {
        box(carbon, s * (width / 2 - 0.01), 0.15, -2.33, 0.02, 0.07, 0.26)
        if (winglets)
          for (const y of [0.31, 0.39])
            box(
              carbon,
              s * 0.9,
              y,
              -2.27,
              0.2,
              0.016,
              0.1,
              0,
              s * 0.2,
              s * 0.35,
            )
      }
    })
    for (const s of [-1, 1])
      piece(kits, [s, -0.3, 0], () => {
        const x = s * (wide ? 1.02 : 0.99)
        box(carbon, x, 0.12, 0, 0.07, 0.05, wide ? 2 : 1.95)
        box(carbon, x + s * 0.03, 0.14, 0.95, 0.12, 0.012, 0.08)
        if (wide)
          for (const z of [-1.48, 1.48]) {
            const arc = []
            for (let i = 0; i <= 8; i++) {
              const t = Math.PI * (0.12 + (0.76 * i) / 8)
              arc.push([
                s * 1.03,
                0.36 + 0.47 * Math.sin(t),
                z + 0.47 * Math.cos(t),
              ])
            }
            tube(paint, arc, 0.05)
          }
      })
    if (diffuser)
      piece(kits, [0, -0.25, 1], () => {
        box(carbon, 0, 0.12, 2.44, wide ? 1.6 : 1.4, 0.02, 0.3)
        for (const x of [-0.3, -0.1, 0.1, 0.3])
          box(carbon, x, 0.17, 2.45, 0.018, 0.12, 0.28)
      })
    if (vents)
      piece(hoodKits, [0, 1, 0], () => {
        for (const s of [-1, 1]) {
          box(black, s * 0.32, 0.912, -1.55, 0.26, 0.01, 0.34)
          for (let j = 0; j < 5; j++)
            box(
              look === 4 ? carbon : graphite,
              s * 0.32,
              0.92,
              -1.68 + j * 0.065,
              0.24,
              0.008,
              0.02,
            )
        }
      })
    builtKits.set(look, pieces)
    return pieces
  }
  const shade = document.createElement('canvas')
  shade.width = shade.height = 128
  const sc = shade.getContext('2d'),
    gradient = sc.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#060310ff')
  gradient.addColorStop(0.63, '#060310d9')
  gradient.addColorStop(1, '#06031000')
  sc.fillStyle = gradient
  sc.fillRect(0, 0, 128, 128)
  // Bake a contact lobe beneath each tire into the same shadow texture.
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      const x = 64 + (side * 0.874 * 128) / 3.82,
        y = 64 + (end * 1.48 * 128) / 6.9
      const patch = sc.createRadialGradient(x, y, 2, x, y, 9)
      patch.addColorStop(0, '#030210')
      patch.addColorStop(1, '#03021000')
      sc.fillStyle = patch
      sc.fillRect(x - 10, y - 10, 20, 20)
    }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.82, 6.9),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shade),
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.017
  car.add(shadow)
  // The realistic M4 shell from tools/m4.sculta. It keeps the wheels,
  // aero, kits and garage hardware; only its own hinges differ.
  const real = new T.Group(),
    realHood = new T.Group(),
    legacyPanels = { hood: hood.surface.geometry, deck: deck.surface.geometry },
    hinges = {
      legacy: { hood: [0.908, -1.2], deck: [1.006, 1.72] },
      real: { hood: [0.965, -0.665], deck: [0.99, 1.655] },
    }
  real.visible = realHood.visible = false
  body.add(real)
  hood.skin.add(realHood)
  let realPanels = null
  if (m4Part) {
    const lens = new T.MeshStandardMaterial({
      color: 0x10121c,
      metalness: 0.6,
      roughness: 0.12,
    })
    for (const [name, mat] of [
      ['m4Body', paint],
      ['m4Mirror', paint],
      ['m4Flare', paint],
      ['m4Glass', glass],
      ['m4MirrorGlass', glass],
      ['m4Frame', black],
      ['m4Sill', black],
      ['m4Grille', graphite],
      ['m4Cavity', rubber],
      ['m4Liner', rubber],
      ['m4Lens', lens],
      ['m4Drl', white],
      ['m4Tail', rear],
      ['m4TailGlow', red],
    ])
      add(mat, m4Part(name))
    // Shared exhaust and diffuser hardware from the original car.
    add(graphite, part('tray'))
    for (let i = -3; i <= 3; i++)
      add(black, part('fin'), i * 0.105, 0.171, 2.299, 0, i * 0.055)
    for (const s of [-1, 1])
      for (const x of [0.46, 0.615]) {
        add(silver, part('tip'), s * x, 0.232, 2.461)
        add(graphite, part('sleeve'), s * x, 0.232, 2.461)
        add(rubber, new T.CircleGeometry(0.061, 32), s * x, 0.232, 2.39)
      }
    flush(real)
    realPanels = { hood: m4Part('m4Hood'), deck: m4Part('m4Deck') }
  }
  const shown = { cabin: cabin('coupe', 'M4'), kit: 0 }
  shown.cabin.visible = true
  return {
    car,
    body,
    wing,
    hood,
    deck,
    lip,
    foil,
    wheels,
    paint: paint.uniforms,
    duck,
    // The pieces of the fitted body kit, for the exploded view.
    get kit() {
      return kit(shown.kit)
    },
    apply(build) {
      // Visual variants come from each part's look; older callers pass
      // slot indices, which are the same thing for the original parts.
      const look = build.looks ?? build
      paint.uniforms.base.value.setHex(build.paint)
      const aero = look.Aero ?? 0
      wing.visible = aero === 1
      lip.visible = aero === 0
      duck.visible = aero === 2
      body.position.y = build.height
      const model = build.model ?? 'coupe',
        badge = build.badge ?? 'M4'
      if (shown.cabin !== cabin(model, badge)) {
        shown.cabin.visible = false
        shown.cabin = cabin(model, badge)
        shown.cabin.visible = true
      }
      const realistic = !!realPanels && model === 'coupe'
      real.visible = realHood.visible = realistic
      legacy.visible = legacyHood.visible = !realistic
      for (const [name, panel] of [
        ['hood', hood],
        ['deck', deck],
      ]) {
        const shape = realistic ? realPanels[name] : legacyPanels[name]
        panel.surface.geometry = panel.inside.geometry = shape
        const [y, z] = hinges[realistic ? 'real' : 'legacy'][name]
        panel.joint.position.set(0, y, z)
        panel.skin.position.set(0, -y, -z)
      }
      const fittedKit = look.Body ?? 0
      hood.surface.material = fittedKit >= 3 ? twill : paint
      shown.cabin.getObjectByName('roof').material =
        fittedKit === 4 ? twill : black
      if (shown.kit !== fittedKit) {
        for (const piece of kit(shown.kit)) piece.visible = false
        for (const piece of kit(fittedKit)) piece.visible = true
        shown.kit = fittedKit
      }
      const tire = look.Tires ?? 0
      stripe.visible = tire > 0
      stripe.color.setHex([0xffffff, 0xff3b30, 0xffd21a, 0xf4f4ff][tire])
      const brakes = look.Brakes ?? 0
      slots.visible = brakes === 1
      drilled.visible = !slots.visible
      calipers.color.setHex([0xff2815, 0xffd21a, 0xffb21e, 0x1f6bff][brakes])
      disc.color.setHex(brakes === 2 ? 0x4a4440 : 0x797989)
      const style = look.Rims ?? 0
      if (fitted !== style) {
        const design = face(style)
        for (const wheel of wheels) {
          if (wheel.face) wheel.rim.remove(wheel.face)
          wheel.face = design.clone()
          wheel.rim.add(wheel.face)
        }
        fitted = style
      }
    },
    pose(state, travel, night, daylight = 0) {
      for (let { mount, rim } of wheels) {
        rim.rotation.x = state.spin
        if (mount.position.z < 0) mount.rotation.y = -state.wheel * 0.218
      }
      body.rotation.z = state.roll
      body.rotation.x = state.pitch
      for (let mat of [paint, glass, twill]) {
        mat.uniforms.travel.value = travel
        mat.uniforms.night.value = night
        mat.uniforms.daylight.value = daylight
      }
    },
  }
}
