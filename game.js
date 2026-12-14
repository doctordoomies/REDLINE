import { Run, sectors } from './race.js'
import * as T from './three.js'
import { mergeGeometries } from './utils.js'
const $ = (id) => document.getElementById(id),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(59, 1, 0.08, 420),
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
$('sky').after(renderer.domElement)
scene.fog = new T.FogExp2(0xff926f, 0.008)
scene.add(new T.HemisphereLight(0xffeeee, 0xc790eb, 1.8))
const sun = new T.DirectionalLight(0xffdbb0, 2.1)
sun.position.set(5, 8, -4)
scene.add(sun)
let seed = 7
function rand() {
  return (seed = (seed * 16807) % 2147483647) / 2147483647
}
function resize() {
  let w = innerWidth,
    h = innerHeight,
    c = $('sky'),
    g = c.getContext('2d')
  c.width = w
  c.height = h
  cam.aspect = w / h
  cam.fov = w < h ? 72 : 59
  cam.updateProjectionMatrix()
  renderer.setSize(w, h)
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65))
  let grad = g.createLinearGradient(0, 0, 0, h * 0.5)
  ;['#170e40', '#52206e', '#b13980', '#ff7066', '#ffbc65'].forEach((v, i) =>
    grad.addColorStop(i / 4, v),
  )
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 260; i++) {
    g.fillStyle = 'rgba(255,255,255,' + rand() * 0.7 + ')'
    g.fillRect(rand() * w, rand() * h * 0.32, 1.6, 1.6)
  }
  let x = w * 0.5,
    y = h * 0.396,
    r = Math.min(h * 0.102, w * 0.2)
  let glow = g.createRadialGradient(x, y, r * 0.5, x, y, r * 2.8)
  glow.addColorStop(0, '#ffdf73')
  glow.addColorStop(1, '#ff562000')
  g.fillStyle = glow
  g.fillRect(0, 0, w, h)
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.clip()
  g.fillStyle = '#fff6ad'
  g.fillRect(0, 0, w, y)
  for (let i = 0; i < 9; i++)
    g.fillRect(0, y + (i * r) / 9, w, r / 10 - (i * r) / 110)
  g.restore()
  for (let j = 0; j < 3; j++) {
    g.fillStyle = ['#cd5373', '#973d74', '#572963'][j]
    g.beginPath()
    g.moveTo(0, h)
    for (let i = 0; i < w + 60; i += 36)
      g.lineTo(
        i,
        h *
          (0.46 +
            j * 0.028 -
            (0.05 + rand() * 0.12) * Math.min(1, (Math.abs(i - x) / w) * 3)),
      )
    g.lineTo(w, h)
    g.fill()
  }
}
onresize = resize
resize()
let parts = []
const lit = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }),
  flat = new T.MeshBasicMaterial({ vertexColors: true })
function add(geo, color, x = 0, y = 0, z = 0, rz = 0, ry = 0) {
  if (geo.index) geo = geo.toNonIndexed()
  geo.rotateZ(rz)
  geo.rotateY(ry)
  geo.translate(x, y, z)
  let a = new Float32Array(geo.attributes.position.count * 3),
    c = new T.Color(color)
  for (let i = 0; i < a.length; i += 3) c.toArray(a, i)
  geo.setAttribute('color', new T.BufferAttribute(a, 3))
  geo.deleteAttribute('uv')
  parts.push(geo)
}
function box(c, x, y, z, w, h, d, a, b) {
  add(new T.BoxGeometry(w, h, d), c, x, y, z, a, b)
}
function bake(mat = flat) {
  let m = new T.Mesh(mergeGeometries(parts), mat)
  parts = []
  return m
}
function shell(rows, c) {
  let p = []
  function ring([z, w, b, t]) {
    return [
      [-w * 0.87, b],
      [-w, b + 0.07],
      [-w, t - 0.07],
      [-w * 0.81, t],
      [w * 0.81, t],
      [w, t - 0.07],
      [w, b + 0.07],
      [w * 0.87, b],
    ].map(([x, y]) => [x, y, z])
  }
  let last
  for (let row of rows) {
    let next = ring(row)
    if (last)
      for (let i = 0; i < 8; i++) {
        let j = (i + 1) % 8
        p.push(
          ...last[i],
          ...next[j],
          ...last[j],
          ...last[i],
          ...next[i],
          ...next[j],
        )
      }
    else
      for (let i = 1; i < 7; i++) p.push(...next[0], ...next[i], ...next[i + 1])
    last = next
  }
  for (let i = 1; i < 7; i++) p.push(...last[0], ...last[i + 1], ...last[i])
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  geo.computeVertexNormals()
  add(geo, c)
}
const dark = 0x101023
function car(color, hero = false) {
  let group = new T.Group()
  shell(
    [
      [-2.36, 0.85, 0.21, 0.65],
      [-1.65, 0.97, 0.16, 0.84],
      [-0.55, 0.93, 0.16, 0.88],
      [0.7, 0.94, 0.16, 0.91],
      [1.53, 1, 0.16, 0.98],
      [2.19, 0.97, 0.19, 0.96],
      [2.36, 0.9, 0.24, 0.85],
    ],
    color,
  )
  shell(
    [
      [-1.18, 0.83, 0.79, 0.88],
      [-0.36, 0.71, 0.84, 1.33],
      [0.38, 0.715, 0.85, 1.365],
      [0.79, 0.75, 0.86, 1.29],
      [1.68, 0.85, 0.89, 0.99],
    ],
    0x211e39,
  )
  box(dark, 0, 1.35, 0.1, 1.22, 0.035, 0.88)
  for (let s of [-1, 1]) {
    box(color, s * 0.824, 1.14, 1.14, 0.1, 0.09, 1.05)
    parts
      .at(-1)
      .translate(-s * 0.824, -1.14, -1.14)
      .rotateX(0.34)
      .translate(s * 0.79, 1.14, 1.14)
    box(dark, s * 1.01, 1, -0.66, 0.26, 0.11, 0.22)
    if (!hero)
      for (let z of [-1.52, 1.53]) {
        add(
          new T.CylinderGeometry(0.36, 0.36, 0.29, 24),
          0x0b0913,
          s * 0.883,
          0.36,
          z,
          Math.PI / 2,
        )
        add(
          new T.CylinderGeometry(0.265, 0.265, 0.3, 24),
          0x444452,
          s * 0.885,
          0.36,
          z,
          Math.PI / 2,
        )
      }
    box(dark, s * 0.6, 0.735, 2.33, 0.53, 0.165, 0.095, s * 0.06)
    box(dark, s * 0.79, 0.385, 2.34, 0.145, 0.23, 0.06, -s * 0.22)
  }
  box(dark, 0, 0.23, 2.31, 1.72, 0.22, 0.13)
  box(dark, 0, 0.958, 2.18, 1.77, 0.05, 0.16)
  box(dark, 0, 0.516, 2.37, 0.59, 0.2, 0.035)
  group.add(bake(lit))
  for (let s of [-1, 1]) {
    box(0xff143c, s * 0.612, 0.76, 2.389, 0.49, 0.047, 0.02, s * 0.07)
    box(0xff6159, s * 0.705, 0.701, 2.39, 0.3, 0.028, 0.02, s * 0.07)
    box(0xff143c, s * 0.85, 0.748, 2.39, 0.04, 0.09, 0.02)
    box(0xff1833, s * 0.78, 0.405, 2.38, 0.17, 0.027, 0.02)
    for (let x of [0.46, 0.615]) {
      add(
        new T.CylinderGeometry(0.071, 0.071, 0.18, 16).rotateX(Math.PI / 2),
        0xaaa3ad,
        s * x,
        0.213,
        2.36,
      )
      add(new T.CircleGeometry(0.055, 16), 0x090817, s * x, 0.213, 2.455)
    }
  }
  if (!hero) box(0x120e21, 0, 0.012, 0, 1.94, 0.018, 4.61)
  group.add(bake())
  if (hero) {
    let c = document.createElement('canvas')
    c.width = 1024
    c.height = 370
    let g = c.getContext('2d')
    g.fillStyle = '#f7ecdb'
    g.fillRect(380, 190, 264, 80)
    g.fillStyle = '#101121'
    g.font = 'bold 55px Arial'
    g.textAlign = 'center'
    g.fillText('S7 • M4', 512, 249)
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.moveTo(512, 91)
      g.arc(512, 91, 25, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2)
      g.fillStyle = i % 2 ? '#1280cf' : 'white'
      g.fill()
      g.stroke()
    }
    g.fillStyle = 'white'
    g.font = 'italic bold 30px Arial'
    g.fillText('M4', 795, 129)
    ;['#60cfff', '#4141cd', '#ff2844'].forEach((v, i) => {
      g.fillStyle = v
      g.fillRect(747 + i * 7, 108, 6, 20)
    })
    let map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    let badge = new T.Mesh(
      new T.PlaneGeometry(1.8, 0.65),
      new T.MeshBasicMaterial({ map, transparent: true }),
    )
    badge.position.set(0, 0.595, 2.402)
    group.add(badge)
  }
  scene.add(group)
  return group
}
const player = car(0xffb509, true)
let tiles = []
for (let k = 0; k < 10; k++) {
  box(0x29223f, 0, -0.105, 0, 20, 0.2, 32)
  for (let x of [-6, -2, 2, 6])
    for (let z of [-12, -4, 4, 12]) box(0xe7c9cd, x, 0.004, z, 0.115, 0.01, 3.7)
  for (let s of [-1, 1]) {
    box(0xffd89a, 9.32 * s, 0.005, 0, 0.16, 0.01, 32)
    box(0x251934, 10 * s, 0.42, 0, 0.5, 0.84, 32)
    box(0xff4674, 9.73 * s, 0.65, 0, 0.045, 0.085, 32)
    box(0xfba996, 10 * s, 0.86, 0, 0.51, 0.04, 32)
    for (let i = 0; i < 8; i++)
      box(0x594265, s * 9.72, 0.41, i * 4 - 14, 0.04, 0.8, 0.09)
    for (let i = 0; i < 9; i++) {
      let x = s * (32 + rand() * 65),
        z = rand() * 32 - 16,
        h = 8 + rand() * 48
      box(0x26183f, x, h / 2 - 6, z, 7, h, 7)
      for (let j = 0; j < 22; j++)
        box(
          j % 2 ? 0xe76a9f : 0xffba80,
          x + rand() * 5 - 2.5,
          rand() * (h - 7),
          z + 3.51,
          0.7,
          0.28,
          0.05,
        )
    }
    for (let i = 0; i < 3; i++) {
      let x = s * (13 + rand() * 8),
        z = i * 11 - 12,
        h = 8 + rand() * 10
      add(new T.CylinderGeometry(0.14, 0.33, h, 7), 0x241531, x, h / 2, z)
      for (let n = 0; n < 12; n++) {
        let a = n * 2.4,
          l = 3 + rand() * 3,
          u = Math.sin(a),
          v = Math.cos(a),
          t = rand() * 3
        for (let j = 0; j < 6; j++) {
          let f = (j + 0.5) / 6
          box(
            0x20132f,
            x + u * f * l,
            h + Math.sin(f * 3) * 1.15 - f * t,
            z + v * f * l,
            l / 5,
            0.18,
            0.12 + Math.sin(f * 3) * 0.73,
            Math.atan((3.45 * Math.cos(f * 3) - t) / l),
            a - Math.PI / 2,
          )
        }
      }
    }
    box(0x261733, s * 10.6, 4.5, 0, 0.15, 9, 0.15)
    box(0x261733, s * 9.22, 9.38, 0, 3, 0.16, 0.25, -s * 0.28)
    box(0xffefb6, s * 7.12, 9.72, 0, 1.6, 0.12, 0.34)
  }
  let m = bake()
  scene.add(m)
  tiles.push(m)
}
let road = document.createElement('canvas')
road.width = 512
road.height = 1024
let ctx = road.getContext('2d')
for (let i = 0; i < 65000; i++) {
  ctx.fillStyle = 'rgba(255,189,202,' + rand() * 0.15 + ')'
  ctx.fillRect(rand() * 512, rand() * 1024, rand() * 3, 1)
}
let sheen = ctx.createLinearGradient(0, 0, 512, 0)
;['#ff295950', '#10083600', '#ff894726', '#10083600', '#ff295950'].forEach(
  (c, i) => sheen.addColorStop(i / 4, c),
)
ctx.fillStyle = sheen
ctx.fillRect(0, 0, 512, 1024)
let asphalt = new T.CanvasTexture(road)
asphalt.wrapT = T.RepeatWrapping
asphalt.repeat.y = 10
asphalt.colorSpace = T.SRGBColorSpace
let plane = new T.Mesh(
  new T.PlaneGeometry(19.5, 320),
  new T.MeshBasicMaterial({
    map: asphalt,
    transparent: true,
    depthWrite: false,
  }),
)
plane.rotation.x = -Math.PI / 2
plane.position.set(0, 0, -140)
scene.add(plane)
function halo(color, x, y, z, w, h) {
  let c = document.createElement('canvas')
  c.width = c.height = 128
  let g = c.getContext('2d'),
    r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'white')
  r.addColorStop(0.3, '#ffffff66')
  r.addColorStop(1, '#ffffff00')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  let m = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(c),
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  m.scale.set(w, h, 1)
  m.position.set(x, y, z)
  player.add(m)
  return m
}
let jets = [],
  lights = []
for (let s of [-1, 1]) {
  jets.push(halo(0x56dbff, s * 0.54, 0.22, 2.56, 0.66, 0.59))
  lights.push(halo(0xff1234, s * 0.63, 0.74, 2.45, 0.95, 0.34))
}
let traffic = Array.from({ length: 16 }, (_, i) => ({
  m: car([0xd5d8ee, 0x3171cf, 0xea374a, 0x878392, 0x40286e, 0x1fcbbb][i % 6]),
}))
const fire = new T.Group(),
  flameTime = { value: 0 }
player.add(fire)
const ribbon = new T.PlaneGeometry(1, 1)
  .rotateX(-Math.PI / 2)
  .translate(0, 0, 0.5)
for (const side of [-1, 1]) {
  const pool = new T.Mesh(
    ribbon,
    new T.MeshBasicMaterial({
      map: jets[0].material.map,
      color: 0xff540d,
      transparent: true,
      opacity: 0.63,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  pool.position.set(0.62 * side, 0.025, 1.05)
  pool.scale.set(2.4, 1, 5.9)
  fire.add(pool)
  for (const outer of [0, 1]) {
    const mat = new T.ShaderMaterial({
      uniforms: { t: flameTime, seed: { value: side * 3.2 + outer * 7.4 } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 p;
      void main(){p=vec2(uv.x-.5,1.-uv.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float t,seed;
      void main(){
        float z=p.y,u=z*22.-t*27.+seed;
        float wave=sin(u)+.54*sin(u*2.43+seed)+.24*sin(u*5.7);
        float x=p.x-z*(wave*.036+.042*sin(t*14.+seed));
        float w=(.044+.114*smoothstep(0.,.22,z))*(1.-pow(z,1.55))*(1.+wave*.21);
        float r=abs(x)/max(.003,w);
        float f=1.-smoothstep(.62,1.,z+.12*sin(89.*x+u)+.045*wave);
        vec3 hue=mix(vec3(.02,.32,1.),vec3(1.,.12,.006),smoothstep(.13,.48,z));
        vec3 col=hue*(.36*exp(-r*r*.22)+1.-smoothstep(.45,1.12,r));
        col+=mix(vec3(.6,1.,1.),vec3(1.,.66,.065),smoothstep(.22,.57,z))*(1.-smoothstep(.08,.73,r+z*.38));
        gl_FragColor=vec4(col,f);
      }`,
    })
    let plume = new T.Mesh(ribbon, mat)
    plume.position.set(side * (outer ? 0.615 : 0.46), 0.215, 2.45)
    plume.rotation.y = side * (outer ? 0.134 : -0.012)
    plume.scale.set(1.44, 1, outer ? 3.45 : 2.85)
    fire.add(plume)
  }
}
const embers = new T.BufferGeometry(),
  points = new Float32Array(96 * 6)
embers.setAttribute('position', new T.BufferAttribute(points, 3))
const sparks = new T.LineSegments(
  embers,
  new T.LineBasicMaterial({
    color: 0xffac46,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  }),
)
sparks.frustumCulled = false
fire.add(sparks)
function exhaust(now) {
  fire.visible = mode === 'run' && boost
  for (const m of jets) m.visible = fire.visible
  if (!fire.visible) return
  const t = (flameTime.value = now * 0.001)
  fire.scale.z = 1 + 0.035 * Math.sin(t * 33)
  fire.position.z = 2.45 * (1 - fire.scale.z)
  for (let i = 0; i < 96; i++) {
    let q = (i * 0.618 + t * (1.7 + 0.6 * Math.sin(i * 31))) % 1
    for (let j = 0; j < 2; j++) {
      let a = q + j * 0.038 * (1 - q * q),
        k = i * 6 + j * 3
      points[k] =
        (i % 2 ? 1 : -1) * (0.54 + a * (0.43 + 0.65 * Math.sin(i * 17)))
      points[k + 1] = 0.21 + a * (0.38 + 0.47 * Math.cos(i * 41))
      points[k + 2] = 2.72 + a * (3.1 + 1.6 * Math.sin(i * 11))
    }
  }
  embers.attributes.position.needsUpdate = true
}
let mode = 'intro',
  x = 0,
  v = 0,
  vx = 0,
  d = 0,
  time = 0,
  nitro = 100,
  boost = false,
  hit = 0,
  notice = 0,
  keys = {},
  best = 0,
  muted = false,
  ac,
  osc,
  gain
try {
  best = +localStorage.redlineBest || 0
} catch {}
function format(n) {
  const ms = Math.round(n * 1000)
  return (
    String(Math.floor(ms / 60000)).padStart(2, '0') +
    ':' +
    ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
  )
}
let run,
  trafficSeed,
  accumulated = 0
function trafficRandom() {
  trafficSeed = (trafficSeed * 16807) % 2147483647
  return trafficSeed / 2147483647
}
function setup() {
  run = new Run()
  nextRing = 400
  ringLane = null
  trafficSeed = 981
  accumulated = 0
  garage.reset()
  x = v = vx = d = time = hit = notice = 0
  nitro = 100
  boost = false
  keys = {}
  traffic.forEach((a, i) => {
    a.x = [-4, 4, 0, 8, -8, 4, 0, -4][i % 8]
    a.z = [17, 23, 53, 61, 81, 104, 135, 143][i % 8] + Math.floor(i / 8) * 160
    a.v = 21 + (i % 4) * 2
    a.passed = false
    a.nearest = Infinity
  })
  $('record').textContent = best ? format(best) : '--:--.---'
}
let mobile =
  innerWidth < 700 ||
  matchMedia('(pointer:coarse)').matches ||
  navigator.maxTouchPoints > 0
$('help').textContent = mobile
  ? '5 KM   •   AUTO GAS   •   CLOSE PASSES REFILL NITRO'
  : '5 KM　 /　 A D  STEER　 ·　 S  BRAKE　 ·　 SPACE  NITRO　 ·　 P  PAUSE'
const controls = $('help').textContent
function screen(state) {
  $('raceInfo').hidden = state !== 'run'
  $('summary').hidden = state !== 'done'
  if (state === 'done') {
    const results = [
      ['TOP KM/H', Math.round(run.peak * 3.6)],
      ['RINGS', run.rings + '/12'],
      ['NEAR MISSES', run.passes],
      ['BEST CHAIN', '×' + run.maxCombo],
      ['IMPACTS', run.hits],
    ]
    $('summary').innerHTML = results
      .map(
        ([label, value]) =>
          '<div><small>' + label + '</small>' + value + '</div>',
      )
      .join('')
  }
  if (state === 'run') prev = performance.now()
  $('raceGarage').hidden = state !== 'run'
  $('help').textContent =
    state === 'done'
      ? 'RACE EARNINGS  +' + garage.earned.toLocaleString() + ' CR'
      : controls
  mode = state
  let play = mode === 'run'
  for (let id of ['menu', 'title', 'best']) $(id).hidden = play
  for (let id of ['hud', 'pauseBtn']) $(id).hidden = !play
  $('resetBtn').hidden = mode !== 'pause'
  $('touch').hidden = !play || !mobile
  $('toast').textContent = ''
  $('go').textContent = play
    ? ''
    : mode === 'pause'
      ? 'RESUME　➤'
      : mode === 'done'
        ? 'RACE AGAIN　➤'
        : 'START RACE　➤'
  $('logo').textContent =
    mode === 'pause' ? 'PAUSED' : mode === 'done' ? 'FINISH' : 'REDLINE'
  $('sub').textContent =
    mode === 'pause'
      ? format(time)
      : mode === 'done'
        ? format(time) + (time === best ? ' • BEST' : '')
        : 'SUNSET EXPRESS'
  if (!play) {
    keys = {}
    boost = false
    document
      .querySelectorAll('#touch .on')
      .forEach((b) => b.classList.remove('on'))
    if (gain) gain.gain.value = 0
  }
}
function audio() {
  if (!ac && window.AudioContext) {
    ac = new AudioContext()
    osc = ac.createOscillator()
    gain = ac.createGain()
    gain.gain.value = 0
    osc.type = 'triangle'
    osc.connect(gain).connect(ac.destination)
    osc.start()
  }
  ac?.resume()
}
function start() {
  audio()
  if (mode !== 'pause') setup()
  screen('run')
}
function pause() {
  if (mode === 'run') screen('pause')
  else if (mode === 'pause') start()
}
$('go').onclick = start
$('pauseBtn').onclick = pause
$('resetBtn').onclick = () => {
  setup()
  start()
}
$('audioBtn').onclick = () => {
  audio()
  muted = !muted
  $('waves').setAttribute(
    'd',
    muted ? 'M15 9l6 6m0-6-6 6' : 'M15 8q4 4 0 8M18 5q7 7 0 14',
  )
}
onkeydown = (e) => {
  let k = e.key.toLowerCase()
  if (mode === 'garage') {
    if (k === 'escape') $('back').click()
    return
  }
  if (k === 'enter' && e.target.tagName === 'BUTTON') return
  if ([' ', 'arrowleft', 'arrowright', 'arrowdown', 'enter'].includes(k))
    e.preventDefault()
  if (!e.repeat) {
    if (k === 'p' || k === 'escape') pause()
    else if (mode !== 'run' && (k === 'enter' || k === ' ')) {
      start()
      return
    }
  }
  keys[k] = true
}
onkeyup = (e) => (keys[e.key.toLowerCase()] = false)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'run') pause()
})
onblur = () => {
  if (mode === 'run') pause()
}
for (let b of document.querySelectorAll('[data-key]')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    keys[b.dataset.key] = true
    b.classList.add('on')
  }
  b.onlostpointercapture = () => {
    keys[b.dataset.key] = false
    b.classList.remove('on')
  }
}
function flash(str) {
  notice = 0.85
  $('toast').textContent = str
}
function cue(freq, end, duration, volume) {
  if (!ac || muted) return
  const note = ac.createOscillator(),
    env = ac.createGain(),
    t = ac.currentTime
  note.type = 'triangle'
  note.frequency.value = freq
  note.frequency.exponentialRampToValueAtTime(end, t + duration)
  env.gain.setValueAtTime(volume, t)
  env.gain.exponentialRampToValueAtTime(0.001, t + duration)
  note.connect(env).connect(ac.destination)
  note.start()
  note.stop(t + duration)
}
function step(dt) {
  const oldX = x,
    oldD = d
  let steer =
      Number(!!(keys.d || keys.arrowright)) -
      Number(!!(keys.a || keys.arrowleft)),
    brake = keys.s || keys.arrowdown
  boost = !!(keys[' '] || keys.shift) && nitro > 0 && !brake
  if (boost) nitro = Math.max(0, nitro - dt * [29, 20, 15][tune.Nitro])
  const power = [0, v > 30 ? 5 : 0, v < 30 ? 7 : 2.5][tune.Engine]
  v = Math.max(
    0,
    v +
      dt *
        (brake
          ? -33
          : boost
            ? 24 + power + 6 * (tune.Nitro === 2)
            : v > tune.top - 19 - (tune.Nitro === 2 ? 5 : 0)
              ? -12
              : 13 + power - v * 0.16),
  )
  v = Math.min(v, tune.top)
  vx +=
    (steer * Math.min(12, v * 0.56) - vx) *
    Math.min(1, dt * ([10, 14, 8][tune.Stance] + (tune.Aero && v > 35 ? 3 : 0)))
  x = T.MathUtils.clamp(x + vx * dt, -8.65, 8.65)
  if (Math.abs(x) >= 8.65)
    v = Math.max(0, v - dt * (tune.Stance === 2 ? 6 : 17))
  let marker = Math.floor(d / 250)
  time += dt
  d += v * dt
  run.sample(oldD, d, oldX, x, time, dt, v)
  if (Math.floor(oldD / 1000) !== Math.floor(d / 1000) && d < 5000) {
    cue(440, 880, 0.32, 0.1)
    flash(Math.floor(d / 1000) + ' KM  /  ' + format(time))
  }
  if (Math.floor(d / 250) > marker) garage.pay(150)
  notice -= dt
  hit -= dt
  if (notice <= 0) $('toast').textContent = ''
  for (let l of lights) l.material.opacity = brake ? 1 : 0.46
  run.drafting = false
  for (let a of traffic) {
    a.z += (a.v - v) * dt
    let gap = Math.abs(a.x - x)
    if (Math.abs(a.z) < 4.48) a.nearest = Math.min(a.nearest, gap)
    if (
      a.z > 6 &&
      a.z < 32 &&
      gap < 1.45 &&
      v > 26 &&
      !boost &&
      !brake &&
      hit <= 0
    )
      run.drafting = true
    if (Math.abs(a.z) < 4.48 && gap < 1.92 && hit <= 0) {
      v *= 0.5
      hit = 1.65
      boost = false
      run.impact()
      cue(125, 28, 0.34, 0.21)
      flash('IMPACT')
      for (const other of traffic)
        if (Math.abs(other.z) < 6) other.passed = true
    }
    if (!a.passed && a.z < -4.5) {
      a.passed = true
      if (a.nearest < 2.98 && a.nearest >= 1.92 && hit <= 0) {
        const prize = run.pass()
        garage.pay(prize)
        nitro = Math.min(100, nitro + (tune.Nitro ? 35 : 28))
        cue(340 + run.combo * 80, 900 + run.combo * 100, 0.23, 0.08)
        flash('CLOSE PASS  +' + prize + ' CR')
      }
    }
    if (a.z < -18 || a.z > 440) {
      a.z = 220 + trafficRandom() * 65
      a.x = Math.floor(trafficRandom() * 5) * 4 - 8
      while (
        traffic.some((b) => b !== a && b.x === a.x && Math.abs(b.z - a.z) < 24)
      )
        a.z += 25
      a.v = 20 + trafficRandom() * 11
      a.passed = false
      a.nearest = Infinity
    }
  }
  ringStep()
  if (run.drafting) {
    nitro = Math.min(100, nitro + dt * 22)
    v = Math.min(tune.top, v + dt * 4)
  }
  for (let a of traffic)
    for (let b of traffic)
      if (a.x === b.x && b.z > a.z && b.z - a.z < 12) a.v = Math.min(a.v, b.v)
  if (d >= 5000) {
    time = run.finish()
    cue(523, 1568, 0.65, 0.13)
    garage.pay(2000)
    if (!best || time < best) {
      best = time
      try {
        localStorage.redlineBest = time
      } catch {}
    }
    $('record').textContent = format(best)
    screen('done')
  }
}
for (let s of [-1, 1]) box(0x161128, s * 9.6, 4, 0, 0.38, 8, 0.45)
for (let i = 0; i < 40; i++)
  for (let j = 0; j < 3; j++)
    box(
      (i + j) % 2 ? 0xfff9ec : 0x151323,
      (i - 19.5) * 0.49,
      7 + j * 0.49,
      0,
      0.49,
      0.49,
      0.35,
    )
box(0xeaff50, 0, 6.65, 0, 19.6, 0.12, 0.4)
box(0xffffff, 0, 0.022, 0, 19, 0.02, 0.55)
const finish = bake()
scene.add(finish)
import { garageUI } from './garage.js'
const body = player.children[0],
  paintAttr = body.geometry.attributes.color,
  paintIndices = []
for (let i = 0; i < paintAttr.count; i++)
  if (paintAttr.getX(i) === 1) paintIndices.push(i)
for (let s of [-1, 1]) {
  box(0x101222, s * 0.195, 0.428, -2.37, 0.36, 0.46, 0.035)
  for (let j = 0; j < 6; j++)
    box(0x434254, s * (0.05 + 0.055 * j), 0.428, -2.391, 0.016, 0.41, 0.02)
  box(0x161727, s * 0.61, 0.54, -2.368, 0.407, 0.155, 0.035)
  box(0xccffff, s * 0.61, 0.55, -2.39, 0.343, 0.04, 0.02, s * 0.1)
  box(0x11101e, s * 0.945, 0.21, 0, 0.07, 0.1, 2.44)
  box(0x12101e, s * 0.732, 1.11, 0.05, 0.051, 0.44, 0.105)
}
player.add(bake())
for (let s of [-1, 1]) box(dark, 0.62 * s, 1.1, 1.97, 0.05, 0.36, 0.18)
box(dark, 0, 1.3, 1.98, 2.08, 0.065, 0.35)
for (let s of [-1, 1]) box(dark, s * 1.03, 1.3, 1.98, 0.045, 0.21, 0.42)
const wing = bake(lit)
player.add(wing)
for (let s of [-1, 1])
  for (let z of [-1.52, 1.53]) {
    add(
      new T.CylinderGeometry(0.36, 0.36, 0.3, 32),
      0x0b0913,
      s * 0.883,
      0.36,
      z,
      Math.PI / 2,
    )
    add(
      new T.CylinderGeometry(0.274, 0.274, 0.31, 32),
      0x262237,
      s * 0.885,
      0.36,
      z,
      Math.PI / 2,
    )
    for (let j = 0; j < 6; j++)
      add(
        new T.BoxGeometry(0.025, 0.52, 0.035).rotateX((j * Math.PI) / 6),
        0xa9a8c3,
        s * 1.045,
        0.36,
        z,
      )
    add(
      new T.CylinderGeometry(0.073, 0.073, 0.05, 16),
      0x161225,
      s * 1.05,
      0.36,
      z,
      Math.PI / 2,
    )
  }
box(0x100e1c, 0, 0.012, 0, 1.95, 0.018, 4.61)
const wheels = bake(lit)
player.add(wheels)
const studio = new T.Scene(),
  lens = new T.PerspectiveCamera(36, 1, 0.1, 100)
studio.background = new T.Color(0x19142c)
studio.fog = new T.Fog(0x251d40, 9, 22)
studio.add(sun.clone(), new T.HemisphereLight(0xfffaff, 0xaba8ed, 2.25))
const keyLight = new T.DirectionalLight(0xfff0df, 1.8)
keyLight.position.set(3, 6, 5)
studio.add(keyLight)
box(0x27243e, 0, -0.16, 0, 40, 0.2, 40)
add(new T.CylinderGeometry(3.65, 3.75, 0.1, 96), 0x494762, 0, -0.052, 0)
for (let j = 0; j < 48; j++) {
  let a = (j * Math.PI) / 24
  box(
    j % 6 === 0 ? 0xdfff39 : 0x8a80ae,
    3.43 * Math.sin(a),
    0.001,
    3.43 * Math.cos(a),
    0.045,
    0.005,
    j % 6 === 0 ? 0.29 : 0.11,
    0,
    a,
  )
}
for (let j = -12; j <= 12; j++) {
  box(0x312944, j * 1.24, 4, -6, 0.98, 9, 0.4)
  box(j % 3 ? 0x5e4d89 : 0xd6cdff, j * 1.24, 3, -5.77, 0.06, 6, 0.08)
}
box(0xb687ff, 0, 0.32, -5.68, 32, 0.055, 0.1)
studio.add(bake())
for (let r of [3.02, 3.61]) {
  let ring = new T.Mesh(
    new T.RingGeometry(r, r + 0.025, 128),
    new T.MeshBasicMaterial({ color: 0xc6f8ff }),
  )
  ring.rotation.x = -Math.PI / 2
  studio.add(ring)
}
let tune,
  angle = -0.81,
  drag = null,
  returnMode,
  showTime = 0
const garage = garageUI($, (build) => {
  tune = build
  wing.visible = !!build.Aero
  for (let m of player.children)
    m.position.y =
      (m.userData.base ??= m.position.y) + (m === wheels ? 0 : build.height)
  let color = new T.Color(build.paint)
  for (let i of paintIndices) paintAttr.setXYZ(i, color.r, color.g, color.b)
  paintAttr.needsUpdate = true
})
$('raceGarage').onclick = () => {
  if (mode === 'run') {
    pause()
    $('shop').click()
  }
}
$('shop').onclick = () => {
  $('summary').hidden = true
  returnMode = mode
  mode = 'garage'
  studio.add(player)
  for (let el of ['menu', 'title', 'best']) $(el).hidden = true
  document.querySelector('nav').hidden = true
  $('garage').hidden = false
  player.position.set(0, 0, 0)
  player.visible = true
  player.rotation.set(0, angle, 0)
  exhaust(0)
  garage.open()
  showTime = performance.now()
}
$('back').onclick = () => {
  garage.close()
  scene.add(player)
  drag = null
  $('garage').hidden = true
  document.querySelector('nav').hidden = false
  screen(returnMode)
}
renderer.domElement.onpointerdown = (e) => {
  if (mode === 'garage') {
    drag = e.clientX
    renderer.domElement.setPointerCapture(e.pointerId)
  }
}
renderer.domElement.onpointermove = (e) => {
  if (drag !== null) {
    angle += (e.clientX - drag) * 0.012
    drag = e.clientX
    showTime = performance.now() + 3500
  }
}
renderer.domElement.onlostpointercapture = () => (drag = null)
function showroom(now, dt) {
  let w = innerWidth,
    h = innerHeight,
    tall = w <= 700 && h >= w
  if (drag === null && now > showTime) angle -= dt * 0.19
  player.rotation.y = angle
  let offset = tall ? 0 : Math.min(0.4 * w, 430) / 2 + 0.03 * w
  lens.setViewOffset(w, h, -offset, tall ? h * 0.243 : 0, w, h)
  let range = Math.max(6.8, (9.8 * h) / (w - 2 * offset), tall ? 12 : 0)
  studio.fog.near = range + 3
  studio.fog.far = range + 16
  lens.position.set(0, 0.68 + range * 0.253, range)
  lens.lookAt(0, 0.68, 0)
  renderer.render(studio, lens)
}

// Keep one pooled section of each structure in front of the camera.
function structure(type) {
  for (let i = 0; i < 4; i++) {
    let z = 12 - i * 8
    const cyan = type === 1 ? 0x5cfaff : 0xff4390
    for (let s of [-1, 1]) {
      box(0x18162f, 10.24 * s, 4, z, 0.52, 8, 8)
      box(0x32264a, s * 9.88, 4, z, 0.24, 8, 0.55)
      box(cyan, s * 9.73, 4, z, 0.08, 7, 0.19)
      box(cyan, s * 9.93, 2, z, 0.07, 0.07, 8)
      box(0x9f6cfa, s * 7.7, 7.62, z, 3, 0.08, 0.24)
      box(0xffefe2, s * 3, 7.85, z, 0.14, 0.06, 5)
    }
    box(0x1a1739, 0, 8, z, 21, 0.22, 8)
    box(0x452859, 0, 7.72, z, 20, 0.12, 0.32)
  }
  return bake()
}
const tunnels = [structure(1), structure(2)]
for (let s of [-1, 1]) {
  box(0x482347, s * 10.5, 14, 0, 1.2, 28, 2)
  box(0xffac73, s * 9.84, 14, 0, 0.14, 28, 1.45)
  for (let sign of [-1, 1])
    for (let i = 1; i <= 7; i++) {
      let rise = 10 + i * 2,
        length = i * 6
      add(
        new T.BoxGeometry(0.1, Math.hypot(rise, length), 0.1).rotateX(
          -sign * Math.atan2(length, rise),
        ),
        0xffdaa0,
        s * 10.35,
        1 + rise / 2,
        (sign * length) / 2,
      )
    }
}
box(0x46213c, 0, 24, 0, 22, 1.5, 2)
const tower = bake()
const structures = tiles.map(() => {
  const pieces = [...tunnels, tower].map((m) => m.clone())
  scene.add(...pieces)
  return pieces
})
function routeTile(m, i) {
  const station = Math.floor((d + 47) / 32)
  const n = station - ((station - i + 300) % 10)
  const at = n * 32
  m.position.z = d - at
  const type =
    at >= 1024 && at < 1824
      ? 0
      : at >= 3040 && at < 3808
        ? 1
        : at >= 2048 && at < 3000 && n % 3 === 0
          ? 2
          : -1
  structures[i].forEach((part, j) => {
    part.visible = j === type
    part.position.z = m.position.z
  })
}
const gates = []
for (let k = 1; k <= 4; k++) {
  const gate = new T.Group(),
    panel = document.createElement('canvas')
  panel.width = 1024
  panel.height = 128
  const g = panel.getContext('2d')
  g.fillStyle = '#16112e'
  g.fillRect(0, 0, 1024, 128)
  g.fillStyle = '#ddff45'
  g.fillRect(0, 118, 1024, 10)
  g.font = 'italic 900 60px Arial'
  g.textAlign = 'center'
  g.fillText(k + ' KM    /    ' + sectors[k].toUpperCase(), 512, 83)
  const map = new T.CanvasTexture(panel)
  map.colorSpace = T.SRGBColorSpace
  const board = new T.Mesh(
    new T.PlaneGeometry(19.6, 2.45),
    new T.MeshBasicMaterial({ map }),
  )
  board.position.y = 6.55
  for (let s of [-1, 1]) box(0x211735, s * 9.85, 3.85, 0, 0.25, 7.7, 0.32)
  gate.add(board, bake())
  scene.add(gate)
  gates.push(gate)
}
const ghost = car(0x68ecff)
const ghostMat = new T.MeshBasicMaterial({
  color: 0x55eaff,
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
})
ghost.children.forEach((m) => (m.material = ghostMat))
// Put the next boost ring in a lane with a clear predicted arrival window.
const pickup = new T.Group()
const rim = new T.Mesh(
  new T.TorusGeometry(1.16, 0.065, 8, 40),
  new T.MeshBasicMaterial({ color: 0x46faff }),
)
const boltPath = new T.Shape()
boltPath.moveTo(0.32, 0.74)
for (const [px, py] of [
  [-0.45, -0.05],
  [-0.06, -0.05],
  [-0.26, -0.74],
  [0.46, 0.12],
  [0.08, 0.12],
])
  boltPath.lineTo(px, py)
boltPath.closePath()
const bolt = new T.Mesh(
  new T.ShapeGeometry(boltPath),
  new T.MeshBasicMaterial({ color: 0xedffff, side: T.DoubleSide }),
)
pickup.add(rim, bolt)
scene.add(pickup)
let nextRing, ringLane
function ringStep() {
  if (nextRing - d < 145 && ringLane === null) {
    const eta = (nextRing - d) / Math.max(40, v)
    const lanes = [-8, -4, 0, 4, 8].filter((lane) =>
      traffic.every(
        (a) => a.x !== lane || Math.abs(a.z + a.v * eta - (nextRing - d)) > 14,
      ),
    )
    if (lanes.length)
      ringLane = lanes[((nextRing / 400) * 7 + 1) % lanes.length]
  }
  if (nextRing > d) return
  if (
    ringLane !== null &&
    ringClear() &&
    Math.abs(x - ringLane) < 1.38 &&
    hit <= 0
  ) {
    nitro = Math.min(100, nitro + 45)
    run.rings++
    garage.pay(125)
    cue(640, 1440, 0.32, 0.12)
    flash('NITRO RING  +125 CR')
  }
  ringLane = null
  nextRing += 400
}
function ringClear() {
  return traffic.every(
    (a) => a.x !== ringLane || Math.abs(a.z - (nextRing - d)) > 4,
  )
}
function ringView() {
  pickup.visible = mode === 'run' && ringLane !== null && ringClear()
  if (pickup.visible) {
    pickup.position.set(ringLane, 1.26, d - nextRing)
    bolt.rotation.y = 0.52 * Math.sin(time * 5)
    rim.scale.setScalar(1 + 0.04 * Math.sin(time * 8))
  }
}

function raceView() {
  ringView()
  let active = mode === 'run'
  const replay = active && run.replay(time)
  ghost.visible =
    !!replay && replay.distance > d + 2 && replay.distance < d + 155
  if (ghost.visible) {
    ghost.position.set(replay.x, 0, d - replay.distance)
    ghostMat.opacity = Math.min(0.28, (replay.distance - d - 2) / 24)
  }
  gates.forEach((gate, i) => (gate.position.z = d - 1000 * (i + 1)))
  $('shade').className = active
    ? hit > 1.3
      ? 'impact'
      : boost
        ? 'boosting'
        : ''
    : ''
  if (!active) return
  if (gain && mode === 'run') {
    gain.gain.setTargetAtTime(muted ? 0 : 0.055, ac.currentTime, 0.04)
    osc.frequency.setTargetAtTime(
      46 + v * 1.2 + (v % 16) * 4,
      ac.currentTime,
      0.05,
    )
  }
  const s = Math.min(4, Math.floor(d / 1000))
  $('sector').textContent = '0' + (s + 1) + ' / ' + sectors[s]
  $('progress').style.width = d / 50 + '%'
  let diff = run.delta(d, time)
  if (diff !== null && Math.abs(diff) < 0.005) diff = 0
  $('delta').textContent =
    diff === null
      ? ''
      : (diff > 0 ? '+' : '') + diff.toFixed(2) + ' S  /  GHOST'
  $('delta').style.color = diff > 0 ? '#ffac99' : '#73faff'
  $('draft').textContent = run.drafting ? 'SLIPSTREAM  + NITRO' : ''
  $('combo').hidden = !run.combo
  $('mult').textContent = '×' + run.combo + ' CLOSE PASS'
  $('chain').style.transform = 'scaleX(' + run.comboLeft / 5 + ')'
  $('speed').textContent = Math.round(v * 3.6)
  $('distance').textContent = (d / 1000).toFixed(2) + ' / 5 KM'
  $('clock').textContent = format(time)
  $('fuel').style.width = nitro + '%'
}

setup()
let prev = performance.now(),
  pull = 0
function frame(now) {
  let dt = Math.max(0, (now - prev) / 1000)
  prev = now
  if (dt > 1 && mode === 'run') pause()
  const frameDt = Math.min(dt, 0.1)
  if (mode === 'garage') {
    showroom(now, dt)
    requestAnimationFrame(frame)
    return
  }
  if (mode === 'run') {
    accumulated += dt
    while (accumulated >= 1 / 120 && mode === 'run') {
      step(1 / 120)
      accumulated -= 1 / 120
    }
  }
  tiles.forEach(routeTile)
  raceView()
  finish.position.z = d - 5000
  asphalt.offset.y = -d / 32
  for (let a of traffic) {
    a.m.position.set(a.x, 0, -a.z)
    a.m.visible = a.z < 220 && a.z > -6
  }
  player.position.x = x
  player.rotation.y = -vx * 0.012
  player.rotation.z = -vx * 0.004
  player.visible = mode !== 'run' || hit <= 0 || Math.floor(hit * 12) % 3 !== 1
  exhaust(now)
  pull += ((boost ? 1 : 0) - pull) * (1 - Math.exp(-7 * frameDt))
  let intro = mode === 'intro',
    portrait = cam.aspect < 1,
    shake = mode === 'run' ? Math.max(0, hit - 1.25) : 0
  cam.position.set(
    x * 0.93 + (intro ? -0.95 : 0) + shake * (rand() - 0.5),
    intro ? 1.94 : 2.95,
    (portrait ? 7.45 : 7.35) + (intro ? 0 : 2.45) + pull,
  )
  cam.rotation.set(intro ? -0.052 : -0.105, intro ? -0.126 : 0, -vx * 0.002)
  renderer.render(scene, cam)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
