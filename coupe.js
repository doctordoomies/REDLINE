import * as T from './three.js'
import { mergeGeometries } from './utils.js'

// A swept body with independent wheel openings and continuous normals.
function loft(rows, profile) {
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
        faces.push(a - count, b, b - count, a - count, a, b)
      }
    })
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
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
function enamel(color, glass = false) {
  return new T.ShaderMaterial({
    uniforms: {
      base: { value: new T.Color(color) },
      glass: { value: glass ? 1 : 0 },
      travel: { value: 0 },
      night: { value: 0 },
    },
    vertexShader: `
 varying vec3 P,N;
 void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  P=world.xyz; N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*world;
 }`,
    fragmentShader: `
 varying vec3 P,N;
 uniform vec3 base;
 uniform float glass,travel,night;
 void main(){
   vec3 n=normalize(N),v=normalize(cameraPosition-P);
   vec3 R=reflect(-v,n);
   float f=pow(1.-max(0.,dot(v,n)),3.);
   float y=R.y+.02*sin(R.x*28.+R.z*5.);
   float belt=smoothstep(-.07,.035,y);
   vec3 sky=mix(vec3(1.,.38,.14),vec3(.22,.18,.56),smoothstep(0.,.65,y));
   sky=mix(sky,vec3(.12,.21,.5),night);
   vec3 env=mix(vec3(.025,.012,.054),sky,belt);
   float arc=abs(R.x*.68+R.y-.73);
   float strip=1.-smoothstep(.0,.07,arc);
   float key=clamp(.65*n.y+.44*n.x-.19*n.z,0.,1.);
   float shine=pow(max(0.,dot(R,normalize(vec3(-.6,.63,-.35)))),24.);
   float light=smoothstep(.87,1.,cos(travel*.4+P.z*.5+R.x*7.+R.z*4.));
   vec3 paint=base*(.53+key*.78+.36*n.y+.20*n.z)*(.96-.4*night);
   vec3 result=mix(paint,vec3(.007,.006,.027),glass)+env*(.065+f*.62+.19*glass);
   result+=vec3(.58,.84,1.)*(strip*(.34+.15*glass)+.38*shine+.11*light*belt);
   result+=vec3(.74,.35,.16)*pow(1.-clamp(abs(y),0.,1.),24.)*.48;
   result*=.52+.48*smoothstep(.13,.69,P.y);
   gl_FragColor=vec4(result,1.);
   #include <colorspace_fragment>
 }`,
  })
}
export function makeCoupe() {
  const car = new T.Group(),
    body = new T.Group(),
    wing = new T.Group(),
    wheels = []
  car.add(body)
  body.add(wing)
  let batch = new Map()
  const black = swatch(0x141424, 0.34),
    rubber = swatch(0x0a0910, 0.95, 0),
    silver = swatch(0xb7b8ce, 0.31, 0.55),
    paint = enamel(0xffb509),
    glass = enamel(0x101226, true)
  const basic = (c) => new T.MeshBasicMaterial({ color: c })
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
    loft(sections, (z, w, h) => {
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
    }),
  )
  add(
    glass,
    loft(
      [
        [-1.19, 0.83, 0.89, 0.9],
        [-1.12, 0.84, 0.87, 0.94],
        [-0.46, 0.727, 0.91, 1.334],
        [-0.29, 0.736, 0.918, 1.39],
        [0.37, 0.75, 0.94, 1.417],
        [0.69, 0.774, 0.946, 1.389],
        [1.44, 0.83, 0.977, 1.068],
        [1.66, 0.81, 0.98, 1.004],
      ],
      (z, w, b, h) => [
        [w * 0.91, b],
        [w, b + 0.012],
        [w - 0.114 * (h - b), b + (h - b) * 0.8],
        [w * 0.89, h - 0.023],
        [w * 0.81, h],
        [w * 0.48, h + 0.015],
        [w * 0.07, h + 0.021],
      ],
    ),
  )
  // Rear valance, deck, diffuser and number plate recess
  box(paint, 0, 0.566, 2.255, 1.78, 0.457, 0.141)
  box(black, 0, 0.28, 2.268, 1.71, 0.235, 0.19)
  box(black, 0, 0.55, 2.329, 0.626, 0.203, 0.02)
  box(black, 0, 0.998, 2.115, 1.77, 0.044, 0.147, 0.053)
  box(black, 0, 0.158, 2.23, 1.93, 0.065, 0.24)
  box(black, 0, 1.433, 0.145, 1.17, 0.024, 0.79, -0.02)
  box(red, 0, 1.326, 0.927, 0.63, 0.018, 0.027)
  for (let i = -3; i <= 3; i++)
    box(black, i * 0.105, 0.174, 2.353, 0.017, 0.104, 0.189, -0.28)
  for (let s of [-1, 1]) {
    tube(
      paint,
      [
        [0.849 * s, 0.893, -1.13],
        [0.698 * s, 1.344, -0.43],
        [0.643 * s, 1.411, -0.235],
        [0.665 * s, 1.414, 0.57],
        [0.712 * s, 1.361, 0.8],
        [0.86 * s, 1.012, 1.649],
      ],
      0.039,
    )
    tube(
      paint,
      [
        [0.743 * s, 1.373, 0.735],
        [0.777 * s, 1.24, 1.01],
        [0.84 * s, 0.989, 1.41],
      ],
      0.068,
    )
    box(black, s * 0.777, 1.166, 0.17, 0.032, 0.455, 0.093, 0.11, 0, s * 0.14)
    box(black, s * 0.948, 0.149, 0, 0.132, 0.082, 2.1)
    box(black, s * 0.977, 0.673, -0.846, 0.037, 0.163, 0.076, 0.21)
    box(black, s * 0.981, 0.823, 0.71, 0.028, 0.033, 0.179)
    box(black, s * 0.906, 1.017, -0.797, 0.274, 0.05, 0.08)
    box(black, s * 1.073, 1.053, -0.807, 0.23, 0.096, 0.193, 0, s * 0.31)
    box(paint, s * 1.078, 1.095, -0.806, 0.22, 0.038, 0.17, 0, s * 0.31)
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
      add(
        silver,
        new T.CylinderGeometry(0.078, 0.078, 0.22, 24, true),
        s * x,
        0.232,
        2.347,
        Math.PI / 2,
      )
      add(silver, new T.TorusGeometry(0.071, 0.009, 8, 24), s * x, 0.232, 2.454)
      add(basic(0x080613), new T.CircleGeometry(0.063, 24), s * x, 0.232, 2.461)
    }
    box(black, s * 0.205, 0.436, -2.292, 0.38, 0.53, 0.075)
    for (let j = 0; j < 7; j++)
      box(silver, s * (0.05 + 0.051 * j), 0.436, -2.333, 0.008, 0.481, 0.012)
    box(black, s * 0.654, 0.593, -2.281, 0.453, 0.133, 0.058, 0, 0, 0.14 * s)
    box(white, s * 0.67, 0.61, -2.313, 0.33, 0.022, 0.03, 0, 0, 0.14 * s)
    for (let x of [0.573, 0.742])
      box(white, s * x, 0.582, -2.318, 0.032, 0.077, 0.02, 0, 0, s * 0.38)
    box(rubber, s * 0.672, 0.322, -2.285, 0.405, 0.157, 0.066)
  }
  box(black, 0, 0.168, -2.289, 1.877, 0.068, 0.192)
  flush(body)
  for (const s of [-1, 1]) {
    box(black, s * 0.568, 1.12, 1.976, 0.03, 0.31, 0.129, -0.26)
    box(black, s * 1.018, 1.285, 1.971, 0.031, 0.166, 0.464, 0.08)
  }
  box(black, 0, 1.275, 1.975, 2.055, 0.046, 0.416, 0.086)
  flush(wing)
  add(
    rubber,
    new T.CylinderGeometry(0.357, 0.357, 0.26, 36),
    0,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  add(
    black,
    new T.CylinderGeometry(0.28, 0.28, 0.285, 36),
    0,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  add(
    silver,
    new T.TorusGeometry(0.263, 0.008, 6, 36),
    0.144,
    0,
    0,
    0,
    Math.PI / 2,
  )
  for (let j = 0; j < 10; j++) {
    let a = (j * Math.PI) / 5
    box(
      silver,
      0.148,
      0.153 * Math.cos(a),
      0.153 * Math.sin(a),
      0.016,
      0.211,
      0.017,
      a + 0.175,
    )
    box(
      black,
      0.152,
      0.147 * Math.cos(a),
      0.147 * Math.sin(a),
      0.024,
      0.215,
      0.019,
      a - 0.16,
    )
  }
  add(
    silver,
    new T.CylinderGeometry(0.058, 0.058, 0.032, 20),
    0.155,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  const template = new T.Group()
  flush(template)
  for (let s of [-1, 1])
    for (let z of [-1.48, 1.48]) {
      const w = template.clone()
      w.position.set(0.874 * s, 0.36, z)
      w.rotation.order = 'YXZ'
      w.scale.x = s
      wheels.push(w)
      car.add(w)
    }
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 512
  const g = c.getContext('2d')
  g.fillStyle = '#fdf5e0'
  g.fillRect(559, 241, 418, 130)
  g.fillStyle = '#12122b'
  g.font = '900 83px Arial'
  g.textAlign = 'center'
  g.fillText('S7 • M4', 768, 336)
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
  g.fillText('M4', 1265, 219)
  ;['#24bfff', '#212c84', '#fb2346'].forEach((v, i) => {
    g.fillStyle = v
    g.fillRect(1186 + i * 11, 188, 10, 31)
  })
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  let badge = new T.Mesh(
    new T.PlaneGeometry(2, 0.667),
    new T.MeshBasicMaterial({ map: texture, transparent: true }),
  )
  badge.position.set(0, 0.617, 2.362)
  body.add(badge)
  const shade = document.createElement('canvas')
  shade.width = shade.height = 128
  const sc = shade.getContext('2d'),
    gradient = sc.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#060310ff')
  gradient.addColorStop(0.63, '#060310d9')
  gradient.addColorStop(1, '#06031000')
  sc.fillStyle = gradient
  sc.fillRect(0, 0, 128, 128)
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
  return {
    car,
    body,
    wing,
    apply(build) {
      paint.uniforms.base.value.setHex(build.paint)
      wing.visible = !!build.Aero
      body.position.y = build.height
    },
    pose(state, travel, night) {
      for (let w of wheels) {
        w.rotation.x = state.spin
        if (w.position.z < 0) w.rotation.y = -state.wheel * 0.218
      }
      body.rotation.z = state.roll
      body.rotation.x = state.pitch
      for (let mat of [paint, glass]) {
        mat.uniforms.travel.value = travel
        mat.uniforms.night.value = night
      }
    },
  }
}
