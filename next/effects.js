import * as T from 'three'

// Black tyre marks: a ring of quads laid behind each sliding wheel.
export function marks(scene, size = 1400) {
  const pos = new Float32Array(size * 12),
    ink = new Float32Array(size * 16),
    idx = []
  for (let i = 0; i < size; i++) idx.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4 + 1, i * 4 + 2, i * 4 + 3)
  const geo = new T.BufferGeometry(),
    P = new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage),
    A = new T.BufferAttribute(ink, 4).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', P)
  geo.setAttribute('color', A)
  geo.setIndex(idx)
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0x050505,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      side: T.DoubleSide,
    }),
  )
  mesh.frustumCulled = false
  scene.add(mesh)
  const last = []
  let head = 0
  return {
    // Wheel i touches the road at p; (rx, rz) points across the tyre.
    lay(i, p, rx, rz, dark) {
      const w = 0.13,
        now = {
          l: [p.x - rx * w, p.y, p.z - rz * w],
          r: [p.x + rx * w, p.y, p.z + rz * w],
          dark,
          at: p.clone(),
        }
      const was = last[i]
      if (dark <= 0.02) return (last[i] = null)
      if (!was) return (last[i] = { ...now, dark: 0 })
      if (was.at.distanceToSquared(p) < 0.05) return
      if (was.at.distanceToSquared(p) < 16) {
        pos.set([...was.l, ...was.r, ...now.l, ...now.r], head * 12)
        for (const [k, a] of [was.dark, was.dark, dark, dark].entries())
          ink.set([1, 1, 1, a], head * 16 + k * 4)
        P.addUpdateRange(head * 12, 12)
        A.addUpdateRange(head * 16, 16)
        P.needsUpdate = A.needsUpdate = true
        head = (head + 1) % size
      }
      last[i] = now
    },
    clear() {
      pos.fill(0)
      P.clearUpdateRanges()
      P.needsUpdate = true
      last.length = 0
    },
  }
}

// Soft puffs of tyre smoke and gravel dust that drift, grow and thin out.
export function smoke(scene, sun, count = 150) {
  const at = new Float32Array(count * 3),
    look = new Float32Array(count * 4)
  const puffs = Array.from({ length: count }, () => ({ life: 0 }))
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(at, 3).setUsage(T.DynamicDrawUsage))
  geo.setAttribute('look', new T.BufferAttribute(look, 4).setUsage(T.DynamicDrawUsage))
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { scale: { value: 1 }, sun: { value: new T.Vector2(1, 0) } },
    vertexShader: `attribute vec4 look; varying vec4 K; varying float N; uniform float scale;
 void main(){K=look; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; N=smoothstep(.8,5.5,-m.z); gl_PointSize=min(700.,look.x*scale/max(.4,-m.z)); if(look.y<=0.)gl_Position=vec4(2.,2.,2.,1.);}`,
    fragmentShader: `varying vec4 K; varying float N; uniform vec2 sun;
 float h(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
 void main(){vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float a=K.z*6.28; vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
  float c=n(q*2.2+K.z*40.)*.6+n(q*5.+K.z*70.)*.4; float r=length(p);
  float d=smoothstep(1.,.15,r+.55*(c-.5)); 
  float lit=.55+.45*dot(p,sun)*r+.35*(c-.5);
  vec3 grey=mix(vec3(.42,.45,.52),vec3(1.25,1.02,.78),clamp(lit,0.,1.)); vec3 dust=grey*vec3(.72,.5,.32);
  gl_FragColor=vec4(mix(grey,dust,K.w),d*K.y*N);}`,
  })
  const points = new T.Points(geo, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  scene.add(points)
  let next = 0
  const dir = new T.Vector3()
  return {
    puff(p, vx, vz, dense, dust) {
      const o = puffs[next]
      next = (next + 1) % count
      Object.assign(o, { x: p.x, y: p.y + 0.12, z: p.z, life: 1, dust, dense, seed: Math.random() })
      o.vx = vx * 0.22 + (Math.random() - 0.5) * 1.6
      o.vz = vz * 0.22 + (Math.random() - 0.5) * 1.6
      o.vy = 0.5 + Math.random() * 0.7
      o.span = (dust ? 0.9 : 1.3) + Math.random() * 0.8
    },
    shift(dz) {
      for (const o of puffs) if (o.life > 0) o.z += dz
    },
    update(dt, camera, pixels) {
      mat.uniforms.scale.value = pixels / Math.tan((camera.fov * Math.PI) / 360) / 2
      dir.copy(sun).transformDirection(camera.matrixWorldInverse)
      mat.uniforms.sun.value.set(dir.x, dir.y).normalize()
      puffs.forEach((o, i) => {
        if (o.life > 0) {
          o.life -= dt / o.span
          const slow = Math.exp(-1.7 * dt)
          o.vx *= slow
          o.vz *= slow
          o.x += o.vx * dt
          o.y += o.vy * dt
          o.z += o.vz * dt
          at.set([o.x, o.y, o.z], i * 3)
        }
        const age = 1 - Math.max(0, o.life || 0)
        look.set(
          [
            0.5 + Math.sqrt(age) * (o.dust ? 1.9 : 2.6),
            o.life > 0 ? o.dense * Math.min(1, age * 9) * o.life ** 1.4 : 0,
            o.seed || 0,
            o.dust || 0,
          ],
          i * 4,
        )
      })
      geo.attributes.position.needsUpdate = geo.attributes.look.needsUpdate = true
    },
  }
}
