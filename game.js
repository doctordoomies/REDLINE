import { Rewards, contracts } from './rewards.js?v=12'
import { cr } from './economy.js?v=11'
import { createWorkshop } from './workshop.js?v=11'
import { powertrain } from './sound.js'
import { makeCoupe } from './coupe.js?v=13'
import {
  loadAsphalt,
  roadWorld,
  curveMaterial,
  tunnelLevel,
} from './highway.js?v=11'
import { makeSky } from './sky.js?v=15'
import { Quality } from './quality.js?v=15'
import { readParts } from './models.js?v=8'
import { makeFleet } from './traffic.js?v=8'
import { hourAt, skyLight, clockText, peakBonus } from './cycle.js'
import {
  chassis,
  drive,
  chunkIndex,
  setGrid,
  trafficStep,
  horizon,
} from './drive.js?v=12'
import { Run, sectors } from './race.js?v=12'
import { slingshot, slingStep, minCharge, surgeTime } from './slingshot.js?v=12'
import * as T from './three.js'
import { mergeGeometries } from './utils.js'
async function loadModel(name, up) {
  const response = await fetch(new URL(name, import.meta.url))
  if (!response.ok) throw new Error('Could not load ' + name)
  return readParts(await response.arrayBuffer(), up)
}
const [part, trafficPart, rimPart, asphalt, workshopPart] = await Promise.all([
  loadModel('./redline.glb', 'Z'),
  loadModel('./traffic.glb', 'Y'),
  loadModel('./rims.glb', 'Z'),
  loadAsphalt(),
  loadModel('./workshop.glb', 'Z'),
])
const $ = (id) => document.getElementById(id),
  scene = new T.Scene(),
  cam = new T.PerspectiveCamera(59, 1, 0.08, 420),
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
$('sky').after(renderer.domElement)
scene.fog = new T.FogExp2(0xff926f, 0.008)
const ambient = new T.HemisphereLight(0xffeeee, 0xc790eb, 1.8)
scene.add(ambient)
const sky = makeSky($('sky'))
const sun = new T.DirectionalLight(0xffdbb0, 2.1)
sun.position.set(5, 8, -4)
scene.add(sun)
// Keep the original skyline layout independent of the road texture generator.
let seed = 1679043122
function rand() {
  return (seed = (seed * 16807) % 2147483647) / 2147483647
}
const minimalMotion = matchMedia('(prefers-reduced-motion: reduce)')
const quality = new Quality()
let idleRendered = false
// The sky is a second full-screen canvas, so it follows the same scale.
function setPixels() {
  renderer.setPixelRatio(quality.ratio(devicePixelRatio))
  sky.resize(innerWidth, innerHeight, quality.scale)
}
function resize() {
  idleRendered = false
  let w = innerWidth,
    h = innerHeight
  cam.aspect = w / h
  cam.fov = w < h ? 72 : 59
  cam.updateProjectionMatrix()
  renderer.setSize(w, h)
  setPixels()
}
onresize = resize
resize()
let parts = []
const flat = new T.MeshBasicMaterial({ vertexColors: true })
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
const coupe = makeCoupe(part, rimPart),
  player = coupe.car
scene.add(player)
let dynamics = chassis()
const idle = chassis()
const world = roadWorld(scene, { add, bake, box, random: rand, asphalt }),
  tiles = world.pieces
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
  coupe.body.add(m)
  return m
}
let jets = [],
  lights = []
for (let s of [-1, 1]) {
  jets.push(halo(0x56dbff, s * 0.54, 0.22, 2.56, 0.66, 0.59))
  lights.push(halo(0xff1234, s * 0.65, 0.824, 2.45, 1.16, 0.4))
}
const fleet = makeFleet(trafficPart, scene.fog)
const traffic = fleet.traffic
for (const a of traffic) scene.add(a.m)
// A single instanced decal pass grounds nearby traffic and reflects its
// taillights in the asphalt without sixteen dynamic lights or shadow maps.
const contact = new T.InstancedMesh(
  new T.PlaneGeometry(3.75, 8.5).rotateX(-Math.PI / 2).translate(0, 0.019, 1.1),
  new T.ShaderMaterial({
    uniforms: { night: { value: 0 } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec2 p;
      varying float brake,fade,turn;
      void main(){
        p=position.xz;
        brake=instanceColor.r;
        turn=instanceColor.g-instanceColor.b;
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        fade=1.-smoothstep(45.,95.,-view.z);
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader: `
      varying vec2 p;
      varying float brake,fade,turn;
      uniform float night;
      void main(){
        float shade=(1.-smoothstep(.83,1.65,abs(p.x)))*(1.-smoothstep(1.98,3.07,abs(p.y)));
        vec2 delta=vec2((abs(p.x)-.65)*2.62,(p.y-2.8)*.72);
        float blink=max(0.,turn*sign(p.x));
        float glow=exp(-dot(delta,delta))*min(.88,.14+.32*night+.39*brake+.26*blink);
        vec3 tint=mix(vec3(.85,.006,.022),vec3(1.,.44,.008),blink);
        gl_FragColor=vec4(mix(vec3(.003,.002,.011),tint,glow),fade*max(shade*.86,glow));
        #include <colorspace_fragment>
      }`,
  }),
  traffic.length,
)
contact.frustumCulled = false
contact.instanceMatrix.setUsage(T.DynamicDrawUsage)
const stopTint = new T.Color()
scene.add(contact)
const fire = new T.Group(),
  flameTime = { value: 0 }
coupe.body.add(fire)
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
  const second = dynamics.stage === 2
  fire.scale.z = (second ? 1.32 : 1) + 0.035 * Math.sin(t * 33)
  sparks.material.color.setHex(second ? 0x70eaff : 0xffac46)
  for (const m of jets) m.scale.setScalar(second ? 0.95 : 0.66)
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
  sound,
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
  sling = slingshot(),
  rewards,
  trafficSeed,
  accumulated = 0
function trafficRandom() {
  trafficSeed = (trafficSeed * 16807) % 2147483647
  return trafficSeed / 2147483647
}
function setup() {
  run = new Run()
  sling = slingshot()
  rewards = new Rewards()
  $('goalsHud').textContent = 'GOALS   0 / ' + contracts.length
  nextRing = 400
  ringLane = null
  trafficSeed = 981
  accumulated = 0
  garage.reset()
  x = v = vx = d = time = hit = notice = 0
  nitro = 100
  boost = false
  keys = {}
  setGrid(traffic)
  dynamics = chassis()
  pull = 0
  $('record').textContent = best ? format(best) : '--:--.---'
}
function touchLayout() {
  return (
    innerWidth < 700 ||
    matchMedia('(pointer:coarse)').matches ||
    navigator.maxTouchPoints > 0
  )
}
let mobile = touchLayout()
addEventListener('resize', () => {
  mobile = touchLayout()
  if (mode !== 'done') $('help').textContent = controls()
  $('touch').hidden = mode !== 'run' || !mobile
})
const controls = () =>
  mobile
    ? '5 KM   •   AUTO GAS   •   CLOSE PASSES REFILL NITRO'
    : '5 KM　 /　 A D  STEER　 ·　 S  BRAKE　 ·　 SPACE  NITRO　 ·　 P  PAUSE'
$('help').textContent = controls()
function showGoals() {
  if (mode === 'run' || mode === 'garage') return
  const r = rewards
  $('payoutTitle').textContent = mode === 'done' ? 'RACE PAYOUT' : 'RACE GOALS'
  $('challenges').innerHTML = contracts
    .map(({ label, description, bonus, target, unit }, i) => {
      const n = Math.min(target, r.progress[i])
      const paid = n === target
      return (
        '<div class="challenge' +
        (paid ? ' paid' : '') +
        '"><div><strong>' +
        label +
        '</strong><b>' +
        (paid ? 'PAID  ' : '+') +
        cr(bonus) +
        '</b></div><div><span>' +
        description +
        '</span><em>' +
        n +
        ' / ' +
        target +
        unit +
        '</em></div><i style="--pct:' +
        (n / target) * 100 +
        '%"></i></div>'
      )
    })
    .join('')
  $('payoutDetail').innerHTML = [
    ['Distance', '150 every 250 m', r.distance],
    ['Close passes', '100–500 per pass', r.passes],
    ['Nitro rings', '125 each', r.rings],
    ['Slingshots', '100–200 each', r.slings],
    ['Finish', '2,000 at 5 km', r.finish],
    ['Goals', 'Once per race', r.bonus],
  ]
    .map(
      ([label, rate, value]) =>
        '<div><span>' +
        label +
        '</span><small>' +
        rate +
        '</small><b>' +
        cr(value) +
        '</b></div>',
    )
    .join('')
  $('payoutTotal').innerHTML =
    '<span>RACE EARNINGS</span><b>+' + cr(r.total) + '</b>'
  $('payouts').showModal()
  $('payouts').scrollTop = 0
}
$('goalsBtn').onclick = showGoals
$('dismissGoals').onclick = () => $('payouts').close()
$('payouts').onclick = (e) => {
  if (e.target !== $('payouts')) return
  const rect = $('payouts').getBoundingClientRect()
  if (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  )
    $('payouts').close()
}
function screen(state) {
  idleRendered = false
  document.body.dataset.state = state
  $('raceInfo').hidden = state !== 'run'
  $('leftAlert').hidden = $('rightAlert').hidden = true
  $('summary').hidden = state !== 'done'
  if (state === 'done') {
    const results = [
      ['TOP KM/H', Math.round(run.peak * 3.6)],
      ['RINGS', run.rings + '/12'],
      ['NEAR MISSES', run.passes],
      ['SLINGSHOTS', run.slings],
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
  if (state === 'run') {
    prev = performance.now()
    quality.restart()
  }
  $('raceGarage').hidden = state !== 'run'
  $('goalsBtn').hidden = state === 'run'
  $('goalsBtn').querySelector('span').textContent =
    state === 'done' ? 'PAYOUT' : 'GOALS'
  $('help').textContent =
    state === 'done' ? 'RACE EARNINGS  +' + cr(garage.earned) : controls()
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
    held.clear()
    boost = false
    dynamics.boostTime = dynamics.stage = 0
    document
      .querySelectorAll('#touch .on')
      .forEach((b) => b.classList.remove('on'))
    if (gain) {
      gain.gain.cancelScheduledValues(ac.currentTime)
      gain.gain.setTargetAtTime(0, ac.currentTime, 0.018)
    }
  }
}
function audio() {
  if (!ac && window.AudioContext) {
    ac = new AudioContext()

    gain = ac.createGain()
    gain.gain.value = 0
    gain.connect(ac.destination)
    sound = powertrain(ac, gain)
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
  if ($('payouts').open) return
  if (mode === 'garage') {
    if (k === 'escape') $('back').click()
    return
  }
  if (
    (k === 'enter' || k === ' ') &&
    mode !== 'run' &&
    e.target.tagName === 'BUTTON'
  )
    return
  if ([' ', 'arrowleft', 'arrowright', 'arrowdown', 'enter'].includes(k))
    e.preventDefault()
  if (e.repeat) return
  if (k === 'p' || k === 'escape') return pause()
  if (mode !== 'run' && (k === 'enter' || k === ' ')) return start()
  if (mode === 'run') keys[k] = true
}
onkeyup = (e) => (keys[e.key.toLowerCase()] = false)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'run') pause()
})
onblur = () => {
  if (mode === 'run') pause()
}
// Keep touch sources independent so losing a pointer cannot release a
// second finger or a keyboard key that is still down.
const held = new Map()
const down = (k) => !!keys[k] || !!held.get(k)?.size
for (let b of document.querySelectorAll('[data-key]')) {
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    const k = b.dataset.key
    if (!held.has(k)) held.set(k, new Set())
    held.get(k).add(e.pointerId)
    b.classList.add('on')
  }
  b.onlostpointercapture =
    b.onpointercancel =
    b.onpointerup =
      (e) => {
        const active = held.get(b.dataset.key)
        active?.delete(e.pointerId)
        if (!active?.size) b.classList.remove('on')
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
      Number(!!(down('d') || keys.arrowright)) -
      Number(!!(down('a') || keys.arrowleft)),
    brake = down('s') || keys.arrowdown
  run.blocked = traffic.some(
    (a) => a.z >= 3.5 && a.z < 5.6 && Math.abs(x - a.x) < 1.92 && a.passed,
  )
  boost =
    !!(down(' ') || keys.shift) &&
    nitro > 0 &&
    !brake &&
    !run.blocked &&
    hit < 1.3
  if (boost) nitro = Math.max(0, nitro - dt * tune.burn)
  const oldStage = dynamics.stage
  ;({ x, v, vx } = drive(
    dynamics,
    tune,
    v,
    vx,
    x,
    d,
    steer,
    brake,
    boost,
    run.drafting,
    dt,
  ))
  trafficStep(traffic, dt, v, x, trafficRandom)
  if (dynamics.stage === 2 && oldStage !== 2) cue(245, 980, 0.24, 0.11)
  time += dt
  d += v * dt
  run.sample(oldD, d, oldX, x, time, dt, v)
  if (Math.floor(oldD / 1000) !== Math.floor(d / 1000) && d < 5000) {
    cue(440, 880, 0.32, 0.1)
    if (d < 3000 && d >= 2000) {
      flash('SUNSET  /  UP TO +' + peakBonus * 100 + '% SPEED')
      notice = 1.7
    } else flash(Math.floor(d / 1000) + ' KM  /  ' + format(time))
  }
  notice -= dt
  hit -= dt
  if (notice <= 0 && $('toast').textContent) $('toast').textContent = ''
  for (let l of lights) l.material.opacity = brake ? 1 : 0.46
  run.drafting = false
  let leader = null
  for (let a of traffic) {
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
    ) {
      run.drafting = true
      if (!leader || a.z < leader.z) leader = a
    }
    if (gap < 1.92 && a.z >= 3.5 && a.z < 4.48 && (hit > 0 || a.passed)) {
      v = Math.min(v, a.v)
      a.z = 4.5
    }
    if (a.z < 0 && a.passed && gap < 1.92 && a.z > -4.6) {
      a.z = -4.6
      a.v = Math.min(a.v, v)
    }
    if (Math.abs(a.z) < 4.48 && gap < 1.92 && hit <= 0) {
      const glance = Math.abs(a.z) < 4.12
      const away = Math.sign(x - a.x) || -Math.sign(vx) || 1
      v = glance ? v * 0.81 : Math.min(v * 0.65, a.v * 0.97)
      vx = away * (glance ? 6.4 : 3.3)
      dynamics.pitch = -0.058
      dynamics.roll = -0.06 * away
      if (!glance && a.z > 0) a.z = Math.max(a.z, 4.56)
      hit = 1.65
      boost = false
      dynamics.boostTime = dynamics.stage = dynamics.sling = 0
      run.impact()
      cue(125, 28, 0.34, 0.21)
      flash(glance ? 'SIDESWIPE' : 'IMPACT')
      for (const other of traffic)
        if (Math.abs(other.z) < 6) other.passed = true
    }
    if (!a.passed && a.z < -4.5) {
      a.passed = true
      if (a.nearest < 2.98 && a.nearest >= 1.92 && hit <= 0) {
        const prize = run.pass()
        nitro = Math.min(100, nitro + tune.refill)
        cue(340 + run.combo * 80, 900 + run.combo * 100, 0.23, 0.08)
        flash('CLOSE PASS  +' + prize + ' CR')
      }
    }
  }
  const power = slingStep(sling, dt, {
    leader,
    x,
    speed: v,
    brake,
    boost,
    hit,
    surging: dynamics.sling > 0,
  })
  if (power) {
    dynamics.sling = surgeTime
    dynamics.slingPower = power
    const prize = run.slingshot(power)
    cue(190, 1250, 0.42, 0.13)
    flash((power >= 1 ? 'FULL SLINGSHOT' : 'SLINGSHOT') + '  +' + prize + ' CR')
  }
  ringStep()
  const amount = rewards.advance(d, run)
  if (amount) {
    const saving = !$('savings').hidden && $('savings').className !== 'ready'
    garage.pay(amount)
    if (saving && $('savings').className === 'ready') {
      cue(500, 1500, 0.4, 0.13)
      if (!rewards.unlocked) {
        flash('PINNED UPGRADE READY')
        notice = 1.6
      }
    }
  }
  if (rewards.unlocked) {
    let bonus = 0,
      count = 0,
      title = ''
    contracts.forEach(({ label, bonus: prize }, i) => {
      if (rewards.complete & (1 << i)) count++
      if (rewards.unlocked & (1 << i)) {
        title = bonus ? 'GOALS COMPLETE' : label.toUpperCase()
        bonus += prize
      }
    })
    $('goalsHud').textContent = 'GOALS   ' + count + ' / ' + contracts.length
    flash(title + '  +' + cr(bonus))
    notice = 1.8
    cue(660, 1320, 0.38, 0.14)
  }
  if (run.drafting) nitro = Math.min(100, nitro + dt * 22)
  if (d >= 5000) {
    time = run.finish()
    cue(523, 1568, 0.65, 0.13)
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
import { garageUI } from './garage.js?v=11'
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
// Capture once, before the player enters. The workshop is static and the
// projection in the paint shader handles camera motion without six extra
// scene renders per frame. Rebuild only when the WebGL context is restored.
let workshopProbe
function captureWorkshop() {
  if (workshopProbe) return
  workshopProbe = new T.WebGLCubeRenderTarget(256, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const camera = new T.CubeCamera(0.05, 40, workshopProbe)
  camera.position.y = 1
  const visible = player.visible
  player.visible = false
  try {
    camera.update(renderer, studio)
    coupe.setWorkshopMap(workshopProbe.texture)
  } finally {
    player.visible = visible
  }
}
renderer.domElement.addEventListener('webglcontextrestored', () => {
  workshopProbe?.dispose()
  workshopProbe = null
  coupe.setWorkshopMap(null)
})
let tune, returnMode
const workshop = createWorkshop(
  coupe,
  workshopPart,
  lens,
  $,
  minimalMotion,
  cue,
)
const garage = garageUI(
  $,
  (build, tab) => {
    if (tab) workshop.select(build, tab)
    else {
      tune = build
      coupe.apply(build)
    }
  },
  (event, finish) => {
    audio()
    workshop.install(event, finish)
  },
)
$('raceGarage').onclick = $('shop').onclick = () => openShop(false)
$('savings').onclick = $('payoutTarget').onclick = () => openShop(true)
function openShop(jump) {
  if ($('payouts').open) $('payouts').close()
  if (mode === 'run') pause()
  if (mode === 'garage') return
  $('summary').hidden = true
  returnMode = mode
  idleRendered = false
  mode = 'garage'
  document.body.dataset.state = 'garage'
  coupe.pose(idle, 0, 0, 0, true)
  $('shade').className = ''
  studio.add(player)
  for (let el of ['menu', 'title', 'best']) $(el).hidden = true
  document.querySelector('nav').hidden = true
  $('garage').hidden = false
  player.position.set(0, 0, 0)
  for (const light of lights) light.material.opacity = 0.46
  player.visible = true
  player.rotation.set(0, 0, 0)
  exhaust(0)
  workshop.open()
  garage.open(jump)
}
$('back').onclick = () => {
  workshop.close()
  garage.close()
  scene.add(player)
  $('garage').hidden = true
  document.querySelector('nav').hidden = false
  screen(returnMode)
}
renderer.domElement.onpointerdown = (e) => {
  if (mode === 'garage') workshop.grab(e)
}
renderer.domElement.onpointermove = workshop.move
renderer.domElement.onlostpointercapture = workshop.release
function showroom(dt) {
  const range = workshop.update(dt, innerWidth, innerHeight)
  studio.fog.near = range + 3
  studio.fog.far = range + 16
  captureWorkshop()
  renderer.render(studio, lens)
}

// Keep one pooled section of each structure in front of the camera.
function structure(type) {
  for (let i = 0; i < 4; i++) {
    let z = 12 - i * 8
    const cyan = type === 1 ? 0x5cfaff : 0xff4390
    for (let s of [-1, 1]) {
      box(0x18162f, 10.24 * s, 4, z, 0.52, 8, 8.02)
      box(0x30244a, 9.91 * s, 1.31, z, 0.17, 0.63, 8.01)
      box(0x282344, 9.91 * s, 5.93, z, 0.14, 1.5, 8.01)
      box(0x44305a, 9.76 * s, 6.64, z, 0.09, 0.08, 8.01)
      box(0x27203b, 8.97 * s, 7.08, z, 0.24, 2.65, 8.01, -s * 0.82)
      box(cyan, 8.77 * s, 6.99, z, 0.06, 0.094, 8.01)
      for (const sign of [-1, 1]) {
        add(
          new T.BoxGeometry(0.05, 0.97, 0.22).rotateX(sign * 0.76),
          cyan,
          s * 9.79,
          3.64 + sign * 0.335,
          z + 3,
        )
        add(
          new T.BoxGeometry(0.05, 0.97, 0.22).rotateX(sign * 0.76),
          cyan,
          s * 9.79,
          3.64 + sign * 0.335,
          z + 2,
        )
      }
      box(0x32264a, s * 9.88, 4, z, 0.24, 8, 0.55)
      box(cyan, s * 9.73, 4, z, 0.08, 7, 0.19)
      box(cyan, s * 9.93, 2, z, 0.07, 0.07, 8)
      box(0x9f6cfa, s * 7.7, 7.62, z, 3, 0.08, 0.24)
      box(0xffefe2, s * 3, 7.85, z, 0.14, 0.06, 5)
    }
    box(0x1a1739, 0, 8, z, 21, 0.22, 8.02)
    box(0x452859, 0, 7.72, z, 20, 0.12, 0.32)
  }
  return bake(curveMaterial(flat.clone()))
}
const tunnels = [structure(1), structure(2)]
for (let s of [-1, 1]) {
  // One reflected pair of cast spires with a luminous perimeter. Rotate
  // the left side around Y to retain correct front-face winding.
  const angle = s === 1 ? 0 : Math.PI
  add(part('spire'), 0x442047, 0, 0, 0, 0, angle)
  add(part('blade'), 0xffad67, 0, 0, 0, 0, angle)
  box(0xff344e, s * 9.7, 32.29, 0, 0.65, 0.23, 1.26)
  for (let sign of [-1, 1]) {
    for (let i = 1; i <= 8; i++) {
      const y = 11 + i * 1.54,
        z = i * 5.48,
        x = 10.86 - i * 0.18
      const dir = new T.Vector3(x * s - 11.4 * s, y, -sign * z)
      const cable = new T.BoxGeometry(0.095, dir.length(), 0.095)
      cable.applyQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          dir.normalize(),
        ),
      )
      add(
        cable,
        i % 2 ? 0xffac72 : 0xffdbb1,
        (s * (11.4 + x)) / 2,
        1 + y / 2,
        (sign * z) / 2,
      )
      // The socket surrounds the endpoint of the cable. Its base extends
      // down through the outer bridge rail so there is no skyline gap.
      box(0x914162, s * 11.4, 0.49, sign * z, 0.74, 1.54, 0.81)
      box(0xff7b4f, s * 11.4, 1.245, sign * z, 0.78, 0.123, 0.84)
      box(0xffc658, s * 11.4, 1.08, sign * z, 0.755, 0.092, 0.77)
    }
  }
}
add(part('arch'), 0x68234e)
const tower = bake(curveMaterial(flat.clone()))
const structures = tiles.map(() => {
  const pieces = [...tunnels, tower].map((m) => m.clone())
  scene.add(...pieces)
  return pieces
})
function routeTile(m, i) {
  const n = chunkIndex(d, i)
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
  m.visible = at + 16 >= d - 10
  world.groves[i].visible = at < 1024 || (at >= 1824 && at < 1952) || at >= 3808
  structures[i].forEach((part, j) => {
    part.visible = j === type && (j === 2 ? m.position.z < 55 : m.visible)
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
const ghostMat = new T.MeshBasicMaterial({
  color: 0x55eaff,
  transparent: true,
  opacity: 0.24,
  depthWrite: false,
})
const ghost = new T.Mesh(fleet.ghostGeometry, ghostMat)
scene.add(ghost)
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
        (a) =>
          (a.lane !== lane && a.target !== lane) ||
          Math.abs(a.z + a.v * eta - (nextRing - d)) > 14,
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
    cue(640, 1440, 0.32, 0.12)
    flash('NITRO RING  +125 CR')
  }
  ringLane = null
  nextRing += 400
}
function ringClear() {
  return traffic.every(
    (a) => Math.abs(a.x - ringLane) > 2 || Math.abs(a.z - (nextRing - d)) > 4,
  )
}
function ringView() {
  pickup.visible = mode === 'run' && ringLane !== null && ringClear()
  if (pickup.visible) {
    pickup.position.set(ringLane + horizon(d, nextRing - d), 1.26, d - nextRing)
    bolt.rotation.y = 0.52 * Math.sin(time * 5)
    rim.scale.setScalar(1 + 0.04 * Math.sin(time * 8))
  }
}

function raceView(light) {
  ringView()
  let active = mode === 'run'
  const replay = active && run.replay(time)
  ghost.visible =
    !!replay && replay.distance > d + 2 && replay.distance < d + 155
  if (ghost.visible) {
    ghost.position.set(
      replay.x + horizon(d, replay.distance - d),
      0,
      d - replay.distance,
    )
    ghostMat.opacity = Math.min(0.28, (replay.distance - d - 2) / 24)
  }
  gates.forEach((gate, i) => {
    gate.position.z = d - 1000 * (i + 1)
    gate.visible = gate.position.z < 10 && gate.position.z > -310
    if (gate.visible) gate.position.x = horizon(d, -gate.position.z)
  })
  $('shade').className = active
    ? hit > 1.3
      ? 'impact'
      : boost
        ? 'boosting'
        : dynamics.sling > 0
          ? 'sling'
          : ''
    : ''
  if (!active) return
  if (gain && mode === 'run') {
    gain.gain.setTargetAtTime(muted ? 0 : 0.135, ac.currentTime, 0.04)
    sound(dynamics, boost, tune.induction)
  }
  const s = Math.min(4, Math.floor(d / 1000))
  $('sector').textContent = '0' + (s + 1) + ' / ' + sectors[s]
  $('progress').style.width = d / 50 + '%'
  const { hour, power } = light
  const bonus = Math.round(power * peakBonus * 100)
  const phase = bonus
    ? 'SUNSET  +' + bonus + '%'
    : hour < 4.5 || hour >= 20
      ? 'NIGHT'
      : hour < 7
        ? 'DAWN'
        : hour < 17
          ? 'DAY'
          : 'DUSK'
  $('solar').textContent = clockText(hour) + '  /  ' + phase
  $('solar').classList.toggle('active', bonus > 0)
  let diff = run.delta(d, time)
  if (diff !== null && Math.abs(diff) < 0.005) diff = 0
  $('delta').textContent =
    diff === null
      ? ''
      : (diff > 0 ? '+' : '') + diff.toFixed(2) + ' S  /  GHOST'
  $('delta').style.color = diff > 0 ? '#ffac99' : '#73faff'
  const ready = sling.charge >= minCharge
  $('draft').textContent = run.blocked
    ? 'STEER TO PASS'
    : dynamics.sling > 0
      ? 'SLINGSHOT'
      : run.drafting
        ? ready
          ? 'SLIPSTREAM  /  PULL OUT TO SLINGSHOT'
          : 'SLIPSTREAM  + NITRO'
        : sling.leader && ready
          ? 'PULL OUT TO SLINGSHOT'
          : ''
  $('draft').classList.toggle('charging', !!sling.leader && !run.blocked)
  $('draft').classList.toggle('ready', ready)
  $('draft').style.setProperty('--charge', sling.charge)
  for (const side of [-1, 1]) {
    const adjacent = traffic.some(
      (a) =>
        a.z > -5 &&
        a.z < 4.5 &&
        (a.x - x) * side > 0 &&
        (a.x - x) * side < 4.95,
    )
    $(side < 0 ? 'leftAlert' : 'rightAlert').hidden = !adjacent
  }
  $('combo').hidden = !run.combo
  $('mult').textContent = '×' + run.combo + ' CLOSE PASS'
  $('chain').style.transform = 'scaleX(' + run.comboLeft / 5 + ')'
  $('gear').textContent = dynamics.gear
  $('rev').style.width = Math.min(100, dynamics.rpm / 76) + '%'
  $('speed').textContent = Math.round(v * 3.6)
  $('distance').textContent = (d / 1000).toFixed(2) + ' / 5 KM'
  $('clock').textContent = format(time)
  $('fuel').style.width = nitro + '%'
  $('fuel').classList.toggle('second', dynamics.stage === 2)
  $('nitroLabel').textContent =
    tune.Nitro === 3
      ? dynamics.stage === 2
        ? 'NITRO  /  II'
        : boost
          ? 'NITRO  /  I'
          : 'TWIN-STAGE'
      : 'NITRO'
}

const sunset = new T.Color(0xff9370),
  midday = new T.Color(0x9ecaf2),
  midnight = new T.Color(0x36376b),
  tunnelFog = new T.Color(0x322353),
  warmSun = new T.Color(0xffcf99),
  coolSun = new T.Color(0xf6fdff),
  moonlight = new T.Color(0x9bbaff)
let pull = 0
setup()
let prev = performance.now()
function frame(now) {
  let dt = Math.max(0, (now - prev) / 1000)
  prev = now
  if (dt > 3 && mode === 'run') pause()
  const frameDt = Math.min(dt, 0.1)
  if (mode === 'run' && quality.sample(dt, devicePixelRatio)) setPixels()
  if (
    (mode === 'intro' || mode === 'pause' || mode === 'done') &&
    idleRendered
  ) {
    requestAnimationFrame(frame)
    return
  }
  idleRendered = mode === 'intro' || mode === 'pause' || mode === 'done'

  if (mode === 'garage') {
    showroom(Math.min(dt, 0.22))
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
  const intro = mode === 'intro'
  const light = skyLight(intro ? 18.25 : hourAt(d))
  if (intro) light.power = 0
  const tunnel = tunnelLevel(d)
  const night = 1 - (1 - light.night) * (1 - tunnel)
  const day = light.day * (1 - tunnel)
  sky.update(light, d, intro)
  raceView(light)
  finish.position.z = d - 5000
  scene.fog.color
    .copy(sunset)
    .lerp(midday, light.day)
    .lerp(midnight, light.night)
    .lerp(tunnelFog, tunnel)
  scene.fog.density = 0.0076 + night * 0.0017 + tunnel * 0.0023
  sun.color.copy(warmSun).lerp(coolSun, day).lerp(moonlight, night)
  sun.position.set(
    5 * Math.sin(((light.hour - 12) * Math.PI) / 12),
    6 + day * 6,
    -4,
  )
  sun.intensity = 2.1 + day * 0.35 - night * 1.48
  ambient.intensity = 1.8 + 0.21 * day - 0.66 * night
  ambient.color.copy(coolSun).lerp(moonlight, night * 0.68)
  finish.position.x = horizon(d, 5000 - d)
  world.update(d, x, down('s') || keys.arrowdown, boost, light)
  contact.count = 0
  contact.material.uniforms.night.value = night
  for (const a of traffic) {
    fleet.update(a, d, day, night, time)
    if (!a.m.visible) continue
    a.m.position.set(a.x + horizon(d, a.z), 0, -a.z)
    a.m.rotation.y =
      -Math.atan2(a.dx, a.v) - Math.atan(horizon(d, a.z + 1) - horizon(d, a.z))
    if (a.z < 95) {
      a.m.updateMatrix()
      contact.setMatrixAt(contact.count, a.m.matrix)
      const turn = a.m.material.uniforms.turn.value
      contact.setColorAt(
        contact.count,
        stopTint.setRGB(
          Number(a.braking),
          Math.max(0, turn),
          Math.max(0, -turn),
        ),
      )
      contact.count++
    }
  }
  if (contact.count) {
    contact.instanceMatrix.needsUpdate = true
    contact.instanceColor.needsUpdate = true
  }
  const portrait = cam.aspect < 1,
    shake =
      mode === 'run' && !minimalMotion.matches ? Math.max(0, hit - 1.31) : 0
  player.position.x = x
  player.rotation.y = intro ? (portrait ? 0.29 : 0.36) : dynamics.yaw
  coupe.pose(dynamics, d, night, day)
  exhaust(now)
  pull +=
    ((minimalMotion.matches
      ? 0
      : (boost ? 1 : dynamics.sling > 0 ? 0.6 : 0) +
        light.power * 0.55 * Math.min(v / 70, 1)) -
      pull) *
    (1 - Math.exp(-7 * frameDt))
  const lensFov = intro
    ? portrait
      ? 64
      : 50
    : (portrait ? 65 : 51) + Math.min(1, v / 75) * 8 + pull * 5
  if (Math.abs(cam.fov - lensFov) > 0.01) {
    cam.fov = lensFov
    cam.updateProjectionMatrix()
  }
  const sway = dynamics.road * 99
  if (intro) {
    cam.position.set(
      -0.46,
      portrait ? 1.59 : 1.42,
      portrait ? Math.max(7.66, 3.37 / cam.aspect) : 6.8,
    )
    cam.rotation.set(-0.048, portrait ? -0.127 : -0.107, 0)
  } else {
    cam.position.set(
      x * 0.947 - dynamics.yaw * -1.12 + shake * (rand() - 0.5),
      2.58 + v * 0.006 + shake * (rand() - 0.5) * 0.5,
      (portrait ? 8.58 : 8.82) + pull * 0.73,
    )
    cam.rotation.set(
      -0.105 - dynamics.pitch * 0.25,
      -0.2 * sway + dynamics.yaw * 0.12,
      minimalMotion.matches ? 0 : dynamics.roll * 0.32 - sway * 0.036,
    )
  }
  renderer.render(scene, cam)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
