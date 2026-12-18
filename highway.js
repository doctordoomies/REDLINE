import * as T from './three.js'
import { fade } from './cycle.js'
import { amplitude, wavelength } from './drive.js?v=12'

// Bend road vertices in the same local tangent frame used by the vehicles.
const meters = { value: 0 }
const bend = `
 uniform float station;
 float curve(float z){
   float a=station/${wavelength}.0;
   float b=-z/${wavelength}.0;
   return ${amplitude}.0*(sin(a)+b*cos(a)-sin(a+b));
 }`
export function curveMaterial(m) {
  m.onBeforeCompile = (s) => {
    s.uniforms.station = meters
    s.vertexShader =
      bend +
      '\n' +
      s.vertexShader.replace(
        '#include <project_vertex>',
        `
   vec4 roadPos=modelMatrix*vec4(transformed,1.);
   roadPos.x+=curve(roadPos.z);
   vec4 mvPosition=viewMatrix*roadPos;
   gl_Position=projectionMatrix*mvPosition;
  `,
      )
  }
  return m
}
// Local tunnel exposure is independent of the time of day.
export function tunnelLevel(d) {
  return (
    fade(960, 1020, d) -
    fade(1790, 1840, d) +
    fade(2980, 3042, d) -
    fade(3780, 3830, d)
  )
}
// A single packed, mipmapped road map. The procedural fallback also works
// on WebGL clients without a WebP decoder.
export async function loadAsphalt() {
  try {
    return await new T.TextureLoader().loadAsync(
      new URL('./asphalt.webp', import.meta.url).href,
    )
  } catch {
    const data = new Uint8Array(256 * 256 * 4)
    for (let i = 0; i < data.length; i += 4) {
      const n = 64 + Math.random() * 128
      data.set([128, n, 128, 255], i)
    }
    const texture = new T.DataTexture(data, 256, 256)
    texture.generateMipmaps = true
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.magFilter = T.LinearFilter
    texture.needsUpdate = true
    return texture
  }
}
function roadSurface(grain) {
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.anisotropy = 4
  const material = new T.ShaderMaterial({
    uniforms: {
      station: meters,
      grain: { value: grain },
      tail: { value: new T.Vector3() },
      mist: { value: new T.Color(0xff966b) },
      sky: { value: new T.Vector3() },
    },
    vertexShader:
      bend +
      `
 varying vec3 local;
 void main(){
  local=(modelMatrix*vec4(position,1.)).xyz;
  vec3 p=local;p.x+=curve(p.z);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
    fragmentShader: `
 uniform float station;
 uniform sampler2D grain;
 uniform vec3 tail,mist,sky;
 varying vec3 local;
 float stripe(float x,float w){
   float aa=clamp(fwidth(x)*.68,.002,.4);
   return 1.-smoothstep(w-aa,w+aa,abs(x));
 }
 float pool(float x,float z){return exp(-abs(x)*2.-abs(z)*.44);}
 void main(){
  float x=local.x, z=station-local.z;
  float u=abs(x),depth=max(0.,-local.z);
  vec2 uv=vec2(x,z);
  // Metre-based station keeps asphalt locked to the world through chunk wraps.
  // The second, stretched sample breaks up tile repetition in the reflections.
  vec3 stone=texture2D(grain,uv/2.08).rgb-.5;
  vec3 breakup=texture2D(grain,uv*vec2(.039,.061)).rgb-.5;
  float n=stone.g*2.3+breakup.g*.63;
  float wet=breakup.g*1.26;
  float ripple=texture2D(grain,uv*vec2(.006,.119)).g*1.72-.86;
  float lanes=mod(x+2.,4.)-2.;
  float shade=smoothstep(.46,.98,abs(lanes))*(1.-smoothstep(1.,1.66,abs(lanes)));
  vec3 road=vec3(.018,.016,.042)*(max(.28,1.+n*.78+wet*.35-shade*.32+stone.b*.6));
  float tunnel=smoothstep(985.,1020.,z)-smoothstep(1800.,1840.,z);
  float pink=smoothstep(3000.,3040.,z)-smoothstep(3780.,3810.,z);
  float dark=tunnel+pink;
  float day=sky.x*(1.-dark), night=max(dark,sky.y);
  road*=1.+day*1.52-night*.27;
  // Cool overlapping dipped beams. Evaluate in road space to follow bends.
  float spread=.94+depth*.184;
  float dx=abs(x-tail.x);
  float headlight=1.-smoothstep(spread*.4,spread,abs(dx-.71-depth*.035));
  float reach=smoothstep(1.55,6.,depth)*(1.-smoothstep(12.,39.,depth));
  road+=vec3(.132,.177,.235)*night*reach*headlight*(1.+wet*.48+n*.4);
  float move=x+wet*.37+n*.22+ripple*.34+stone.r*.98;
  // Tar seams run between pours. Worn wheel tracks reflect the sky more strongly.
  float seam=stripe(abs(lanes)-1.78+breakup.r*.029,.014);
  road*=1.-.34*seam;
  float fresnel=smoothstep(-4.,55.,depth);
  vec3 tint=mix(vec3(1.,.076,.17),vec3(.036,.61,1.),tunnel);
  vec3 glare=mix(vec3(1.,.23,.12),vec3(.42,.68,.98),day);
  glare=mix(glare,vec3(.15,.23,.65),night);
  vec3 reflection=tint*exp(-abs(abs(move)-9.)*.94)*.22;
  reflection+=glare*exp(-abs(move-cameraPosition.x*.45)*.41)*(.146+.26*fresnel)*(1.-dark)*(1.+sky.z*.34);
  float poolLight=pow(max(0.,cos(z*.19635)),3.);
  reflection+=vec3(.43,.55,1.)*night*(1.-dark)*poolLight*exp(-abs(u-6.3)*.45)*.36;
  reflection+=vec3(1.,.15,.015)*sky.z*exp(-abs(abs(move)-6.)*1.2)*.17;
  reflection+=vec3(.69,.45,.85)*exp(-abs(abs(move)-3.)*2.)*(.1+.1*cos(z*.78))*dark;
  reflection+=vec3(1.,.59,.28)*exp(-abs(abs(move)-7.5)*2.4)*(.07+.06*cos(z*.196));
  reflection+=vec3(1.,.012,.023)*pool(abs(move-tail.x)-.64,local.z-3.)*tail.y;
  reflection+=vec3(.05,.5,1.)*pool(abs(move-tail.x)-.53,local.z-3.7)*tail.z;
  road+=reflection*clamp(.36+shade*.16+wet*.72+ripple*.86+n*.34+stone.b*.66,.04,1.18);
  road+=mix(vec3(.046,.022,.075),vec3(.09,.133,.175),day)*fresnel*(1.-night*.56);
  float dash=stripe(mod(z+4.,8.)-4.,1.75);
  float marks=max(stripe(u-2.,.064),stripe(u-6.,.064))*dash;
  road=mix(road,vec3(.87,.72,.82)*clamp(.82+n*.46,.44,1.),marks);
  road=mix(road,vec3(1.,.63,.2),max(stripe(u-9.37,.072),stripe(u-9.16,.025)));
  road+=vec3(1.,.62,.21)*stripe(mod(z+3.,6.)-3.,.079)*stripe(u-9.52,.058);
  road=mix(road,mist,1.-exp(-depth*depth*.000056));
  gl_FragColor=vec4(road,1.);
  #include <colorspace_fragment>
 }`,
  })
  const track = new T.Mesh(
    new T.PlaneGeometry(20, 310, 1, 155).rotateX(-Math.PI / 2),
    material,
  )
  track.position.z = -145
  return track
}
// Batches of textured high rises, with lit and dark floors on all sides.
function towers(random) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 512
  const g = canvas.getContext('2d')
  g.fillStyle = '#151635'
  g.fillRect(0, 0, 256, 512)
  for (let y = 0; y < 64; y++) {
    const occupied = random() > 0.34
    for (let x = 0; x < 16; x++) {
      g.fillStyle =
        occupied && random() > 0.64
          ? ['#ffc188', '#7455aa', '#f78787', '#9eb8fb'][
              Math.floor(random() * 4)
            ]
          : '#292051'
      g.globalAlpha = random() * 0.78 + 0.22
      g.fillRect(x * 16 + 1, y * 8 + 1, 13, 4)
    }
  }
  g.globalAlpha = 1
  const light = g.createLinearGradient(0, 0, 0, 512)
  light.addColorStop(0, '#e7679421')
  light.addColorStop(0.5, '#372c6000')
  light.addColorStop(1, '#100925ef')
  g.fillStyle = light
  g.fillRect(0, 0, 256, 512)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const mat = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
  })
  mat.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <fog_fragment>',
      '#include <fog_fragment>\ngl_FragColor.a*=1.-smoothstep(105.,176.,vFogDepth);',
    )
  }
  const templates = Array.from({ length: 84 }, (_, i) => {
    const x = (i % 2 ? -1 : 1) * (39 + random() * 63)
    const h = 16 + random() ** 2 * 58
    const shape = new T.Matrix4().makeScale(
      8 + random() * 11,
      h,
      9 + random() * 10,
    )
    shape.setPosition(x, h * 0.5 - 8, 0)
    return {
      shape,
      color: new T.Color().setHSL(
        0.68 + random() * 0.27,
        0.4,
        0.67 + random() * 0.29,
      ),
    }
  })
  const city = new T.InstancedMesh(new T.BoxGeometry(), mat, 52)
  // Refill only when crossing an 8 m row. The fixed local bounds cover
  // every arrangement. The camera never sees the unused half of the loop.
  city.boundingSphere = new T.Sphere(new T.Vector3(0, 20, -104), 165)
  let previous = -1
  function update(d) {
    city.position.z = d % 8
    const row = Math.floor(d / 8)
    if (row === previous) return
    previous = row
    for (let slot = 0; slot < city.count; slot++) {
      const i = skylineIndex(row, slot)
      const { shape, color } = templates[i]
      shape.elements[14] = -204 + 8 * Math.floor(slot / 2)
      city.setMatrixAt(slot, shape)
      city.setColorAt(slot, color)
    }
    city.instanceMatrix.needsUpdate = true
    city.instanceColor.needsUpdate = true
  }
  return { city, update }
}
// The 336 m loop has two towers at each station. Keep 26 rows in order
// from the fog cutoff to the near plane, including a margin for camera yaw.
export function skylineIndex(row, slot) {
  return ((8 + Math.floor(slot / 2) + 42 - (row % 42)) % 42) + 42 * (slot % 2)
}
export function roadWorld(scene, { add, bake, box, random, asphalt }) {
  const groupMat = curveMaterial(
    new T.MeshBasicMaterial({ vertexColors: true }),
  )
  const treeMat = curveMaterial(new T.MeshBasicMaterial({ vertexColors: true }))
  const surface = roadSurface(asphalt)
  scene.add(surface)
  const { city, update: updateCity } = towers(random)
  scene.add(city)
  const pieces = [],
    groves = []
  for (let k = 0; k < 10; k++) {
    for (let s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const z = 4 * i - 14
        box(0x191733, s * 10, 0.417, z, 0.52, 0.86, 4.02)
        box(0x3e3057, s * 11.01, -0.065, z, 2.15, 0.23, 4.02)
        box(0x30203e, s * 11.57, 0.27, z, 0.58, 0.69, 4.02)
        box(0xfd7d66, s * 11.57, 0.62, z, 0.59, 0.055, 4.02)
        box(0x573357, s * 9.71, 0.358, z, 0.04, 0.099, 4.02)
        box(0xff365c, s * 9.71, 0.733, z, 0.044, 0.069, 4.02)
        box(0xf8a66d, s * 10, 0.86, z, 0.53, 0.045, 4.02)
        box(0x473051, s * 9.69, 0.44, z, 0.06, 0.87, 0.094)
        if (i % 2 === 0) box(0xffdb99, s * 9.625, 0.53, z, 0.08, 0.089, 0.25)
      }
      box(0x1e1734, s * 10.32, 4.75, 0, 0.134, 9.5, 0.15)
      box(0x1e1734, s * 9.11, 9.83, 0, 2.56, 0.14, 0.19, -s * 0.29)
      box(0x211935, s * 7.53, 10.18, 0, 0.88, 0.19, 0.39)
      box(0xffe4af, s * 7.53, 10.08, 0, 0.836, 0.063, 0.34)
    }
    const tile = bake(groupMat)
    for (const s of [-1, 1]) {
      // Low embankments keep the palms rooted even when the camera rolls.
      for (let i = 0; i < 4; i++) {
        const z = i * 8 - 12
        box(0x284353, s * 28.6, -0.548, z, 36.8, 1.07, 8.045)
        box(0x615477, s * 12.5, 0.06, z, 2.76, 0.134, 8.02)
        box(0x254654, s * 17, 0.353, z, 6.8, 0.724, 8.03)
        for (let j = 0; j < 4; j++) {
          const t = i * 4 + j + k * 16
          add(
            new T.IcosahedronGeometry(0.91 + 0.44 * Math.cos(t * 77), 0).scale(
              1.46,
              1,
              1.58,
            ),
            j % 2 ? 0x234c50 : 0x254557,
            s * (14 + Math.sin(t * 1.3)),
            0.68,
            z - 3 + j * 2,
          )
        }
      }
      // Curved, feathered palm fronds as inexpensive tapered ribbons.
      for (let i = 0; i < 2; i++) {
        const x = s * (13.2 + random() * 8),
          z = i * 16 - 10 + random() * 7,
          h = 7 + random() * 8
        const lean = s * (random() - 0.7) * 0.15
        add(
          new T.CylinderGeometry(0.135, 0.29, h * 1.05, 7),
          0x432b44,
          x - Math.sin(lean) * h * 0.5,
          h * 0.49,
          z,
          lean,
        )
        const p = []
        for (let j = 0; j < 14; j++) {
          const a = j * 2.399,
            l = 3 + random() * 3.4,
            u = Math.sin(a),
            v = Math.cos(a),
            sag = random() * 3.3,
            rise = random() * 2.7 + 1
          const point = (f, sign) => {
            const width =
              sign * Math.sin(f * Math.PI) * (0.23 + random() * 0.31)
            return [
              x - Math.sin(lean) * h + u * l * f + v * width,
              h +
                f * (rise * 2 - f * (rise * 2 + sag)) -
                0.38 * Math.abs(width),
              z + v * l * f - u * width,
            ]
          }
          for (let n = 0; n < 10; n++) {
            const f = n / 10,
              q = (n + 1) / 10
            const a = point(f, 0),
              b = point(q, 0)
            for (let side of [1, -1]) {
              let c = point(q, side),
                e = point(f, side)
              p.push(
                ...a,
                ...b,
                ...c,
                ...a,
                ...c,
                ...e,
                ...a,
                ...c,
                ...b,
                ...a,
                ...e,
                ...c,
              )
            }
          }
        }
        const geo = new T.BufferGeometry()
        geo.setAttribute('position', new T.Float32BufferAttribute(p, 3))
        geo.computeVertexNormals()
        add(geo, 0x184146)
      }
    }
    const grove = bake(treeMat)
    tile.add(grove)
    groves.push(grove)
    scene.add(tile)
    pieces.push(tile)
  }
  return {
    pieces,
    groves,
    update(d, x, brake, boost, { day, night, power }) {
      surface.material.uniforms.sky.value.set(day, night, power)
      // The bridge opens out onto the bay. Trees and skyline return in town.
      const bay = fade(1780, 2070, d) * (1 - fade(2940, 3150, d))
      city.material.opacity = (1 - bay) * (0.96 - 0.18 * day)
      city.visible = bay < 1
      treeMat.color.setRGB(
        0.58 + 0.36 * day,
        0.14 + 0.8 * day,
        0.48 + 0.38 * day,
      )
      groupMat.color.setRGB(1 + day * 0.5, 1 + day * 0.88, 1 + day * 0.65)
      city.material.color.setRGB(1 + day, 1 + day * 1.6, 1 + day * 1.6)
      meters.value = d
      surface.material.uniforms.tail.value.set(
        x,
        brake ? 0.9 : 0.36,
        boost ? 0.9 : 0,
      )
      surface.material.uniforms.mist.value.copy(scene.fog.color)
      if (city.visible) updateCity(d)
    },
  }
}
