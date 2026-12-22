import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { EffectComposer, RenderPass, EffectPass, BloomEffect } from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { light } from './light.js'
import { haze } from './fog.js'
import { Film } from './film.js'
import { world } from './world.js'
import { place, yaw, pitch, half } from './course.js'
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
const [{ follow, dome }, land, hero] = await Promise.all([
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

const car = { z: +(q.get('z') || 430), d: +(q.get('d') || 5.4), v: 0, steer: 0, lean: 0, spin: 0 }
window.redline = { car, scene, renderer }
const held = new Set()
let mode = 'drive',
  orbit = { a: 0.55, b: 0.13, r: 6.2 },
  drag = null
function seat() {
  rig.position.fromArray(place(car.d, car.z))
  rig.rotation.set(pitch(car.z), yaw(car.z) - car.steer * 0.045, 0)
  hero.body.rotation.z = car.lean
  rig.updateMatrixWorld(true)
  for (const w of hero.wheels) {
    w.spin.rotation.x = -w.side * car.spin
    if (w.front) w.mount.rotation.y = (w.side < 0 ? Math.PI : 0) - car.steer * 0.16
  }
  follow(rig.position)
}
const wide = () => (innerWidth < innerHeight ? 1.45 : 1),
  eye = new T.Vector3(),
  aim = new T.Vector3()
let lag = 0
function look(dt) {
  if (mode === 'look') {
    const r = orbit.r * wide()
    eye.set(
      Math.sin(orbit.a) * Math.cos(orbit.b) * r,
      0.62 + Math.sin(orbit.b) * r,
      Math.cos(orbit.a) * Math.cos(orbit.b) * r,
    )
    aim.set(0, 0.62, 0)
    camera.fov = 36
  } else {
    lag += (car.steer - lag) * (1 - Math.exp(-3 * dt))
    const fast = Math.min(1, car.v / 70)
    eye.set(-lag * 0.45, 1.72 - fast * 0.12, 5.7 + fast * 0.55 + (wide() - 1) * 5)
    aim.set(lag * 0.5, 0.98, -6)
    camera.fov = 46 + fast * 13
  }
  camera.position.copy(rig.localToWorld(eye))
  camera.lookAt(rig.localToWorld(aim))
  camera.updateProjectionMatrix()
}
const key = (e, on) => {
  const k = {
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
    ArrowUp: 'gas',
    KeyW: 'gas',
    ArrowDown: 'brake',
    KeyS: 'brake',
    Space: 'brake',
  }[e.code]
  if (!k) return
  e.preventDefault()
  on ? held.add(k) : held.delete(k)
}
addEventListener('keydown', (e) => key(e, true))
addEventListener('keyup', (e) => key(e, false))
addEventListener('blur', () => held.clear())
$('view').addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY }
  $('view').setPointerCapture(e.pointerId)
  if (mode === 'drive') held.add(e.clientX < innerWidth / 2 ? 'left' : 'right')
})
$('view').addEventListener('pointermove', (e) => {
  if (!drag || mode !== 'look') return
  orbit.a -= (e.clientX - drag.x) * 0.006
  orbit.b = T.MathUtils.clamp(orbit.b + (e.clientY - drag.y) * 0.004, -0.02, 1.2)
  drag = { x: e.clientX, y: e.clientY }
})
const release = () => {
  drag = null
  held.delete('left')
  held.delete('right')
}
$('view').addEventListener('pointerup', release)
$('view').addEventListener('pointercancel', release)
addEventListener('wheel', (e) => (orbit.r = T.MathUtils.clamp(orbit.r * (1 + e.deltaY * 0.001), 3.4, 14)), {
  passive: true,
})
function choose(m) {
  mode = m
  release()
  for (const b of document.querySelectorAll('[data-mode]'))
    b.setAttribute('aria-pressed', b.dataset.mode === m)
}
for (const b of document.querySelectorAll('[data-mode]')) b.onclick = () => choose(b.dataset.mode)
for (const b of document.querySelectorAll('[data-paint]'))
  b.onclick = () => {
    const p = cars.paints[b.dataset.paint]
    hero.paint?.color.set(p.color)
    if (hero.paint) hero.paint.userData.flake.value = p.flake
    for (const o of document.querySelectorAll('[data-paint]')) o.setAttribute('aria-pressed', o === b)
  }

function drive(dt) {
  const auto = mode === 'drive' && !held.has('brake'),
    goal = held.has('brake') ? 0 : held.has('gas') ? 74 : auto ? 42 : 0
  const force = held.has('brake') ? 13 : goal > car.v ? 7.5 * (1 - car.v / 95) : 4
  car.v += T.MathUtils.clamp(goal - car.v, -force * dt, force * dt)
  const want = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
  car.steer += (want - car.steer) * (1 - Math.exp(-4.5 * dt))
  car.d = T.MathUtils.clamp(car.d + car.steer * Math.min(car.v, 34) * 0.17 * dt, -half + 1.2, half - 0.7)
  car.lean += (car.steer * 0.022 * Math.min(1, car.v / 25) - car.lean) * (1 - Math.exp(-5 * dt))
  car.z -= car.v * dt
  car.spin += (car.v * dt) / 0.352
}
seat()
land.update(car.z)
if (still) {
  const views = {
    rear: [[-3.1, 1.25, 6.4], [0, 0.62, 0], 34],
    front: [[3.5, 1, -5.6], [0, 0.6, 0], 34],
    side: [[7.4, 0.95, 0], [0, 0.62, 0], 34],
    close: [[2.3, 0.75, 3.4], [0.5, 0.55, 1.2], 34],
    wheel: [[2.6, 0.5, -1.2], [0.8, 0.4, -1.45], 26],
    nose: [[1.6, 0.8, -4.3], [0, 0.55, -1.9], 34],
    wide: [[-7, 2.6, 13], [1, 1.2, -6], 46],
  }
  const v = views[q.get('view')]
  if (v) {
    camera.position.copy(rig.localToWorld(eye.set(...v[0])))
    camera.lookAt(rig.localToWorld(aim.set(...v[1])))
    camera.fov = v[2]
    camera.updateProjectionMatrix()
  } else look(1)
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
    count = 0,
    shown = -1
  await renderer.compileAsync(scene, camera)
  composer.render()
  shine.now(rig.position)
  $('wait').hidden = true
  renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000,
      dt = Math.min(raw, 0.05)
    last = now
    drive(dt)
    seat()
    land.update(car.z, dt)
    look(dt)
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
    const mph = Math.round(car.v * 2.237)
    if (mph !== shown) $('speed').textContent = shown = mph
  })
}
