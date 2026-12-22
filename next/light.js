import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

// One photographed sunset lights everything: sky, reflections, fill and haze.
// In the photograph the sun stands at this azimuth and elevation.
const photo = { azimuth: 220.25, elevation: 4.61 }
// Where the sun stands in the game, measured clockwise from straight ahead.
export const heading = 62
const deg = Math.PI / 180,
  high = 11

export const sun = new T.Vector3(
  Math.sin(heading * deg) * Math.cos(high * deg),
  Math.sin(high * deg),
  -Math.cos(heading * deg) * Math.cos(high * deg),
).normalize()

// Turn from the photograph's azimuth to the game's.
const turn = (() => {
  const u = photo.azimuth / 360
  // three.js samples equirectangular u = atan2(z, x) / 2pi + 0.5.
  const a = (u - 0.5) * 2 * Math.PI
  const target = Math.atan2(sun.z, sun.x)
  return target - a
})()

export async function light(scene, renderer, detail = 4096) {
  const base = './assets/'
  const [hdr, view] = await Promise.all([
    new HDRLoader().loadAsync(base + 'sky_1k.hdr'),
    new T.TextureLoader().loadAsync(base + 'sky.webp'),
  ])
  hdr.mapping = T.EquirectangularReflectionMapping
  // Ground colour below the horizon, so undersides are not lit by mirror sky.
  const d = hdr.image.data,
    { width: w, height: h } = hdr.image
  const half = hdr.type === T.HalfFloatType
  const enc = (v) => (half ? T.DataUtils.toHalfFloat(v) : v)
  const ground = [0.16, 0.14, 0.125]
  for (let y = 0; y < h; y++) {
    // HDRLoader rows run from the top of the picture down.
    const t = T.MathUtils.smoothstep(y / h, 0.5, 0.53)
    if (t <= 0) continue
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        const i = (y * w + x) * 4 + c
        const v = half ? T.DataUtils.fromHalfFloat(d[i]) : d[i]
        d[i] = enc(v * (1 - t) + ground[c] * t)
      }
  }
  // The photograph's own sun would light shaded sides too; the lamp below owns it.
  const disc = Math.round((photo.azimuth / 360) * w),
    row = Math.round(((90 - photo.elevation) / 180) * h)
  for (let y = row - 26; y < row + 26; y++)
    for (let x = disc - 26; x < disc + 26; x++) {
      const i = (y * w + x) * 4
      for (let c = 0; c < 3; c++) {
        const v = half ? T.DataUtils.fromHalfFloat(d[i + c]) : d[i + c]
        d[i + c] = enc(Math.min(v, 3.4))
      }
    }
  hdr.needsUpdate = true
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromEquirectangular(hdr).texture
  scene.environmentRotation.y = -turn
  scene.environmentIntensity = 0.62

  view.colorSpace = T.NoColorSpace
  view.wrapS = T.RepeatWrapping
  view.minFilter = T.LinearFilter
  view.generateMipmaps = false
  const dome = new T.Mesh(
    new T.SphereGeometry(1, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      depthTest: false,
      uniforms: { map: { value: view }, turn: { value: turn }, sun: { value: sun }, disc: { value: 1 } },
      vertexShader: `varying vec3 D;
        void main(){ D=position;
          gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.)).xyww; }`,
      fragmentShader: `varying vec3 D; uniform sampler2D map; uniform float turn; uniform vec3 sun; uniform float disc;
        void main(){
          vec3 d=normalize(D);
          float a=atan(d.z,d.x)-turn;
          float el=max(asin(d.y),-.02);
          vec2 uv=vec2(a/6.2831853+.5, 1.-(1.5707963-el)/3.14159265*(2048./1088.));
          vec3 c=textureGrad(map,uv,vec2(0.),vec2(0.)).rgb; c=c*c*16.;
          float s=dot(d,sun);
          c+=vec3(1.,.62,.3)*(26.*disc*smoothstep(.99990,.99996,s)+.5*pow(max(s,0.),900.)+.16*pow(max(s,0.),60.));
          gl_FragColor=vec4(c,1.);
        }`,
    }),
  )
  dome.frustumCulled = false
  dome.renderOrder = -10
  scene.add(dome)

  const key = new T.DirectionalLight(new T.Color(1, 0.64, 0.36), 5.2)
  key.position.copy(sun).multiplyScalar(110)
  key.castShadow = true
  key.shadow.mapSize.set(detail, detail)
  Object.assign(key.shadow.camera, { left: -58, right: 58, top: 40, bottom: -40, near: 1, far: 240 })
  key.shadow.bias = -0.0002
  key.shadow.normalBias = 0.02
  key.shadow.radius = 3
  scene.add(key, key.target)
  // Keep the shadow map centred on the car, moving in whole texels.
  const side = new T.Vector3().crossVectors(new T.Vector3(0, 1, 0), sun).normalize(),
    up = new T.Vector3().crossVectors(sun, side)
  const follow = (p) => {
    const s = 116 / key.shadow.mapSize.x,
      t = 80 / key.shadow.mapSize.y
    const a = Math.round(p.dot(side) / s) * s,
      b = Math.round(p.dot(up) / t) * t
    key.target.position.copy(side).multiplyScalar(a).addScaledVector(up, b).addScaledVector(sun, p.dot(sun))
    key.position.copy(key.target.position).addScaledVector(sun, 110)
  }
  return { key, dome, follow, sun }
}
