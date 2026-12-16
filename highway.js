import * as T from './three.js'
import { amplitude, wavelength } from './drive.js'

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
const smooth = (x) => {
  x = Math.min(1, Math.max(0, x))
  return x * x * (3 - 2 * x)
}
export function nightLevel(d) {
  return (
    smooth((d - 960) / 60) -
    smooth((d - 1790) / 50) +
    smooth((d - 2980) / 62) -
    smooth((d - 3780) / 50)
  )
}
export function paintedSky(canvas, w, h, random) {
  const g = canvas.getContext('2d')
  const scale = Math.min(1.5, devicePixelRatio)
  canvas.width = w * scale
  canvas.height = h * scale
  g.scale(scale, scale)
  let grad = g.createLinearGradient(0, 0, 0, h * 0.494)
  ;[
    '#100e35',
    '#29205e',
    '#652979',
    '#be4175',
    '#ff7259',
    '#ffbe6a',
    '#ffd99e',
  ].forEach((v, i) => grad.addColorStop(i / 6, v))
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const x = w * 0.485,
    y = h * 0.392,
    r = Math.min(h * 0.116, w * 0.224)
  function aura(cx, cy, r, col) {
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, r)
    glow.addColorStop(0, col)
    glow.addColorStop(1, '#ff733000')
    g.fillStyle = glow
    g.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  for (let i = 0; i < w * 0.31; i++) {
    let a = random() * w,
      b = random() * h * 0.32
    g.fillStyle = 'rgba(255,226,242,' + random() * 0.7 + ')'
    g.fillRect(a, b, random() * 1.9 + 0.3, 1.3)
  }
  aura(x, y, r * 3.5, '#ff7337c7')
  aura(x, y, r * 1.65, '#fff6a9ee')
  for (let i = 0; i < 70; i++) {
    let tx = random() * w,
      ty = (0.16 + random() * 0.235) * h
    const length = (0.015 + random() * 0.24) * w
    g.fillStyle = i % 2 ? '#ffbc861d' : '#ff88b523'
    g.beginPath()
    g.moveTo(tx - length, ty)
    for (let j = -5; j < 6; j++)
      g.lineTo(
        tx + (length * j) / 6,
        ty - h * 0.008 * random() * (1 - Math.abs(j) / 6),
      )
    g.lineTo(tx + length, ty)
    g.fill()
  }
  g.save()
  g.beginPath()
  g.arc(x, y, r, 0, Math.PI * 2)
  g.clip()
  grad = g.createLinearGradient(0, y - r, 0, y + r)
  grad.addColorStop(0, '#ffffdb')
  grad.addColorStop(0.5, '#fff992')
  grad.addColorStop(1, '#ff8163')
  g.fillStyle = grad
  g.fillRect(0, y - r, w, r * 0.82)
  for (let i = 0; i < 11; i++)
    g.fillRect(0, y + r * (i * 0.115 - 0.18), w, r * (0.105 - i * 0.007))
  g.restore()
  for (let j = 0; j < 3; j++) {
    g.fillStyle = ['#ec777a', '#b14b77', '#652d67'][j]
    g.beginPath()
    g.moveTo(0, h)
    for (let i = 0; i < w + 9; i += 8) {
      let height = Math.min(1, (Math.abs(i - x) / w) * 3)
      g.lineTo(
        i,
        h *
          (0.454 +
            j * 0.029 -
            (0.061 +
              0.034 * Math.sin(i * 0.029 + j * 3) +
              0.021 * Math.sin(0.073 * i) +
              0.019 * random()) *
              height),
      )
    }
    g.lineTo(w, h)
    g.fill()
  }
}
function roadSurface(random) {
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const g = c.getContext('2d'),
    data = g.createImageData(512, 512)
  for (let i = 0; i < data.data.length; i += 4) {
    const shade = Math.floor(random() * 256)
    data.data.set([shade, shade, shade, 255], i)
  }
  g.putImageData(data, 0, 0)
  const grain = new T.CanvasTexture(c)
  grain.wrapS = grain.wrapT = T.RepeatWrapping
  grain.anisotropy = 4
  const material = new T.ShaderMaterial({
    uniforms: {
      station: meters,
      grain: { value: grain },
      tail: { value: new T.Vector3() },
      mist: { value: new T.Color(0xff966b) },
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
 uniform vec3 tail,mist;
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
  float n=texture2D(grain,uv*vec2(.11,.126)).r-.5;
  float wet=texture2D(grain,uv*vec2(.009,.034)).r-.5;
  float ripple=texture2D(grain,uv*vec2(.002,.08)).r-.5;
  float lanes=mod(x+2.,4.)-2.;
  float shade=smoothstep(.46,.98,abs(lanes))*(1.-smoothstep(1.,1.66,abs(lanes)));
  vec3 road=vec3(.018,.016,.042)*(1.+n*.49+wet*.42-shade*.31);
  float tunnel=smoothstep(985.,1020.,z)-smoothstep(1800.,1840.,z);
  float pink=smoothstep(3000.,3040.,z)-smoothstep(3780.,3810.,z);
  float dark=tunnel+pink;
  float move=x+wet*.37+n*.22+ripple*.34;
  float fresnel=smoothstep(-4.,55.,depth);
  vec3 tint=mix(vec3(1.,.076,.17),vec3(.036,.61,1.),tunnel);
  vec3 reflection=tint*exp(-abs(abs(move)-9.)*.94)*.22;
  reflection+=vec3(1.,.23,.12)*exp(-abs(move-cameraPosition.x*.45)*.41)*(.146+.26*fresnel)*(1.-dark);
  reflection+=vec3(.69,.45,.85)*exp(-abs(abs(move)-3.)*2.)*(.1+.1*cos(z*.78))*dark;
  reflection+=vec3(1.,.59,.28)*exp(-abs(abs(move)-7.5)*2.4)*(.07+.06*cos(z*.196));
  reflection+=vec3(1.,.012,.023)*pool(abs(move-tail.x)-.64,local.z-3.)*tail.y;
  reflection+=vec3(.05,.5,1.)*pool(abs(move-tail.x)-.53,local.z-3.7)*tail.z;
  road+=reflection*max(0.,.42+wet*.65+ripple*.92+n*.35);
  road+=vec3(.046,.022,.075)*fresnel;
  float dash=stripe(mod(z+4.,8.)-4.,1.75);
  float marks=max(stripe(u-2.,.064),stripe(u-6.,.064))*dash;
  road=mix(road,vec3(.87,.72,.82)*(.83+n*.4),marks);
  road=mix(road,vec3(1.,.63,.2),max(stripe(u-9.37,.072),stripe(u-9.16,.025)));
  road+=vec3(1.,.62,.21)*stripe(mod(z+3.,6.)-3.,.079)*stripe(u-9.52,.058);
  road=mix(road,mist,1.-exp(-depth*depth*.000056));
  gl_FragColor=vec4(road,1.);
  #include <colorspace_fragment>
 }`,
  })
  const track = new T.Mesh(
    new T.PlaneGeometry(20, 320, 1, 160).rotateX(-Math.PI / 2),
    material,
  )
  track.position.z = -140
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
  const block = new T.InstancedMesh(new T.BoxGeometry(), mat, 84)
  const m = new T.Matrix4(),
    tint = new T.Color()
  for (let i = 0; i < 84; i++) {
    const x = (i % 2 ? -1 : 1) * (39 + random() * 63),
      z = (i % 42) * 8 - 75,
      h = 16 + random() ** 2 * 58
    m.makeScale(8 + random() * 11, h, 9 + random() * 10)
    m.setPosition(x, h * 0.5 - 8, z)
    block.setMatrixAt(i, m)
    block.setColorAt(
      i,
      tint.setHSL(0.68 + random() * 0.27, 0.4, 0.67 + random() * 0.29),
    )
  }
  block.computeBoundingSphere()
  return block
}
export function roadWorld(scene, { add, bake, box, random }) {
  const groupMat = curveMaterial(
    new T.MeshBasicMaterial({ vertexColors: true }),
  )
  const surface = roadSurface(random)
  scene.add(surface)
  const city = towers(random),
    back = city.clone()
  scene.add(city, back)
  const pieces = []
  for (let k = 0; k < 10; k++) {
    for (let s of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const z = 4 * i - 14
        box(0x191733, s * 10, 0.417, z, 0.52, 0.86, 4.02)
        box(0x573357, s * 9.71, 0.358, z, 0.04, 0.099, 4.02)
        box(0xff365c, s * 9.71, 0.733, z, 0.044, 0.069, 4.02)
        box(0xf8a66d, s * 10, 0.86, z, 0.53, 0.045, 4.02)
        box(0x473051, s * 9.69, 0.44, z, 0.06, 0.87, 0.094)
        if (i % 2 === 0) box(0xffdb99, s * 9.625, 0.53, z, 0.08, 0.089, 0.25)
      }
      // Curved, feathered palm fronds as inexpensive tapered ribbons.
      for (let i = 0; i < 2; i++) {
        const x = s * (13.2 + random() * 8),
          z = i * 16 - 10 + random() * 7,
          h = 7 + random() * 8
        const lean = s * (random() - 0.7) * 0.15
        add(
          new T.CylinderGeometry(0.135, 0.29, h * 1.05, 7),
          0x19132e,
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
        add(geo, 0x16122e)
      }
      box(0x1e1734, s * 10.32, 4.75, 0, 0.134, 9.5, 0.15)
      box(0x1e1734, s * 9.11, 9.83, 0, 2.56, 0.14, 0.19, -s * 0.29)
      box(0x211935, s * 7.53, 10.18, 0, 0.88, 0.19, 0.39)
      box(0xffe4af, s * 7.53, 10.08, 0, 0.836, 0.063, 0.34)
    }
    const tile = bake(groupMat)
    scene.add(tile)
    pieces.push(tile)
  }
  return {
    pieces,
    update(d, x, brake, boost) {
      meters.value = d
      surface.material.uniforms.tail.value.set(
        x,
        brake ? 0.9 : 0.36,
        boost ? 0.9 : 0,
      )
      surface.material.uniforms.mist.value.copy(scene.fog.color)
      city.position.z = (d % 336) - 193
      back.position.z = city.position.z - 336
    },
  }
}
