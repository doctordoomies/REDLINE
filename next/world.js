import * as T from 'three'
import { loop, span, half, sea, mod, place, ground, columns } from './course.js'
import { asphalt, surface, noise as glslNoise } from './road.js'

const count = loop / span
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function terrain(side, index, coarse) {
  const us = columns(side, coarse),
    dz = coarse ? 5 : 1.25,
    rows = span / dz
  const w = us.length,
    // One spare row and column each side gives seamless normals.
    P = new Float32Array((w + 2) * (rows + 3) * 6),
    p = []
  const at = (i, j) => (i + 1 + (j + 1) * (w + 2)) * 6
  for (let j = -1; j <= rows + 1; j++)
    for (let i = -1; i <= w; i++) {
      const u = i < 0 ? 0.001 : i === w ? us[w - 1] - 0.01 : us[i]
      ground(side, Math.min(u, 8.999), (index + 1) * span - j * dz, p)
      P.set(p, at(i, j))
    }
  const pos = new Float32Array(w * (rows + 1) * 3),
    nor = new Float32Array(pos.length),
    mix = new Float32Array(w * (rows + 1) * 2)
  for (let j = 0, n = 0; j <= rows; j++)
    for (let i = 0; i < w; i++, n++) {
      const c = at(i, j),
        l = at(Math.max(0, i - 1), j),
        r = at(Math.min(w - 1, i + 1), j),
        a = at(i, j - 1),
        b = at(i, j + 1)
      const ux = P[r] - P[l],
        uy = P[r + 1] - P[l + 1],
        uz = P[r + 2] - P[l + 2],
        vx = P[a] - P[b],
        vy = P[a + 1] - P[b + 1],
        vz = P[a + 2] - P[b + 2]
      let x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx
      if (!side) ((x = -x), (y = -y), (z = -z))
      if (y < 0 && Math.abs(y) > Math.hypot(x, z)) ((x = -x), (y = -y), (z = -z))
      const k = 1 / Math.hypot(x, y, z)
      pos.set([P[c], P[c + 1], P[c + 2]], n * 3)
      nor.set([x * k, y * k, z * k], n * 3)
      mix.set([P[c + 3], P[c + 4]], n * 2)
    }
  const index32 = []
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < w - 1; i++) {
      const a = i + j * w,
        b = a + 1,
        c = a + w,
        d = c + 1
      side ? index32.push(a, c, b, b, c, d) : index32.push(a, b, c, b, d, c)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.BufferAttribute(nor, 3))
  g.setAttribute('mixing', new T.BufferAttribute(mix, 2))
  g.setIndex(index32)
  return g
}
// Ribbon following the road between two offsets, uv in metres.
function ribbon(index, d0, d1, h, dz, cols = 1) {
  const rows = span / dz,
    pos = [],
    uv = [],
    nor = [],
    idx = [],
    p = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const d = d0 + ((d1 - d0) * i) / cols,
        z = (index + 1) * span - j * dz
      place(d, z, h, p)
      pos.push(...p)
      uv.push(d, -z)
      nor.push(0, 1, 0)
      if (i < cols && j < rows) {
        const a = i + j * (cols + 1),
          c = a + cols + 1
        idx.push(a, a + 1, c, a + 1, c + 1, c)
      }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}
// Corrugated steel barrier on posts, following the bend.
function rail(index) {
  const beam = [
    [0, 0.43],
    [0.045, 0.45],
    [0.085, 0.49],
    [0.085, 0.535],
    [0.02, 0.575],
    [0.02, 0.605],
    [0.085, 0.645],
    [0.085, 0.69],
    [0.045, 0.73],
    [0, 0.75],
  ]
  const pos = [],
    nor = [],
    idx = [],
    p = [],
    q = []
  const at = half + 1.05,
    dz = 2
  const quad = (a, b, c, d) => {
    const n = pos.length / 3
    const e1 = [0, 1, 2].map((k) => b[k] - a[k]),
      e2 = [0, 1, 2].map((k) => c[k] - a[k])
    const m = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    const l = Math.hypot(...m) || 1
    for (const v of [a, b, c, d]) {
      pos.push(...v)
      nor.push(m[0] / l, m[1] / l, m[2] / l)
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  const wave = beam.map(([x, y], i) => {
    const a = beam[Math.max(0, i - 1)],
      b = beam[Math.min(beam.length - 1, i + 1)]
    const k = 1 / Math.hypot(b[0] - a[0], b[1] - a[1])
    return [(b[1] - a[1]) * k, -(b[0] - a[0]) * k]
  })
  const base = 0
  for (let j = 0; j <= span / dz; j++)
    for (let i = 0; i < beam.length; i++) {
      const z = (index + 1) * span - j * dz
      place(at - beam[i][0], z, beam[i][1], p)
      pos.push(...p)
      nor.push(-wave[i][0], wave[i][1], 0)
      if (j < span / dz && i < beam.length - 1) {
        const a = base + i + j * beam.length,
          c = a + beam.length
        idx.push(a, a + 1, c, a + 1, c + 1, c)
      }
    }
  for (let z = index * span + 1; z < (index + 1) * span; z += 2) {
    const c = [
      [0.02, -0.07],
      [0.17, -0.07],
      [0.17, 0.07],
      [0.02, 0.07],
    ]
    for (let k = 0; k < 4; k++) {
      const a = c[k],
        b = c[(k + 1) % 4],
        v = (o, y) => [...place(at + o[0], z + o[1], y, q)]
      quad(v(a, -0.5), v(b, -0.5), v(b, 0.74), v(a, 0.74))
    }
    const v = (o) => [...place(at + o[0], z + o[1], 0.74, q)]
    quad(v(c[0]), v(c[1]), v(c[2]), v(c[3]))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}
function earth() {
  const rock = surface('rock_face_03', ['diff', 'nor_gl']),
    turf = surface('coast_sand_rocks_02', ['diff', 'nor_gl']),
    grit = surface('gravelly_sand', ['diff'])
  const m = new T.MeshStandardMaterial({ roughness: 0.93, metalness: 0 })
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      rockD: { value: rock.diff },
      rockN: { value: rock.nor_gl },
      turfD: { value: turf.diff },
      turfN: { value: turf.nor_gl },
      gritD: { value: grit.diff },
    })
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 mixing; varying vec2 vMixing; varying vec3 vAt,vUp;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvMixing=mixing; vAt=(modelMatrix*vec4(position,1.)).xyz; vUp=normal;',
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
 varying vec2 vMixing; varying vec3 vAt,vUp; uniform sampler2D rockD,rockN,turfD,turfN,gritD; vec3 gN; float gA;${glslNoise}
 vec3 tri(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}
 vec3 triN(sampler2D t,vec3 p,vec3 w,vec3 n,float k){
  vec3 a=texture2D(t,p.zy).xyz*2.-1.,b=texture2D(t,p.xz).xyz*2.-1.,c=texture2D(t,p.xy).xyz*2.-1.;
  return normalize(n+k*(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.xy,0.)*w.z));}`,
      )
      .replace(
        '#include <map_fragment>',
        `
 vec3 up=normalize(vUp),w=pow(abs(up),vec3(5.)); w/=w.x+w.y+w.z;
 float broad=fbm(vAt.xz*.035),mid=fbm(vAt.xz*.31+vAt.y*.4);
 vec3 r1=tri(rockD,vAt/5.3,w),r2=tri(rockD,vAt.zyx/19.,w);
 vec3 rockC=r1*mix(vec3(.72),r2*2.6,.65); float rl=dot(rockC,vec3(.3,.6,.1));
 rockC=mix(vec3(rl),rockC,.36)*vec3(1.03,1.,.94)*1.2; rockC=pow(rockC*3.2,vec3(1.35))/3.2;
 rockC*=mix(.62,1.12,smoothstep(-.35,.55,up.y+mid*.5-.2));
 vec3 t1=texture2D(turfD,vAt.xz/4.7).rgb,t2=texture2D(turfD,vAt.zx/13.1).rgb;
 vec3 turfC=mix(t1,t2,.4)*mix(vec3(1.9,1.36,.95),vec3(1.4,1.14,.8),smoothstep(.32,.62,broad)); float tl=dot(turfC,vec3(.3,.6,.1)); turfC=mix(vec3(tl),turfC,.72);
 vec3 gritC=texture2D(gritD,vAt.xz/2.6).rgb*vec3(.8,.78,.78)*mix(.75,1.05,mid);
 float steep=1.-smoothstep(.56,.8,up.y+(mid-.45)*.45);
 float rk=clamp(max(steep,smoothstep(.75,1.,vMixing.x+mid*.4-.2)*step(up.y,.86)),0.,1.);
 float gv=smoothstep(.3,.62,vMixing.y+(mid-.5)*.7);
 diffuseColor.rgb=mix(mix(turfC,rockC,rk),gritC,gv);
 gN=mix(triN(turfN,vAt/4.7,w,up,.8),triN(rockN,vAt/5.3,w,up,1.25),rk);
 gA=mix(1.,.55+.6*mid,rk);`,
      )
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse*=clamp(gA,0.,1.); reflectedLight.indirectSpecular*=.35;',
      )
  }
  return m
}
function water() {
  const m = new T.MeshPhysicalMaterial({
    color: 0x052430,
    roughness: 0.13,
    metalness: 0,
    ior: 1.33,
    envMapIntensity: 0.62,
  })
  const time = { value: 0 }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.time = time
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=(modelMatrix*vec4(position,1.)).xyz;')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vAt; uniform float time;${glslNoise}
 vec2 wave(vec2 p,vec2 dir,float len,float amp){float k=6.2832/len;float s=sqrt(9.8/k);return dir*k*amp*cos(k*(dot(dir,p)-s*time));}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
 float far=length(vViewPosition); vec2 g=vec2(0.);
 vec2 warp=vec2(fbm(vAt.xz*.02),fbm(vAt.zx*.02+7.))*14.;
 vec2 P=vAt.xz+warp;
 for(int i=0;i<9;i++){float f=float(i);float L=46.*pow(.62,f);float a=2.9+sin(f*2.4)*.95;
  g+=wave(P,vec2(cos(a),sin(a)),L,L*.0105)*(1.-smoothstep(L*26.,L*90.,far));}
 vec2 q=vAt.xz*1.3+time*vec2(.6,.35); float e=.12;
 g+=vec2(fbm(q+vec2(e,0.))-fbm(q-vec2(e,0.)),fbm(q+vec2(0.,e))-fbm(q-vec2(0.,e)))*.55*(1.-smoothstep(40.,260.,far));
 vec3 toEye=normalize((vec4(vViewPosition,0.)*viewMatrix).xyz);
 g-=toEye.xz*.17*smoothstep(30.,500.,far);
 normal=normalize((viewMatrix*vec4(normalize(vec3(-g.x,1.,-g.y)),0.)).xyz);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor=mix(roughness,.34,smoothstep(120.,1500.,length(vViewPosition)));',
      )
  }
  const g = new T.PlaneGeometry(12000, 12000)
  g.rotateX(-Math.PI / 2)
  const mesh = new T.Mesh(g, m)
  mesh.position.y = sea
  return { mesh, time }
}
// A clump of dry coastal grass, blades bending outward.
function clump(rnd, blades, tall) {
  const pos = [],
    nor = [],
    col = [],
    idx = []
  for (let b = 0; b < blades; b++) {
    const a = rnd() * 6.283,
      r = rnd() * 0.13,
      h = tall * (0.45 + 0.65 * rnd()),
      lean = 0.12 + rnd() * 0.5,
      w = 0.009 + rnd() * 0.008
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      dx = Math.cos(a),
      dz = Math.sin(a),
      n = pos.length / 3
    for (let k = 0; k < 3; k++) {
      const t = k / 2,
        o = lean * h * t * t,
        y = h * t * (1 - 0.22 * lean * t),
        q = w * (1 - t * 0.92)
      pos.push(x + dx * o - dz * q, y, z + dz * o + dx * q, x + dx * o + dz * q, y, z + dz * o - dx * q)
      for (let s = 0; s < 2; s++) {
        nor.push(dx * 0.35, 0.93, dz * 0.35)
        const c = 0.3 + 0.75 * t
        col.push(c, c, c)
      }
      if (k < 2)
        idx.push(n + k * 2, n + k * 2 + 1, n + k * 2 + 2, n + k * 2 + 1, n + k * 2 + 3, n + k * 2 + 2)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}
// A rounded coastal bush: leaves on a lumpy dome, darker towards the middle.
function shrub(rnd, leaves, big = 1) {
  const pos = [],
    nor = [],
    col = [],
    idx = []
  const lumps = Array.from({ length: 9 }, () => [
    rnd() * 6.283,
    0.1 + rnd() * 0.3,
    0.16 + rnd() * 0.22,
    0.24 + rnd() * 0.16,
  ])
  for (let b = 0; b < leaves; b++) {
    const l = lumps[b % lumps.length],
      t = rnd() * 6.283,
      y = rnd() * 1.25 - 0.25,
      r = Math.sqrt(Math.max(0, 1 - y * y))
    const n = [Math.cos(t) * r, y, Math.sin(t) * r],
      depth = 0.72 + 0.28 * Math.sqrt(rnd())
    const c = [
      Math.cos(l[0]) * l[1] + n[0] * l[3] * depth,
      l[2] + n[1] * l[3] * depth,
      Math.sin(l[0]) * l[1] + n[2] * l[3] * depth,
    ]
    if (c[1] < 0) continue
    const d = [n[0] + rnd() - 0.5, n[1] * 0.6 + 0.35 + (rnd() - 0.5) * 0.8, n[2] + rnd() - 0.5],
      k = 1 / Math.hypot(...d),
      len = (0.035 + rnd() * 0.035) * big,
      w = len * 0.24
    const s = [d[2] * k + 0.001, (rnd() - 0.5) * 0.6, -d[0] * k],
      ks = w / Math.hypot(...s),
      m = pos.length / 3
    pos.push(
      ...c,
      c[0] + d[0] * k * len * 0.5 + s[0] * ks,
      c[1] + d[1] * k * len * 0.5 + s[1] * ks,
      c[2] + d[2] * k * len * 0.5 + s[2] * ks,
      c[0] + d[0] * k * len * 0.5 - s[0] * ks,
      c[1] + d[1] * k * len * 0.5 - s[1] * ks,
      c[2] + d[2] * k * len * 0.5 - s[2] * ks,
      c[0] + d[0] * k * len,
      c[1] + d[1] * k * len,
      c[2] + d[2] * k * len,
    )
    const g = (0.28 + 0.72 * Math.min(1, c[1] / 0.55)) * (0.45 + 0.55 * depth) * (0.75 + rnd() * 0.4)
    const o = [c[0] * 1.1, c[1] * 1.2 + 0.1, c[2] * 1.1],
      q = 1 / Math.hypot(...o)
    for (let i = 0; i < 4; i++) {
      nor.push(o[0] * q, o[1] * q, o[2] * q)
      col.push(g, g, g)
    }
    idx.push(m, m + 1, m + 2, m + 1, m + 3, m + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}
export async function world(scene, load, fine = true) {
  const [bush, plant, stone] = await Promise.all(
    ['bush', 'plant', 'rock'].map((n) => load(`./assets/${n}.glb`)),
  )
  const parts = (g, name) => {
    const l = []
    g.scene.updateMatrixWorld(true)
    g.scene.traverse((m) => {
      if (m.isMesh && m.name.startsWith(name)) {
        const k = m.geometry.clone().applyMatrix4(m.matrixWorld)
        k.computeBoundingBox()
        const b = k.boundingBox
        k.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2)
        l.push([k, m.material])
      }
    })
    return l
  }
  const kinds = {
    bush: parts(bush, 'shrub'),
    plant: parts(plant, 'shrub'),
    rock: parts(stone, 'nam'),
  }
  for (const [, m] of [...kinds.bush, ...kinds.plant]) {
    m.alphaTest = 0.4
    m.transparent = false
    m.side = T.DoubleSide
    m.envMapIntensity = 0.7
  }
  const rnd = random(7)
  const grassMat = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    envMapIntensity: 0.8,
    side: T.DoubleSide,
  })
  const tufts = [clump(rnd, 20, 0.34), clump(rnd, 16, 0.55), clump(rnd, 26, 0.2)]
  // Close bushes have every leaf; far ones trade leaves for larger ones.
  const shrubs = [
    [shrub(random(3), 700, 1.25), shrub(random(3), 110, 2.7)],
    [shrub(random(4), 800, 1.2), shrub(random(4), 110, 2.7)],
  ]
  const land = earth(),
    tar = asphalt()
  const steel = new T.MeshStandardMaterial({
    color: 0x8b8f92,
    roughness: 0.42,
    metalness: 0.9,
    side: T.DoubleSide,
  })
  const sets = []
  for (let i = 0; i < count; i++)
    sets.push({
      near: [terrain(0, i, !fine), terrain(1, i, !fine)],
      far: [terrain(0, i, true), terrain(1, i, true)],
      road: ribbon(i, -half, half, 0, 5, 2),
      rail: rail(i),
    })
  // Streamed ground, road and barrier.
  const slots = []
  for (let k = -4; k < 30; k++) {
    const g = new T.Group(),
      l = new T.Mesh(undefined, land),
      r = new T.Mesh(undefined, land),
      t = new T.Mesh(undefined, tar),
      b = new T.Mesh(undefined, steel)
    for (const m of [l, r, t, b]) {
      m.receiveShadow = true
      g.add(m)
    }
    l.castShadow = r.castShadow = b.castShadow = true
    scene.add(g)
    slots.push({ k, g, l, r, t, b, at: null })
  }
  // Plants and stones: one group per segment, moved to whichever lap is in view.
  const M = new T.Matrix4(),
    Q = new T.Quaternion(),
    S = new T.Vector3(),
    V = new T.Vector3(),
    E = new T.Euler(),
    C = new T.Color(),
    p = []
  const patches = []
  for (let i = 0; i < count; i++) {
    const g = new T.Group(),
      near = new T.Group()
    g.add(near)
    const scatter = (geo, mat, n, pick, tint, into = g) => {
      const m = new T.InstancedMesh(geo, mat, n)
      let used = 0
      for (let k = 0; k < n * 4 && used < n; k++) {
        const z = (i + rnd()) * span,
          o = pick(z)
        if (!o) continue
        ground(o.side, o.u, z, p)
        if (o.dry && p[1] < sea + 2) continue
        const s = o.size
        M.compose(
          V.set(p[0], p[1] - s * (o.sink || 0), p[2]),
          Q.setFromEuler(E.set((rnd() - 0.5) * (o.tilt || 0), rnd() * 6.283, (rnd() - 0.5) * (o.tilt || 0))),
          S.setScalar(s),
        )
        m.setMatrixAt(used, M)
        if (tint) m.setColorAt(used, tint())
        used++
      }
      m.count = used
      m.castShadow = m.receiveShadow = true
      m.computeBoundingSphere()
      if (geo.attributes.color && into === near) m.castShadow = false
      into.add(m)
    }
    const many = fine ? 1 : 0.22
    const dry = () => C.setHSL(0.105 + rnd() * 0.05, 0.42 + rnd() * 0.14, 0.22 + rnd() * 0.14)
    const sage = () => C.setHSL(0.13 + rnd() * 0.09, 0.3 + rnd() * 0.18, 0.14 + rnd() * 0.12)
    tufts.forEach((t, k) => {
      scatter(
        t,
        grassMat,
        (820 * many) | 0,
        () => ({ side: 0, u: 1.15 + rnd() ** 1.4 * 3.4, size: 0.75 + rnd() * 0.8, dry: 1, tilt: 0.3 }),
        dry,
        near,
      )
      scatter(
        t,
        grassMat,
        (520 * many) | 0,
        () => {
          const u = 1.55 + rnd() * 1.6
          return { side: 1, u, size: 0.7 + rnd() * 0.7, tilt: 0.3 }
        },
        dry,
        near,
      )
      scatter(
        t,
        grassMat,
        (300 * many) | 0,
        () => ({ side: 1, u: 5.6 + rnd() * 1.5, size: 1 + rnd(), tilt: 0.3 }),
        dry,
        near,
      )
    })
    shrubs.forEach(([rich, plain]) => {
      const a = plain
      scatter(
        a,
        grassMat,
        fine ? 75 : 40,
        () => ({ side: 1, u: 5.75 + rnd() ** 1.5 * 2.6, size: 1 + rnd() ** 2 * 1.9, sink: 0.05 }),
        sage,
      )
      scatter(
        a,
        grassMat,
        fine ? 46 : 20,
        () => ({ side: 0, u: 2.5 + rnd() * 3.2, size: 0.6 + rnd() ** 2 * 1.4, sink: 0.05, dry: 1 }),
        sage,
      )
      scatter(
        a,
        grassMat,
        12,
        () => ({ side: 1, u: 1.9 + rnd() * 1.3, size: 0.4 + rnd() * 0.7, sink: 0.05 }),
        sage,
      )
      for (const m of g.children) if (m.geometry === plain) m.userData.lod = [rich, plain]
    })
    kinds.bush.forEach(([a, b]) => {
      scatter(
        a,
        b,
        5,
        (z) => ({ side: 0, u: 2.6 + rnd() * 2.5, size: 0.45 + rnd() * 0.75, sink: 0.06, dry: 1 }),
        null,
        near,
      )
      scatter(
        a,
        b,
        8,
        () => ({ side: 1, u: 5.7 + rnd() * 1.6, size: 0.7 + rnd() * 1.1, sink: 0.06 }),
        null,
        near,
      )
    })
    kinds.plant.forEach(([a, b]) => {
      scatter(
        a,
        b,
        fine ? 40 : 12,
        () => ({ side: 0, u: 1.6 + rnd() * 2.4, size: 0.8 + rnd() * 1.2, dry: 1 }),
        null,
        near,
      )
      scatter(
        a,
        b,
        fine ? 40 : 12,
        () => ({ side: 1, u: 1.7 + rnd() * 1.4, size: 0.7 + rnd() * 1.1 }),
        null,
        near,
      )
    })
    kinds.rock.forEach(([a, b]) => {
      const w = a.boundingBox.max.x - a.boundingBox.min.x
      scatter(
        a,
        b,
        fine ? 26 : 12,
        () => ({ side: 1, u: 1.75 + rnd() * 1.1, size: (0.16 + rnd() ** 3 * 1.1) / w, sink: 0.05, tilt: 1 }),
        null,
        near,
      )
      scatter(
        a,
        b,
        fine ? 20 : 9,
        () => ({ side: 0, u: 1.6 + rnd() * 3, size: (0.2 + rnd() ** 3 * 1.6) / w, sink: 0.08, tilt: 1 }),
        null,
        near,
      )
      scatter(a, b, 14, () => ({
        side: 0,
        u: 7 + rnd() * 1.8,
        size: (2 + rnd() ** 2 * 6) / w,
        sink: 0.1,
        tilt: 2,
      }))
    })
    scene.add(g)
    patches.push({ g, near, bushes: g.children.filter((m) => m.userData.lod) })
  }
  const ocean = water()
  scene.add(ocean.mesh)
  return {
    // `way` is 1 while the view faces along the road and -1 when it looks back.
    update(z, dt = 0, way = 1) {
      ocean.time.value += dt
      ocean.mesh.position.x = 0
      ocean.mesh.position.z = Math.round(z / 50) * 50
      const here = Math.floor(z / span)
      for (const s of slots) {
        const n = here - s.k * way,
          i = mod(n, count),
          set = sets[i],
          fineNow = Math.abs(s.k) < 4
        const key = n + (fineNow ? 0.5 : 0)
        if (s.at === key) continue
        s.at = key
        s.l.geometry = (fineNow ? set.near : set.far)[0]
        s.r.geometry = (fineNow ? set.near : set.far)[1]
        s.t.geometry = set.road
        s.b.geometry = set.rail
        s.g.position.z = (n - i) * span
        s.b.visible = s.k < 9
      }
      patches.forEach((q, i) => {
        let n = here + mod(i - here, count)
        if (way > 0 ? n - here > 1 : n - here > count - 2) n -= count
        const ahead = (here - n) * way
        q.g.position.z = (n - i) * span
        q.g.visible = ahead < 9
        q.near.visible = ahead < (fine ? 3 : 2)
        for (const m of q.g.children) m.castShadow = fine && ahead >= 0 && ahead < 2
        for (const m of q.bushes) m.geometry = m.userData.lod[fine && (ahead === 0 || ahead === 1) ? 0 : 1]
      })
    },
  }
}
