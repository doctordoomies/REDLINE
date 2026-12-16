import * as T from './three.js'
import { mergeGeometries } from './utils.js'

const families = ['sprint', 'estate', 'shuttle']
const paints = [
  0xe3eeff, 0x2384d9, 0xe22a42, 0x23abaf, 0x65418e, 0xddddef, 0xf68a24,
  0x193566,
]
const types = [0, 1, 0, 2, 0, 1, 0, 2]
// One draw per car, including animated wheels and rear lighting. The surface
// attribute tags whole triangles so glass, paint and lenses share a buffer.
const BODY = 0,
  CAB = 1,
  TRIM = 2,
  METAL = 3,
  TIRE = 4,
  RIM = 5,
  TAIL = 6,
  PLATE = 7,
  STOP = 8,
  HEAD = 9,
  REFLECTOR = 10

function geometry(part, type, low) {
  const pieces = [],
    name = families[type]
  function put(g, tag, x = 0, y = 0, z = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    g.translate(x, y, z)
    g.setAttribute(
      'surface',
      new T.BufferAttribute(
        new Uint8Array(g.attributes.position.count).fill(tag),
        1,
      ),
    )
    pieces.push(g)
  }
  function box(tag, x, y, z, w, h, d, tilt = 0) {
    put(new T.BoxGeometry(w, h, d).rotateX(tilt), tag, x, y, z)
  }
  function lens(tag, x, y, z, w, h) {
    put(new T.PlaneGeometry(w, h), tag, x, y, z)
  }
  put(part(name + (low ? 'Low' : '')), BODY)
  put(part(name + 'Cab' + (low ? 'Low' : '')), CAB)
  const gt = type === 0,
    wagon = type === 1
  const lightY = [0.686, 0.839, 1.207][type]
  if (gt || wagon) {
    lens(TAIL, 0, lightY, 2.36, 1.727, gt ? 0.254 : 0.212)
  } else {
    for (const s of [-1, 1]) lens(TAIL, s * 0.761, lightY, 2.356, 0.155, 1.06)
  }
  lens(PLATE, 0, wagon ? 0.594 : 0.46, 2.364, 0.482, 0.149)
  const stopY = [1.249, 1.481, 1.814][type],
    stopZ = [0.944, 2.038, 2.299][type]
  lens(STOP, 0, stopY, stopZ, 0.591, 0.057)
  box(TRIM, 0, 0.237, 2.296, 1.715, 0.169, 0.155)
  if (gt) {
    box(TRIM, 0, 1.035, 2.152, 1.861, 0.052, 0.219, -0.06)
    for (const s of [-1, 1])
      box(TRIM, 0.561 * s, 0.943, 2.132, 0.064, 0.196, 0.109, -0.24)
  } else if (wagon) {
    box(BODY, 0, 1.559, 1.94, 1.53, 0.075, 0.368, 0.067)
  }
  for (const s of [-1, 1]) {
    for (const z of [-1.48, 1.48]) {
      const y = 0.36
      const disk = (r, len, steps) =>
        new T.CylinderGeometry(r, r, len, steps).rotateZ(Math.PI / 2)
      put(disk(0.36, 0.254, low ? 8 : 22), TIRE, s * 0.858, y, z)
      if (low) continue
      put(disk(0.258, 0.028, 20), TRIM, s * 0.988, y, z)
      put(
        new T.RingGeometry(0.226, 0.249, 24).rotateY((s * Math.PI) / 2),
        METAL,
        s * 1.005,
        y,
        z,
      )
      put(disk(0.058, 0.041, 12), METAL, s * 0.993, y, z)
      for (let k = 0; k < 6; k++) {
        const spoke = new T.BoxGeometry(0.017, 0.19, 0.038)
          .rotateX(0.182 * s)
          .translate(0, 0.133, 0)
          .rotateX((k * Math.PI) / 3)
        put(spoke, RIM, s * 1.006, y, z)
      }
    }
    if (low) continue
    const belt = gt ? 0.88 : wagon ? 0.964 : 1.036
    box(TRIM, s * 0.951, 0.177, 0, 0.072, 0.103, 2.173)
    box(TRIM, s * 0.95, belt + 0.084, gt ? -0.666 : -0.816, 0.23, 0.046, 0.08)
    box(
      BODY,
      s * 1.043,
      belt + 0.136,
      gt ? -0.647 : -0.796,
      0.208,
      0.108,
      0.166,
    )
    box(TRIM, s * 1.044, belt + 0.129, gt ? -0.556 : -0.707, 0.18, 0.074, 0.034)
    for (const dz of gt ? [0.326] : [0.061, 1.012])
      box(METAL, s * 0.94, belt - 0.13, dz, 0.035, 0.031, 0.167)
    box(HEAD, s * 0.579, gt ? 0.475 : 0.589, -2.346, 0.431, 0.096, 0.031)
    box(REFLECTOR, s * 0.754, 0.341, 2.351, 0.203, 0.033, 0.03)
    if (!wagon && !gt) {
      box(TRIM, s * 0.946, 1.007, 0.944, 0.039, 0.044, 2.18)
      box(TRIM, s * 0.57, 1.974, 0.536, 0.052, 0.052, 2.766)
      box(TRIM, s * 0.58, 1.318, 2.288, 0.164, 0.029, 0.039)
    } else {
      const exhaust = new T.CylinderGeometry(
        0.078,
        0.078,
        0.132,
        14,
        1,
        true,
      ).rotateX(Math.PI / 2)
      put(exhaust, METAL, s * 0.591, 0.224, 2.371)
      put(new T.RingGeometry(0.062, 0.078, 14), METAL, s * 0.591, 0.224, 2.437)
      put(new T.CircleGeometry(0.063, 14), TIRE, s * 0.591, 0.224, 2.436)
      if (wagon) box(METAL, s * 0.588, 1.602, 0.647, 0.042, 0.044, 2.018)
    }
  }
  if (!low) {
    box(TRIM, 0, wagon ? 0.594 : 0.46, 2.346, 0.536, 0.203, 0.028)
    box(METAL, 0, gt ? 0.853 : wagon ? 0.707 : 0.904, 2.35, 0.107, 0.043, 0.024)
    if (!gt && !wagon) box(TRIM, 0, 1.413, 2.287, 0.022, 0.844, 0.014)
    for (let i = -2; i <= 2; i++)
      box(TRIM, 0.16 * i, 0.157, 2.315, 0.021, 0.095, 0.153)
  }
  const mesh = mergeGeometries(pieces)
  mesh.computeBoundingSphere()
  return mesh
}

const vertexShader = `
 attribute float surface;
 varying vec3 local, N, viewDir;
 varying float tag, fogDepth;
 uniform vec2 wheel;
 void main(){
   vec3 p=position,n=normal;
   if (surface==5.) {
     vec2 pivot=vec2(.36,sign(p.z)*1.48);
     mat2 rot=mat2(wheel.x,wheel.y,-wheel.y,wheel.x);
     p.yz=pivot+rot*(p.yz-pivot);
     n.yz=rot*n.yz;
   }
   local=p;
   tag=surface;
   N=mat3(modelMatrix)*n;
   vec4 world=modelMatrix*vec4(p,1.);
   viewDir=cameraPosition-world.xyz;
   vec4 mv=viewMatrix*world;
   fogDepth=-mv.z;
   gl_Position=projectionMatrix*mv;
 }`

const fragmentShader = `
 varying vec3 local,N,viewDir;
 varying float tag,fogDepth;
 uniform vec3 paint, fogColor;
 uniform float kind,day,night,braking,turn,travel,fogDensity;
 // Smooth out subpixel LED outlines at a distance.
 float line(float distanceToLine,float width) {
   float aa=clamp(fwidth(distanceToLine)*.55,.002,.035);
   return 1.-smoothstep(width-aa,width+aa,abs(distanceToLine));
 }
 vec3 rear(vec3 p) {
   float x=abs(p.x), farLight=smoothstep(15.,70.,fogDepth);
   vec3 dark=vec3(.009,.004,.015);
   float mask,blink;
   if(kind<.5){
     vec2 q=vec2(abs(x-.577)-.126,p.y-.699);
     float r=length(q);
     mask=line(r-.078,.021+farLight*.032)+(.12+.37*braking)*line(r,.085);
     blink=line(x-.577,.217)*line(p.y-.594,.018+farLight*.019);
   } else if(kind<1.5){
     float stepUp=smoothstep(.37,.6,x);
     mask=line(p.y-.821-.065*stepUp,.019+.017*stepUp+.028*farLight+.011*braking);
     mask=max(mask,line(x-.8,.031)*line(p.y-.845,.063));
     blink=line(x-.61,.169)*line(p.y-.782,.023+farLight*.021);
   } else {
     mask=line(x-.777,.034+farLight*.025)*line(p.y-1.254,.435);
     mask=max(mask,line(x-.742,.044)*line(abs(p.y-1.252)-.405,.03));
     blink=line(p.y-.973,.085);
   }
   vec3 red=mix(vec3(.92,.008,.024),vec3(1.6,.022,.042),braking);
   vec3 c=dark+red*mask*(.84+night*.28+braking*.83);
   if(turn*p.x>0.) c=mix(c,vec3(1.8,.63,.002),blink);
   return c;
 }
 // Paint the roof and pillars directly on the loft, without overlapping panels.
 float windows(vec3 p){
   float x=abs(p.x),z=p.z,y=p.y;
   if(kind<.5){
     float rear=step(.78,z)*step(.68-.078*(z-1.),x);
     return max(rear,max(step(1.294,y)*step(-.32,z)*step(z,.702),step(.71,x)*line(z-.479,.047)));
   }
   if(kind<1.5){
     return max(step(1.521,y),step(.68,x)*max(line(z-.192,.05),max(line(z-1.34,.047),step(1.81,z))));
   }
   float post=max(line(z+.041,.057),line(z-1.26,.043));
   float sides=step(.75,x)*max(post,step(1.981,z));
   return max(max(step(1.776,y),1.-step(1.217,y)),max(sides,step(2.13,z)*max(step(.652,x),line(x,.039))));
 }
 void main(){
   vec3 p=local, n=normalize(N), v=normalize(viewDir), r=reflect(-v,n);
   float id=floor(tag+.5);
   vec3 c=vec3(.009,.008,.017);
   if(id<1.5){
     float glass=id>.5?1.-windows(p):0.;
     float f=pow(1.-clamp(dot(n,v),0.,1.),3.);
     float sky=smoothstep(-.13,.17,r.y);
     vec3 light=mix(vec3(1.,.45,.27),vec3(.55,.78,1.),day);
     light=mix(light,vec3(.19,.35,.85),night);
     vec3 base=paint;
     if(kind>1.5){
       float stripe=p.y+.11*sin(1.7*p.z);
       base=mix(base,vec3(.87,.86,.78),step(1.044,p.y));
       base=mix(base,vec3(1.,.58,.087),step(.89,abs(p.x))*line(stripe-.77,.044));
     }
     float diffuse=.61+.29*n.z+.51*n.y+.24*n.x;
     c=mix(base*max(.2,diffuse)*(1.-.41*night),vec3(.009,.014,.041),glass);
     float band=smoothstep(.16,.93,r.y);
     c+=sky*mix(light,vec3(.11,.17,.46),band*.83)*(.063+.27*glass+.48*f);
     // The sky and moving lane lights sweep over the curved rear glass.
     float arc=r.x*.67+r.y+.044*sin(12.*r.x)-.74;
     c+=glass*light*(1.-smoothstep(.01,.115,abs(arc)))*.23;
     c+=glass*vec3(.094,.12,.17)*smoothstep(.93,1.,cos(travel*.197+r.x*6.+r.y*4.));
     float streak=1.-smoothstep(.002,.068,abs(r.y+.22*r.x-.26));
     c+=light*streak*(.275+glass*.17);
     c+=vec3(.93,.4,.68)*pow(max(0.,cos(travel*.197-p.z*.36+r.x*5.)),10.)*sky*(.053+.19*night);
     c*=.49+.51*smoothstep(.13,.66,p.y);
   }else if(id==3. || id==5.) c=vec3(.38,.397,.49)*(.88+.48*n.y);
   else if(id==4.) c=vec3(.003,.0025,.007);
   else if(id==6.) c=rear(p);
   else if(id==7.){
     float y=p.y-(kind==1.?.594:.46);
     float ink=step(.053,abs(y))+step(.2,abs(p.x));
     float cell=abs(fract(p.x*17.+.5)-.5);
     float glyph=step(.17,cell)*step(cell,.36)+step(.021,abs(y))*step(cell,.31);
     ink+=glyph*line(y,.031)*line(p.x,.15);
     c=mix(vec3(.82,.762,.618),vec3(.035,.027,.057),clamp(ink,0.,1.));
   }
   else if(id==8.) c=mix(vec3(.093,.004,.007),vec3(1.6,.029,.04),braking);
   else if(id==9.) c=vec3(.8,.888,1.);
   else if(id==10.) c=vec3(.57,.004,.024);
   float fog=1.-exp(-fogDensity*fogDensity*fogDepth*fogDepth);
   gl_FragColor=vec4(mix(c,fogColor,fog),1.);
   #include <colorspace_fragment>
 }`

export function makeFleet(part, fog) {
  const library = families.map((_, i) => [
    geometry(part, i, false),
    geometry(part, i, true),
  ])
  const traffic = Array.from({ length: 16 }, (_, i) => {
    const type = types[i % types.length]
    const uniforms = {
      paint: { value: new T.Color(paints[i % paints.length]) },
      kind: { value: type },
      day: { value: 0 },
      night: { value: 0 },
      travel: { value: 0 },
      braking: { value: 0 },
      turn: { value: 0 },
      fogColor: { value: fog.color },
      fogDensity: { value: fog.density },
      wheel: { value: new T.Vector2(1, 0) },
    }
    const m = new T.Mesh(
      library[type][1],
      new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms }),
    )
    return { m, detail: library[type], spin: 0 }
  })
  function update(a, d, day, night, time) {
    const mesh = a.m
    mesh.visible = a.z < 218 && a.z > -5.7
    if (!mesh.visible) return
    // Use hysteresis so matching the speed of a distant car can't flicker its trim.
    if (a.z < 50) mesh.geometry = a.detail[0]
    else if (a.z > 56) mesh.geometry = a.detail[1]
    const u = mesh.material.uniforms
    u.night.value = night
    u.day.value = day
    u.travel.value = d + a.z
    u.fogDensity.value = fog.density
    u.wheel.value.set(Math.cos(a.spin), Math.sin(a.spin))
    u.braking.value = Number(a.braking)
    u.turn.value = a.z < 140 && (time * 2.8) % 1 < 0.61 ? a.signal : 0
  }
  return { traffic, update, ghostGeometry: library[0][1] }
}
