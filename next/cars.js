import * as T from 'three'
import { noise } from './road.js'

export const paints = {
  red: { color: 0x6e0008, flake: 0.5 },
  white: { color: 0xb4b7ba, flake: 0.12 },
  lime: { color: 0x6c7e00, flake: 0.4 },
  blue: { color: 0x031a4d, flake: 0.55 },
  black: { color: 0x030304, flake: 0.5 },
}
// Shading baked in Blender arrives as vertex colour. It dims ambient light and
// reflections only, so sunlight still reaches everything it should.
function shaded(m, extra) {
  m.vertexColors = false
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec3 ao; varying float vAo; varying vec3 vObj;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvAo=ao.x; vObj=position*length(modelMatrix[0].xyz);',
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying float vAo; varying vec3 vObj;\n#define aoFloor ${m.name === 'paint' ? '.42' : '0.'}\n${noise}`,
      )
      .replace(
        '#include <aomap_fragment>',
        `float shade=pow(clamp(max(vAo,aoFloor),0.,1.),1.15); reflectedLight.indirectDiffuse*=shade;
 float open=clamp(pow(saturate(dot(geometryNormal,geometryViewDir))+shade,exp2(-16.*material.roughness-1.))-1.+shade,0.,1.);
 reflectedLight.indirectSpecular*=open;
 #ifdef USE_CLEARCOAT
 clearcoatSpecularIndirect*=smoothstep(0.,.75,shade);
 #endif`,
      )
    extra?.(sh)
  }
  m.customProgramCacheKey = () => m.name + (extra ? 'x' : '')
  return m
}
const P = (o) => new T.MeshPhysicalMaterial(o)
export function coat(name) {
  const p = paints[name]
  const m = P({
    color: p.color,
    metalness: 0.3,
    roughness: 0.36,
    clearcoat: 1,
    clearcoatRoughness: 0.012,
    specularIntensity: 0.25,
  })
  m.name = 'paint'
  const flake = { value: p.flake }
  m.userData.flake = flake
  return shaded(m, (sh) => {
    sh.uniforms.flake = flake
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float flake;
 vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx)*2.-1.;}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
 { float px=length(fwidth(vObj)); float near=1.-smoothstep(.0009,.0045,px);
   vec3 f=h33(floor(vObj*1300.)); float big=smoothstep(.45,1.,h21(floor(vObj.xy*1300.)+floor(vObj.z*1300.)));
   normal=normalize(normal+f*flake*(.10+.34*big)*near); }`,
      )
  })
}
const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
export async function m4(load, colour = 'red') {
  const [gltf, shadow] = await Promise.all([
    load('./assets/m4.glb'),
    new T.TextureLoader().loadAsync('./assets/m4_shadow.webp'),
  ])
  const plate = document.createElement('canvas')
  plate.width = 1024
  plate.height = 220
  const c = plate.getContext('2d')
  c.fillStyle = '#e9eae6'
  c.fillRect(0, 0, 1024, 220)
  c.strokeStyle = '#15171b'
  c.lineWidth = 7
  c.strokeRect(11, 11, 1002, 198)
  c.fillStyle = '#15171b'
  c.font = '700 168px "Arial Narrow",Arial,sans-serif'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText('S7 • M4', 512, 118)
  const plateMap = new T.CanvasTexture(plate)
  plateMap.colorSpace = T.SRGBColorSpace
  plateMap.anisotropy = 8
  plateMap.flipY = false
  const mats = {
    paint: coat(colour),
    rubber: P({ color: 0x050506, roughness: 0.8 }),
    gloss: P({ color: 0x040405, roughness: 0.16, clearcoat: 1 }),
    graphite: P({ color: 0x24262b, roughness: 0.38, metalness: 0.85 }),
    black: P({ color: 0x0a0b0c, roughness: 0.55 }),
    steel: P({ color: 0xa9abb0, roughness: 0.22, metalness: 1 }),
    silver: P({ color: 0xc8cad0, roughness: 0.05, metalness: 1 }),
    rear: P({ color: 0x2a0206, roughness: 0.25 }),
    roof: P({ color: 0x050506, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.02 }),
    carbon: P({ color: 0x090a0c, roughness: 0.32, clearcoat: 1 }),
    plate: P({ color: 0xffffff, map: plateMap, roughness: 0.45 }),
    soot: P({ color: 0x020202, roughness: 1 }),
    liner: P({ color: 0x050505, roughness: 0.95 }),
    leather: P({ color: 0x0c0c0e, roughness: 0.55 }),
    alcantara: P({ color: 0x101114, roughness: 0.95 }),
    accent: P({ color: 0x3d0508, roughness: 0.55 }),
    carpet: P({ color: 0x060607, roughness: 1 }),
    screen: P({ color: 0x020203, roughness: 0.1 }),
    tyre: P({ color: 0x0b0b0c, roughness: 0.86 }),
    rim: P({ color: 0x0b0c0e, roughness: 0.3, metalness: 0.75, clearcoat: 0.6 }),
    face: P({ color: 0x9fa2a8, roughness: 0.24, metalness: 1, clearcoat: 0.5 }),
    disc: P({ color: 0x8b8d90, roughness: 0.34, metalness: 1 }),
    caliper: P({ color: 0x0a2f7a, roughness: 0.3, clearcoat: 1 }),
  }
  // Raised lettering and ribs on the sidewall, drawn around the wheel.
  const wall = document.createElement('canvas')
  wall.width = 4096
  wall.height = 128
  const w = wall.getContext('2d')
  w.fillStyle = '#000'
  w.fillRect(0, 0, 4096, 128)
  w.fillStyle = '#fff'
  w.font = '800 92px Arial,sans-serif'
  w.textBaseline = 'middle'
  for (const x of [120, 2168]) {
    w.fillText('REDLINE  SPORT', x, 68)
    w.font = '700 48px Arial,sans-serif'
    w.fillText('285/30 ZR20  99Y', x + 1010, 68)
    w.font = '800 92px Arial,sans-serif'
  }
  const wallMap = new T.CanvasTexture(wall)
  wallMap.wrapS = T.RepeatWrapping
  wallMap.anisotropy = 8
  for (const [n, m] of Object.entries(mats)) {
    if (n === 'paint') continue
    m.name = n
    shaded(
      m,
      n !== 'tyre'
        ? undefined
        : (sh) => {
            sh.uniforms.wall = { value: wallMap }
            sh.fragmentShader = sh.fragmentShader
              .replace('#include <common>', '#include <common>\nuniform sampler2D wall;')
              .replace(
                '#include <color_fragment>',
                `#include <color_fragment>
 float wr=length(vObj.yz),wa=atan(vObj.y,vObj.z*sign(vObj.x))/6.2831853; vec2 wuv=vec2(wa,(wr-.284)/.034);
 float ink=step(.118,abs(vObj.x))*step(0.,wuv.y)*step(wuv.y,1.)*textureGrad(wall,wuv,vec2(fwidth(wr)/2.,0.),vec2(0.,fwidth(wr)/.034)).r;
 float rib=step(.118,abs(vObj.x))*smoothstep(.3,.9,sin(wr*2100.))*(1.-smoothstep(.0006,.002,fwidth(wr)))*step(wr,.283);
 diffuseColor.rgb+=ink*.055+rib*.012;`,
              )
              .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness-.32*ink-.15*rib;')
          },
    )
  }
  const lamps = { lamp: glow(1.5, 0.004, 0.003), lampHot: glow(2.6, 0.02, 0.01), drl: glow(4.2, 4.6, 5.2) }
  const clear = {
    glass: P({
      color: 0x070b0d,
      roughness: 0.02,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      specularIntensity: 1,
      envMapIntensity: 1.1,
    }),
    lens: P({ color: 0x0b0d10, roughness: 0.02, transparent: true, opacity: 0.3, depthWrite: false }),
    smoke: P({ color: 0x2c0206, roughness: 0.03, transparent: true, opacity: 0.4, depthWrite: false }),
  }
  const pick = (n) => mats[n] || lamps[n] || clear[n] || mats.black
  const car = new T.Group(),
    body = new T.Group(),
    wheels = []
  car.add(body)
  const kit = {}
  gltf.scene.updateMatrixWorld(true)
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return
    const g = o.geometry,
      root = o.name.split(/[_.]/)[0]
    if (g.attributes.color) {
      const s = g.attributes.color,
        a = new Float32Array(s.count * 3)
      for (let i = 0; i < s.count; i++) a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = s.getX(i)
      g.setAttribute('ao', new T.BufferAttribute(a, 3))
      g.deleteAttribute('color')
    }
    const m = new T.Mesh(g, pick(o.material.name))
    m.castShadow = !clear[o.material.name] && !lamps[o.material.name]
    m.applyMatrix4(o.matrixWorld)
    m.receiveShadow = true
    if (clear[o.material.name]) m.renderOrder = 3
    ;(kit[root] ??= []).push(m)
  })
  for (const n of ['body', 'glass']) for (const m of kit[n]) body.add(m)
  for (const s of [-1, 1])
    for (const z of [-1.48, 1.48]) {
      const mount = new T.Group(),
        spin = new T.Group()
      mount.position.set(s * 0.862, 0.352, z)
      if (s < 0) mount.rotation.y = Math.PI
      for (const m of kit.wheel) spin.add(m.clone())
      for (const m of kit.caliper) {
        const k = new T.Group()
        k.add(m.clone())
        k.rotation.x = 0.5
        mount.add(k)
      }
      spin.rotation.x = z * 1.3 + s
      mount.add(spin)
      car.add(mount)
      wheels.push({ mount, spin, side: s, front: z < 0 })
    }
  shadow.colorSpace = T.NoColorSpace
  const under = new T.Mesh(
    new T.PlaneGeometry(4, 7).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { map: { value: shadow } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader:
        'varying vec2 U;void main(){U=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 U;uniform sampler2D map;void main(){float a=texture2D(map,U).r;vec2 e=smoothstep(vec2(0.),vec2(.12),U)*smoothstep(vec2(0.),vec2(.12),1.-U);gl_FragColor=vec4(0.,0.,0.,(1.-a)*.86*e.x*e.y);}',
    }),
  )
  under.position.y = 0.012
  under.renderOrder = 1
  car.add(under)
  return { car, body, wheels, paint: mats.paint, glossy: [...Object.values(mats), ...Object.values(clear)] }
}
