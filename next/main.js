import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { EffectComposer, RenderPass, EffectPass, BloomEffect } from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { light } from './light.js'
import { haze } from './fog.js'
import { Film } from './film.js'
import { world } from './world.js'
import { loop, slope, surface } from './course.js'
import { put, step, vehicle } from './physics.js'
import { chase, views } from './chase.js'
import { marks, smoke } from './effects.js'
import { sound } from './sound.js'
import { mirror } from './mirror.js'
import * as cars from './cars.js'

const q = new URLSearchParams(location.search)
const $ = (id) => document.getElementById(id)
const still = q.has('shot')
// Phones and tablets get the light version; ?high and ?low override it.
const fine = q.has('high') || (!q.has('low') && !matchMedia('(pointer: coarse)').matches)
document.body.classList.toggle('still', still)

const renderer = new T.WebGLRenderer({
  canvas: $('view'),
  antialias: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: still,
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.toneMapping = T.NoToneMapping
renderer.info.autoReset = false
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(50, 1, 0.1, 7000)
haze(scene, 0.00042)
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
// Plain images also load on pages whose security rules forbid fetching blobs.
loader.register((parser) => {
  parser.textureLoader = new T.TextureLoader()
  return { name: 'plain-images' }
})
const load = (u) => loader.loadAsync(u)
const [{ follow, dome, sun }, land, hero] = await Promise.all([
  light(scene, renderer, fine ? 4096 : 2048),
  world(scene, load, fine),
  cars.m4(load, cars.paints[q.get('paint')] ? q.get('paint') : 'red'),
])
const rig = new T.Group()
rig.rotation.order = 'YXZ'
rig.add(hero.car)
scene.add(rig)

const shine = mirror(renderer, scene, dome, hero, fine ? 256 : 128)
const composer = new EffectComposer(renderer, {
  frameBufferType: T.HalfFloatType,
  multisampling: fine ? 4 : 2,
})
composer.addPass(new RenderPass(scene, camera))
if (fine) {
  const ao = new N8AOPostPass(scene, camera)
  Object.assign(ao.configuration, {
    aoRadius: 1.1,
    distanceFalloff: 0.6,
    intensity: 2,
    gammaCorrection: false,
    halfRes: true,
  })
  composer.addPass(ao)
}
const film = new Film()
film.uniforms.get('gain').value = +(q.get('ex') || 1.12)
composer.addPass(
  new EffectPass(
    camera,
    new BloomEffect({
      mipmapBlur: true,
      intensity: 0.4,
      luminanceThreshold: 1.7,
      luminanceSmoothing: 0.6,
      radius: 0.72,
    }),
    film,
  ),
)

// Sharpness adapts to the machine: it falls while frames are late.
let sharp = Math.min(devicePixelRatio, fine ? 1.5 : 1.25)
function size() {
  renderer.setPixelRatio(sharp)
  composer.setSize(innerWidth, innerHeight)
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', size)
size()

const car = put(vehicle(0, 0), +(q.get('z') || 430), +(q.get('d') || 5.4))
const cam = chase(camera),
  tyre = marks(scene),
  puff = smoke(scene, sun, fine ? 150 : 70)
let mode = 'drive',
  audio = null
const tall = () => innerWidth < innerHeight
const mixed = (a, b, t) => a + (b - a) * t

// Input: keys, thumb steering with pedals, or a gamepad.
const held = new Set(),
  thumb = { id: null, x: 0, steer: 0 }
const keys = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'gas',
  KeyW: 'gas',
  ArrowDown: 'brake',
  KeyS: 'brake',
  Space: 'hand',
}
function wake() {
  if (!audio) audio = sound()
  if (audio.ac.state === 'suspended') audio.ac.resume()
}
function reset() {
  put(car, car.z, 5.4)
  Object.assign(was, car)
  seat(1)
  cam.snap(rig.position, rig.rotation.y)
}
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (e.code === 'KeyC' && !e.repeat) nextView()
  if (e.code === 'KeyR' && !e.repeat) reset()
  if (e.code === 'KeyT' && !e.repeat) $('aids').click()
  if (!keys[e.code] || (e.code === 'Space' && e.target.closest?.('button'))) return
  e.preventDefault()
  wake()
  if (mode === 'look') choose('drive')
  held.add(keys[e.code])
})
addEventListener('keyup', (e) => held.delete(keys[e.code]))
addEventListener('blur', () => held.clear())
// A clicked button would keep the keyboard, and Space would press it again instead
// of pulling the handbrake.
addEventListener('click', (e) => e.detail && document.activeElement?.blur())
for (const b of document.querySelectorAll('[data-pedal]')) {
  const k = b.dataset.pedal
  b.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    b.setPointerCapture(e.pointerId)
    wake()
    if (mode === 'look') choose('drive')
    held.add(k)
  })
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'])
    b.addEventListener(n, () => held.delete(k))
  b.addEventListener('contextmenu', (e) => e.preventDefault())
}
const view = $('view'),
  knob = $('knob')
let drag = null
view.addEventListener('pointerdown', (e) => {
  wake()
  view.setPointerCapture(e.pointerId)
  if (mode === 'drive' && e.pointerType === 'touch' && e.clientX < innerWidth * 0.55) {
    Object.assign(thumb, { id: e.pointerId, x: e.clientX, steer: 0 })
    knob.style.cssText = `left:${e.clientX}px;top:${e.clientY}px`
    knob.hidden = false
  } else {
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
    cam.held = true
  }
})
view.addEventListener('pointermove', (e) => {
  if (e.pointerId === thumb.id) {
    const x = T.MathUtils.clamp((e.clientX - thumb.x) / 64, -1, 1)
    thumb.steer = Math.sign(x) * Math.abs(x) ** 1.3
    knob.style.setProperty('--x', `${x * 46}px`)
  } else if (drag?.id === e.pointerId) {
    cam.drag(e.clientX - drag.x, e.clientY - drag.y, mode === 'look')
    drag.x = e.clientX
    drag.y = e.clientY
  }
})
const release = (e) => {
  if (!e || e.pointerId === thumb.id) {
    Object.assign(thumb, { id: null, steer: 0 })
    knob.hidden = true
  }
  if (!e || drag?.id === e.pointerId) {
    drag = null
    cam.held = false
  }
}
view.addEventListener('pointerup', release)
view.addEventListener('pointercancel', release)
addEventListener(
  'wheel',
  (e) => (cam.orbit.r = T.MathUtils.clamp(cam.orbit.r * (1 + e.deltaY * 0.001), 3.4, 14)),
  { passive: true },
)
function choose(m) {
  mode = m
  release()
  $('look').setAttribute('aria-pressed', m === 'look')
}
function nextView() {
  cam.view = views[(views.indexOf(cam.view) + 1) % views.length]
  if (mode === 'look') choose('drive')
}
$('look').onclick = () => choose(mode === 'look' ? 'drive' : 'look')
$('camera').onclick = nextView
$('reset').onclick = reset
// Traction and stability control, on unless the player wants the car to slide freely.
let free = false
$('aids').onclick = (e) => {
  free = !free
  e.currentTarget.setAttribute('aria-pressed', !free)
}
$('sound').onclick = (e) => {
  if (!audio) wake()
  else audio.toggle()
  e.currentTarget.setAttribute('aria-pressed', e.currentTarget.getAttribute('aria-pressed') !== 'true')
}
for (const b of document.querySelectorAll('[data-paint]'))
  b.onclick = () => {
    const p = cars.paints[b.dataset.paint]
    hero.paint.color.set(p.color)
    hero.paint.userData.flake.value = p.flake
    for (const o of document.querySelectorAll('[data-paint]')) o.setAttribute('aria-pressed', o === b)
  }
let padView = false,
  padReset = false
function controls() {
  const o = {
    steer: (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0) || thumb.steer,
    gas: +held.has('gas'),
    brake: +held.has('brake'),
    hand: held.has('hand'),
    free,
  }
  const pad = [...(navigator.getGamepads?.() || [])].find((p) => p?.connected && p.mapping === 'standard')
  if (pad) {
    const x = pad.axes[0],
      b = pad.buttons
    if (Math.abs(x) > 0.1) o.steer = Math.sign(x) * ((Math.abs(x) - 0.1) / 0.9) ** 1.4
    o.gas = Math.max(o.gas, b[7].value)
    o.brake = Math.max(o.brake, b[6].value)
    o.hand ||= b[0].pressed
    if (b[3].pressed && !padView) nextView()
    if (b[1].pressed && !padReset) reset()
    padView = b[3].pressed
    padReset = b[1].pressed
    if (mode === 'look' && (o.gas > 0.1 || Math.abs(x) > 0.3)) choose('drive')
  }
  return mode === 'look' ? { steer: 0, gas: 0, brake: 1, hand: true, free } : o
}

// Physics runs in fixed steps; the picture blends the last two.
const tick = 1 / 240,
  was = { ...car },
  spot = new T.Vector3()
let owed = 0,
  tilt = 0,
  lean = 0
function advance(dt, input) {
  owed += dt
  while (owed >= tick) {
    Object.assign(was, car)
    step(car, input, tick)
    owed -= tick
  }
}
function seat(t, dt = 1) {
  const x = mixed(was.x, car.x, t),
    z = mixed(was.wz, car.wz, t),
    yaw = mixed(was.yaw, car.yaw, t),
    along = mixed(was.z, car.z, t),
    across = mixed(was.d, car.d, t)
  const a = yaw - Math.atan(slope(along)),
    ca = Math.cos(a),
    sa = Math.sin(a)
  // The four tyres stand on the ground; the car sits on the plane between them.
  const h = hero.wheels.map((w) => {
    const ox = w.side * 0.862,
      oz = w.front ? -1.48 : 1.48,
      g = surface(across + ox * ca + oz * sa, along - ox * sa + oz * ca)
    return g.h + g.loose * 0.012 * Math.sin((along + oz) * 5.3 + ox * 4) * Math.min(1, car.speed / 6)
  })
  const sum = (f) => hero.wheels.reduce((n, w, i) => n + h[i] * f(w), 0) / 4
  const mid = sum(() => 1),
    soft = 1 - Math.exp(-22 * dt)
  tilt += (sum((w) => (w.front ? 1 : -1)) / 1.48 - tilt) * soft
  lean += (sum((w) => w.side) / 0.862 - lean) * soft
  rig.position.set(x, mid, z)
  rig.rotation.set(tilt, yaw, lean)
  hero.body.rotation.set(mixed(was.nose, car.nose, t), 0, mixed(was.roll, car.roll, t))
  hero.body.position.y = mixed(was.lift, car.lift, t)
  const steer = mixed(was.steer, car.steer, t)
  hero.wheels.forEach((w, i) => {
    w.spin.rotation.x = -w.side * car.angle[i]
    w.mount.position.y = 0.352 + h[i] - mid - (w.front ? 1.48 : -1.48) * tilt - w.side * 0.862 * lean
    if (w.front) w.mount.rotation.y = (w.side < 0 ? Math.PI : 0) - steer
  })
  rig.updateMatrixWorld(true)
  follow(rig.position)
}
let dusty = 0
function trail(dt) {
  dusty += dt
  const rx = Math.cos(car.yaw),
    rz = -Math.sin(car.yaw),
    due = dusty > (fine ? 0.022 : 0.045)
  hero.wheels.forEach((w, i) => {
    const heat = car.skid[i]
    spot.set(w.side * 0.862, 0.012, w.front ? -1.48 : 1.48)
    rig.localToWorld(spot)
    tyre.lay(i, spot, rx, rz, heat * 0.72 * (1 - car.loose))
    if (!due) return
    if (car.loose > 0.2 && car.speed > 4)
      puff.puff(spot, car.vx, car.vz, 0.17 * Math.min(1, car.speed / 20), 1)
    else if (heat > 0.25) puff.puff(spot, car.vx, car.vz, 0.2 * heat, 0)
  })
  if (due) dusty = 0
}
// After ten laps everything moves back, so distances never grow large.
function rewind() {
  const dz = loop * 10
  if (Math.abs(car.z) < dz) return
  const by = -Math.sign(car.z) * dz
  for (const o of [car, was]) ((o.z += by), (o.wz += by))
  cam.shift(by)
  puff.shift(by)
  tyre.clear()
}
let way = 1
const facing = new T.Vector3()
function scenery(dt) {
  camera.getWorldDirection(facing)
  const s = slope(car.z),
    along = (-facing.x * s - facing.z) / Math.hypot(1, s)
  if (along * way < -0.25) way = -way
  land.update(car.z, dt, way)
}
const revs = $('revs'),
  hint = $('hint')
let shown = '',
  driven = 0
function dash(dt) {
  const mph = Math.round(car.speed * 2.237),
    gear = car.gear < 0 ? 'R' : car.speed < 0.3 && !car.gas ? 'N' : car.gear + 1
  if (`${mph} ${gear}` !== shown) {
    shown = `${mph} ${gear}`
    $('speed').textContent = mph
    $('gear').textContent = gear
  }
  revs.style.transform = `scaleX(${Math.min(1, car.rpm / 7200).toFixed(3)})`
  revs.classList.toggle('hot', car.rpm > 6500)
  if (car.speed > 4) driven += dt
  if (driven > 4) hint.classList.add('gone')
}
seat(1)
cam.snap(rig.position, rig.rotation.y)
// Lets a test drive for a while without drawing every frame.
const redline = (window.redline = {
  car,
  scene,
  renderer,
  cam,
  reset,
  camera,
  // One frame of play without drawing it.
  frame(dt, input) {
    advance(dt, { steer: 0, gas: 0, brake: 0, hand: false, ...input })
    seat(owed / tick, dt)
    trail(dt)
    cam.update(dt, rig, car, false, tall())
    camera.updateMatrixWorld()
    puff.update(dt, camera, renderer.domElement.height)
  },
  play(seconds, input) {
    for (let t = 0; t < seconds; t += 1 / 60) redline.frame(1 / 60, input)
  },
})
land.update(car.z)
if (still) {
  const angles = {
    rear: [[-3.1, 1.25, 6.4], [0, 0.62, 0], 34],
    front: [[3.5, 1, -5.6], [0, 0.6, 0], 34],
    side: [[7.4, 0.95, 0], [0, 0.62, 0], 34],
    close: [[2.3, 0.75, 3.4], [0.5, 0.55, 1.2], 34],
    wheel: [[2.6, 0.5, -1.2], [0.8, 0.4, -1.45], 26],
    nose: [[1.6, 0.8, -4.3], [0, 0.55, -1.9], 34],
    wide: [[-7, 2.6, 13], [1, 1.2, -6], 46],
  }
  const v = angles[q.get('view')],
    eye = new T.Vector3(),
    aim = new T.Vector3()
  if (v) {
    camera.position.copy(rig.localToWorld(eye.set(...v[0])))
    camera.lookAt(rig.localToWorld(aim.set(...v[1])))
    camera.fov = v[2]
    camera.updateProjectionMatrix()
  } else cam.update(1 / 60, rig, car, false, tall())
  await new Promise((r) => {
    T.DefaultLoadingManager.onLoad = r
    T.DefaultLoadingManager.itemStart('all')
    T.DefaultLoadingManager.itemEnd('all')
  })
  composer.render()
  shine.now(rig.position)
  renderer.info.reset()
  composer.render()
  window.done = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }
} else {
  let last = performance.now(),
    late = 0,
    count = 0
  await renderer.compileAsync(scene, camera)
  composer.render()
  shine.now(rig.position)
  $('wait').hidden = true
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000,
      dt = Math.min(raw, 0.05)
    last = now
    advance(dt, controls())
    rewind()
    seat(owed / tick, dt)
    trail(dt)
    cam.update(dt, rig, car, mode === 'look', tall())
    camera.updateMatrixWorld()
    puff.update(dt, camera, renderer.domElement.height)
    scenery(dt)
    audio?.update(car)
    dash(dt)
    shine.step(rig.position)
    renderer.info.reset()
    composer.render()
    if (raw < 0.5) {
      late += raw
      count++
    }
    if (count === 60) {
      const fps = count / late
      if (fps < 42 && sharp > 0.65) {
        sharp = Math.max(0.65, sharp * 0.86)
        size()
      }
      window.stats = { fps, sharp, triangles: renderer.info.render.triangles }
      late = count = 0
    }
  })
}
