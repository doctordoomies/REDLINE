import * as T from './three.js'
import { mergeGeometries } from './utils.js'
import {
  sculptM4,
  band,
  top,
  plate,
  mirrored,
  sideAt,
  rearAt,
  girth,
} from './m4.js?v=1'

// A swept body with independent wheel openings and continuous normals.
function loft(rows, profile, panels) {
  const vertices = [],
    faces = []
  // Use the same subdivision at each longitudinal station. Keeping the
  // boundary samples exact allows the hood and boot to move independently.
  const steps = panels ? 5 : 4
  let count
  rows.forEach((row, r) => {
    const side = profile(...row)
    const knots = [...side.map(([x, y]) => [-x, y]), ...side.slice().reverse()]
    const ring = []
    const spline = new T.CatmullRomCurve3(
      knots.map(([x, y]) => new T.Vector3(x, y, 0)),
    )
    const last = knots.length - 1
    for (let k = 0; k <= last * steps; k++) {
      const point = spline.getPoint(k / (last * steps))
      const x = Math.abs(point.x)
      if (panels && k >= 8 * steps && k <= 13 * steps && row[0] <= -1.2) {
        // Two pressed hood ridges flank a broad central power dome.
        const z = row[0],
          u = (z + 2.28) / 1.08
        const d = x - (0.33 + 0.2 * u)
        point.y +=
          Math.sin(Math.PI * u) ** 2 *
          (0.037 * Math.exp(-((x / 0.34) ** 4)) +
            0.036 * Math.exp(-((d / 0.049) ** 2)) -
            0.016 * Math.exp(-(((d - 0.074) / 0.057) ** 2)))
      }
      ring.push([point.x, point.y])
    }
    count = ring.length
    const start = r * count
    ring.forEach(([x, y], i) => {
      vertices.push(x, y, row[0])
      if (r) {
        const a = start + i,
          b = start + ((i + 1) % count)
        const strip = [a - count, b, b - count, a - count, a, b]
        faces.push(...strip)
        if (panels) {
          const top = i >= 8 * steps && i < 13 * steps
          const key =
            top && row[0] <= -1.2
              ? 'hood'
              : top && row[0] > 1.72
                ? 'deck'
                : 'fixed'
          panels[key].push(...strip)
        }
      }
    })
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setIndex(faces)
  g.computeVertexNormals()
  // Split after smoothing, so both sides keep matching reflections at the seams.
  if (panels) {
    for (const name of ['hood', 'deck']) {
      g.setIndex(panels[name])
      panels[name] = g.toNonIndexed()
    }
    g.setIndex(panels.fixed)
  }
  // Separate end caps keep the crease along the trunk edge.
  const ends = []
  for (const r of [0, rows.length - 1]) {
    const o = r * count
    for (let i = 1; i < count - 1; i++) {
      for (const j of r ? [0, i + 1, i] : [0, i, i + 1])
        ends.push(...vertices.slice((o + j) * 3, (o + j) * 3 + 3))
    }
  }
  const caps = new T.BufferGeometry()
  caps.setAttribute('position', new T.Float32BufferAttribute(ends, 3))
  caps.computeVertexNormals()
  return mergeGeometries([g.toNonIndexed(), caps])
}
function swatch(color, roughness = 0.46, metalness = 0.18) {
  return new T.MeshStandardMaterial({ color, metalness, roughness })
}
// An inexpensive moving environment reflection, also used on the glass.
// A horizon, strip lights and a broad softbox stand in for a cube capture.
function enamel(color, glass = false, weave = false) {
  return new T.ShaderMaterial({
    defines: weave ? { CARBON: 1 } : {},
    uniforms: {
      workshopMap: { value: null },
      base: { value: new T.Color(color) },
      prior: { value: new T.Color(color) },
      sweep: { value: 4 },
      glass: { value: glass ? 1 : 0 },
      travel: { value: 0 },
      night: { value: 0 },
      daylight: { value: 0 },
      studio: { value: 1 },
    },
    vertexShader: `
 varying vec3 P,N;
 varying float station;
 #ifdef CARBON
 varying vec2 fabric;
 #endif
 void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  #ifdef CARBON
  fabric=vec2(position.x+position.z,position.x-position.z)*47.;
  #endif
  station=position.z; P=world.xyz; N=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*world;
 }`,
    fragmentShader: `
 varying vec3 P,N;
 varying float station;
 #ifdef CARBON
 varying vec2 fabric;
 #endif
 uniform samplerCube workshopMap;
 uniform vec3 base,prior;
 uniform float sweep;
 uniform float glass,travel,night,daylight,studio;
 void main(){
   vec3 n=normalize(gl_FrontFacing ? N : -N),v=normalize(cameraPosition-P);
   vec3 R=reflect(-v,n);
   float facing=clamp(dot(v,n),0.,1.);
   float f=pow(1.-facing,5.);
   float y=R.y+.02*sin(R.x*28.+R.z*5.);
   float belt=smoothstep(-.07,.035,y);
   vec3 sky=mix(vec3(1.,.38,.14),vec3(.22,.18,.56),smoothstep(0.,.65,y));
   sky=mix(sky,mix(vec3(.92,.96,1.),vec3(.09,.38,.8),smoothstep(0.,.65,y)),daylight);
   sky=mix(sky,vec3(.08,.13,.39),night);
   vec3 env=mix(vec3(.025,.012,.054),sky,belt);
   // Reflected light cards are evaluated in world space. Street lights
   // follow distance and the studio has fixed overhead strip lights.
   vec3 ray=normalize(R+P*.105);
   vec2 ceiling=ray.xz/max(.08,ray.y);
   float line=abs(fract(ceiling.x*.92+.5)-.5);
   float cards=(1.-smoothstep(.022,.055,line))*smoothstep(.18,.54,ray.y)*(1.-smoothstep(.78,1.5,abs(ceiling.y)));
   float side=abs(ray.y-.21);
   float wall=(1.-smoothstep(.014,.048,side))*smoothstep(.35,.85,abs(ray.x));
   vec3 room=mix(vec3(.014,.013,.024),vec3(.25,.29,.38),smoothstep(-.1,.76,ray.y));
   room+=vec3(1.6,1.83,2.)*(cards+wall);
   float az=atan(ray.x,ray.z);
   float posts=sin(az*17.+travel*.25);
   env*=1.-.72*smoothstep(.25,.92,posts)*(1.-smoothstep(.03,.26,abs(ray.y)));
   if(studio>.5){
     // Box projection keeps the captured walls fixed as the camera orbits.
     vec3 wallHit=(mix(vec3(-6.,-.06,-5.8),vec3(6.,5.,6.),step(vec3(0.),R))-P)
                  / (R+vec3(.000001));
     float t=min(wallHit.x,min(wallHit.y,wallHit.z));
     vec3 probe=P+max(0.,t)*R-vec3(0.,1.,0.);
     vec3 reflected=textureCube(workshopMap,probe,.65).rgb;
     float softbox=1.-smoothstep(.08,.36,abs(ray.y-.56));
     float rim=1.-smoothstep(.012,.055,abs(ray.y+.086));
     env=reflected*.78+room*.58+vec3(.44,.49,.56)*softbox
        +vec3(.38,.36,.32)*rim;
   }
   float arc=abs(R.x*.68+R.y-.73);
   float strip=1.-smoothstep(.0,.07,arc);
   float key=clamp(.65*n.y+.44*n.x-.19*n.z,0.,1.);
   float shine=pow(max(0.,dot(R,normalize(vec3(-.6,.63,-.35)))),24.);
   float light=smoothstep(.87,1.,cos(travel*.4+P.z*.5+R.x*7.+R.z*4.));
   vec3 layer=mix(prior,base,smoothstep(-.15,.15,sweep-station));
   #ifdef CARBON
   // Local-space twill stays attached to the hood as it hinges. Fade
   // sub-pixel patterns at a distance to avoid shimmering at speed.
   vec2 fuv=fract(fabric);
   float ply=mod(floor(fabric.x)-floor(fabric.y),4.);
   float thread=ply<2.?fuv.x:fuv.y;
   float contrast=1.-smoothstep(.23,.85,length(fwidth(fabric)));
   layer*=1.+contrast*((ply<2.?.48:-.32)-.28*cos(thread*6.283));
   #endif
   float ao=.46+.54*smoothstep(.1,.72,P.y);
   // Bounce from the road and sky keeps the shaded flank in colour.
   float diffuse=.2+.45*key+.27*max(n.y,0.)+.12*max(n.z,0.)+.15*abs(n.x);
   vec3 tint=mix(vec3(1.,.87,.79),vec3(.91,.96,1.),daylight);
   tint=mix(tint,vec3(.46,.54,.86),night);
   tint=mix(tint,vec3(.95,.96,1.),studio);
   vec3 coat=layer*diffuse*tint*ao;
   float fresnel=.044+.91*f;
   // Tinted metallic base below a neutral dielectric clear coat.
   float grazing=pow(1.-facing,2.);
   coat*=.82+.26*facing;
   coat+=layer*(.23*shine+.12*grazing+.09*key*key);
   coat*=mix(vec3(1.),vec3(.86,.90,1.),grazing);
   vec3 result=coat*(1.-fresnel)+env*(fresnel+(.28+.15*grazing)*layer);
   result+=vec3(.8,.91,1.)*(.065*strip+.24*shine+.06*light*belt)*(1.-studio);
   vec3 glint=mix(vec3(1.,.57,.26),vec3(.71,.89,1.),daylight);
   glint=mix(glint,vec3(.38,.47,.98),night);
   float lamp=pow(max(0.,cos(travel*.19635+P.z*.36+R.x*4.)),12.);
   result+=glint*lamp*(.04+.28*night)*max(n.y+.18,0.)*(1.-studio);
   result+=vec3(.32,.018,.006)*night*pow(abs(n.x),5.);
   if(glass>.5) result=vec3(.009,.016,.026)+env*(.095+f*.80+.09*grazing);
   #ifdef CARBON
   result=mix(layer,result,.32);
   #endif
   float seam=abs(sweep-station);
   result+=vec3(.27,.84,1.)*(1.-glass)*(1.-smoothstep(.0,.15,seam))*(.3+.8*(1.-smoothstep(0.,.04,seam)));
   gl_FragColor=vec4(result,glass>.5?min(.985,.57+grazing*.65+.2*night):1.);
   #include <colorspace_fragment>
 }`,
  })
}
export function makeCoupe(part, rimPart) {
  const car = new T.Group(),
    body = new T.Group(),
    wing = new T.Group(),
    wheels = []
  car.add(body)
  function hinge(y, z) {
    const joint = new T.Group(),
      skin = new T.Group()
    joint.position.set(0, y, z)
    skin.position.set(0, -y, -z)
    joint.add(skin)
    body.add(joint)
    return { joint, skin }
  }
  const hood = hinge(0.908, -1.2),
    deck = hinge(1.006, 1.72),
    lip = new T.Group(),
    foil = new T.Group()
  const panels = { hood: [], deck: [], fixed: [] }
  // Two shells share the chassis: the sedan's here, the coupe's in m4.js.
  const shells = { sedan: new T.Group(), coupe: new T.Group() },
    hoods = { sedan: new T.Group(), coupe: new T.Group() },
    decks = { sedan: new T.Group(), coupe: new T.Group() }
  body.add(...Object.values(shells))
  hood.skin.add(...Object.values(hoods))
  deck.skin.add(...Object.values(decks))
  wing.add(foil)
  deck.skin.add(wing, lip)
  let batch = new Map()
  const black = swatch(0x141424, 0.34),
    rubber = swatch(0x0a0910, 0.95, 0),
    silver = swatch(0xd2d4e5, 0.27, 0.44),
    graphite = swatch(0x404053, 0.29, 0.47),
    steel = swatch(0x797989, 0.55, 0.32),
    caliper = swatch(0xff2815, 0.42, 0.12),
    calipers = swatch(0xff2815, 0.42, 0.12),
    disc = swatch(0x797989, 0.55, 0.32),
    carbon = swatch(0x1a1b29, 0.3, 0.3),
    gloss = swatch(0x15151c, 0.2, 0.5),
    gold = swatch(0xffc13b, 0.28, 0.5),
    paint = enamel(0xffb509),
    twill = enamel(0x272938, false, true),
    glass = enamel(0x101226, true)
  glass.transparent = true
  glass.depthWrite = false
  paint.side = T.DoubleSide
  const basic = (c) => new T.MeshBasicMaterial({ color: c })
  const basicBlue = basic(0x147bda)
  const stripe = basic(0xffffff)
  stripe.visible = false
  const red = basic(0xff0b39),
    hot = basic(0xff8a69),
    rear = swatch(0x430415, 0.16, 0.18),
    white = basic(0xdcfaff)
  // Clear lamp covers: nearly invisible face on, reflective at an angle.
  const cover = (color, opacity) =>
    new T.MeshStandardMaterial({
      color,
      opacity,
      roughness: 0.06,
      metalness: 0.7,
      transparent: true,
      depthWrite: false,
    })
  const lens = cover(0x9fb4cc, 0.16),
    smoke = cover(0x2a0509, 0.34)
  function add(m, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed()
    g.deleteAttribute('uv')
    if (!batch.has(m)) batch.set(m, [])
    batch.get(m).push(g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z))
  }
  function flush(parent) {
    for (const [mat, geos] of batch)
      parent.add(new T.Mesh(mergeGeometries(geos), mat))
    batch.clear()
  }
  function box(m, x, y, z, w, h, l, ...rot) {
    add(m, new T.BoxGeometry(w, h, l), x, y, z, ...rot)
  }
  function tube(m, points, radius) {
    const curve = new T.CatmullRomCurve3(
      points.map((p) => new T.Vector3(...p)),
      false,
      'catmullrom',
      0.32,
    )
    add(m, new T.TubeGeometry(curve, points.length * 4, radius, 7, false))
  }
  function arch(z) {
    const t = Math.abs(Math.abs(z) - 1.48)
    return t < 0.427 ? 0.36 + Math.sqrt(0.427 ** 2 - t ** 2) : 0.165
  }
  const sections = []
  for (let i = 0; i <= 114; i++) {
    const z = (i - 57) * 0.04,
      tail = Math.max(0, z - 2),
      nose = Math.max(0, -z - 1.78)
    const haunch = Math.exp(-(((Math.abs(z) - 1.47) / 0.58) ** 2))
    sections.push([
      z,
      0.958 + haunch * 0.06 - tail * tail * 1.13 - nose * nose * 0.37,
      0.91 +
        z * 0.032 +
        haunch * 0.052 -
        0.32 * nose * nose -
        0.64 * tail * tail,
    ])
  }
  add(
    paint,
    loft(
      sections,
      (z, w, h) => {
        const b = arch(z),
          a = h - b
        const scallop = 0.04 * Math.exp(-((z / 1.06) ** 2))
        return [
          [w * 0.88, b],
          [w * 0.975, b],
          [w * 0.995, b + 0.056 * a],
          [w * 0.993 - scallop, b + 0.245 * a],
          [w - 0.009, b + 0.66 * a],
          [w, b + 0.82 * a],
          [w * 0.986, h - 0.064 * a],
          [w * 0.95, h],
          [w * 0.84, h + 0.012],
          [w * 0.63, h - 0.008],
          [w * 0.06, h + 0.012],
        ]
      },
      panels,
    ),
  )
  const lining = new T.MeshStandardMaterial({
    color: 0x1b1c32,
    roughness: 0.86,
    side: T.BackSide,
  })
  for (const [name, panel] of [
    ['hood', hood],
    ['deck', deck],
  ]) {
    panel.inside = new T.Mesh(panels[name], lining)
    panel.inside.position.y = -0.023
    panel.inside.visible = false
    panel.surface = new T.Mesh(panels[name], paint)
    panel.skin.add(panel.surface, panel.inside)
  }
  // Rear valance, deck, diffuser and number plate recess
  // Loft the bumper around the corners. Each station is height, half
  // width, depth and recess for the number plate.
  function bumper(mat, rows) {
    const v = [],
      idx = [],
      segments = 48
    rows.forEach(([y, w, z, inset = 0], j) => {
      for (let i = 0; i <= segments; i++) {
        const t = (2 * i) / segments - 1,
          x = t * w
        const recess = 1 - T.MathUtils.smoothstep(Math.abs(x), 0.275, 0.421)
        v.push(x, y, z - 0.038 * t * t - 0.167 * t ** 8 - inset * recess)
        const a = j * (segments + 1) + i
        if (i && j)
          idx.push(
            a - segments - 2,
            a - segments - 1,
            a,
            a - segments - 2,
            a,
            a - 1,
          )
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    add(mat, g)
  }
  bumper(paint, [
    [0.235, 0.929, 2.278],
    [0.324, 0.95, 2.363],
    [0.406, 0.966, 2.377],
    [0.435, 0.97, 2.37, 0.015],
    [0.48, 0.97, 2.367, 0.061],
    [0.602, 0.972, 2.365, 0.059],
    [0.644, 0.974, 2.363, 0.016],
    [0.664, 0.975, 2.364],
    [0.687, 0.978, 2.346],
    [0.692, 0.978, 2.331],
    [0.699, 0.978, 2.345],
    [0.765, 0.975, 2.351],
    [0.871, 0.961, 2.333],
    [0.916, 0.927, 2.31],
    [0.934, 0.9, 2.258],
  ])
  bumper(black, [
    [0.119, 0.858, 2.316],
    [0.17, 0.906, 2.405],
    [0.21, 0.926, 2.411],
    [0.314, 0.905, 2.392],
    [0.35, 0.826, 2.389],
    [0.37, 0.781, 2.383],
    [0.385, 0.728, 2.364],
  ])
  box(black, 0, 0.53, 2.324, 0.596, 0.203, 0.032)
  box(graphite, 0, 0.426, 2.359, 0.6, 0.01, 0.015)
  add(graphite, part('tray'))
  box(black, 0, 0.162, 2.172, 1.76, 0.071, 0.34)
  box(red, 0, 0.289, 2.372, 0.185, 0.052, 0.012)
  for (let row = 0; row < 3; row++)
    for (let j = -3; j <= 3; j++)
      box(hot, j * 0.024, 0.273 + row * 0.016, 2.382, 0.014, 0.009, 0.006)
  for (let i = -3; i <= 3; i++)
    add(black, part('fin'), i * 0.105, 0.171, 2.299, 0, i * 0.055)
  for (let s of [-1, 1]) {
    box(black, s * 0.948, 0.149, 0, 0.132, 0.082, 2.1)
    box(black, s * 0.977, 0.673, -0.846, 0.037, 0.163, 0.076, 0.21)
    add(
      gloss,
      new T.SphereGeometry(1, 20, 10).scale(0.013, 0.029, 0.102),
      s * 0.976,
      0.823,
      0.71,
    )
    add(
      paint,
      new T.SphereGeometry(1, 20, 10).scale(0.018, 0.016, 0.091),
      s * 0.989,
      0.828,
      0.71,
    )
    box(silver, s * 1.006, 0.828, 0.767, 0.003, 0.006, 0.018)
    box(black, s * 0.906, 1.017, -0.797, 0.274, 0.05, 0.08)
    add(
      black,
      new T.SphereGeometry(1, 24, 12).scale(0.129, 0.097, 0.06),
      s * 1.073,
      1.045,
      -0.807,
      -Math.PI / 2,
      s * 0.31,
    )
    add(
      paint,
      new T.SphereGeometry(1, 24, 12).scale(0.126, 0.093, 0.045),
      s * 1.073,
      1.085,
      -0.807,
      -Math.PI / 2,
      s * 0.31,
    )
    add(
      silver,
      new T.SphereGeometry(1, 24, 12).scale(0.102, 0.039, 0.009),
      s * 1.069,
      1.052,
      -0.717,
      0,
      s * 0.31,
    )
    tube(
      white,
      [
        [s * 0.993, 1.052, -0.875],
        [s * 1.102, 1.05, -0.905],
        [s * 1.181, 1.049, -0.858],
      ],
      0.003,
    )
    // Rolled arch lips track the tire opening, including the flare at the crown.
    for (const axle of [-1.48, 1.48]) {
      const lipPoints = []
      for (let j = 0; j <= 32; j++) {
        const a = (Math.PI * j) / 32,
          z = axle + 0.427 * Math.cos(a)
        const width =
          0.958 +
          0.06 * Math.exp(-(((Math.abs(z) - 1.47) / 0.58) ** 2)) -
          0.37 * Math.max(0, -z - 1.78) ** 2
        lipPoints.push([s * width * 0.983, 0.36 + 0.427 * Math.sin(a), z])
      }
      tube(rubber, lipPoints, 0.012)
    }
    // The side vent sits flush with the curved shell.
    for (let j = 0; j < 3; j++)
      box(
        graphite,
        s * 0.995,
        0.621 + 0.044 * j,
        -0.884,
        0.012,
        0.012,
        0.133,
        0.074,
      )

    for (const x of [0.446, 0.747]) {
      const z = 2.377 - 0.038 * (x / 0.97) ** 2 - 0.167 * (x / 0.97) ** 8
      add(
        graphite,
        new T.CircleGeometry(0.013, 20),
        s * x,
        0.469,
        z - 0.006,
        0,
        s * x * 0.14,
      )
    }
    // Contoured lens with a dark perimeter gasket and stepped light guides.
    const lensProfile = [
      [0.337, 0.815],
      [0.384, 0.86],
      [0.57, 0.87],
      [0.826, 0.91],
      [0.924, 0.901],
      [0.915, 0.809],
      [0.843, 0.76],
      [0.665, 0.73],
      [0.492, 0.752],
    ]
    for (const [mat, k, z] of [
      [black, 1.07, 2.345],
      [rear, 1, 2.36],
    ]) {
      const shape = new T.Shape(
        lensProfile.map(
          ([x, y]) =>
            new T.Vector2(s * (0.63 + (x - 0.63) * k), 0.816 + (y - 0.816) * k),
        ),
      )
      add(
        mat,
        new T.ExtrudeGeometry(shape, {
          depth: 0.012,
          bevelSegments: 3,
          bevelThickness: 0.006,
          bevelSize: 0.005,
        }),
        0,
        0,
        z,
      )
    }
    for (let j = 0; j < 10; j++)
      box(
        rear,
        s * (0.521 + j * 0.029),
        0.8 + j * 0.003,
        0.382 + 2,
        0.014,
        0.063,
        0.003,
        0,
        0,
        -s * 0.4,
      )
    for (const off of [0, 0.048]) {
      const path = [
        [0.381, 0.832],
        [0.52, 0.834],
        [0.797, 0.871],
        [0.872, 0.866],
        [0.866, 0.831],
        [0.796, 0.808],
        [0.631, 0.787],
      ]
      tube(
        red,
        path.map(([x, y]) => [s * x, y - off, 2.39]),
        0.012,
      )
      tube(
        hot,
        path.map(([x, y]) => [s * x, y - off + 0.002, 2.401]),
        0.0035,
      )
    }
    box(black, s * 0.826, 0.507, 2.289, 0.081, 0.194, 0.028, 0, 0.46 * s, 0)
    box(red, s * 0.834, 0.507, 2.305, 0.016, 0.162, 0.009, 0, 0.46 * s, 0)
    for (let h = 0; h < 4; h++)
      box(rubber, s * 0.742, 0.42 + h * 0.026, 2.333, 0.07, 0.011, 0.016)
    for (let x of [0.46, 0.615]) {
      add(steel, new T.TorusGeometry(0.07, 0.004, 6, 40), s * x, 0.232, 2.468)
      add(black, new T.CircleGeometry(0.06, 36), s * x, 0.232, 2.427)
      add(silver, part('tip'), s * x, 0.232, 2.461)
      add(graphite, part('sleeve'), s * x, 0.232, 2.461)
      add(rubber, new T.CircleGeometry(0.061, 32), s * x, 0.232, 2.39)
    }
    // Wrap the lamps into the rear quarters and add a shoulder crease.
    tube(
      rear,
      [
        [0.91 * s, 0.825, 2.291],
        [0.947 * s, 0.849, 2.108],
        [0.969 * s, 0.88, 1.972],
      ],
      0.044,
    )
    tube(
      red,
      [
        [0.915 * s, 0.853, 2.31],
        [0.966 * s, 0.869, 2.108],
        [0.986 * s, 0.906, 1.972],
      ],
      0.012,
    )
    tube(
      paint,
      [
        [0.907 * s, 0.781, 2.302],
        [0.961 * s, 0.799, 2.123],
        [0.995 * s, 0.82, 1.75],
        [1.007 * s, 0.846, 1.41],
        [0.957 * s, 0.81, 0.46],
        [0.958 * s, 0.78, -0.78],
      ],
      0.014,
    )
    box(graphite, s * 0.955, 0.192, 0, 0.142, 0.038, 2.035)
    box(paint, s * 0.993, 0.215, 0, 0.025, 0.035, 2.045)
    const side = s === 1 ? 0 : Math.PI
    add(rubber, part('duct'), 0, 0, -2.293, 0, side)
    // Lower intake surrounds follow the bumper corner.
    tube(
      paint,
      [
        [s * 0.45, 0.451, -2.305],
        [s * 0.649, 0.47, -2.31],
        [s * 0.861, 0.495, -2.295],
        [s * 0.922, 0.391, -2.233],
        [s * 0.961, 0.283, -2.107],
      ],
      0.024,
    )
    tube(
      carbon,
      [
        [s * 0.353, 0.156, -2.373],
        [s * 0.746, 0.154, -2.369],
        [s * 0.904, 0.163, -2.325],
        [s * 0.956, 0.172, -2.182],
      ],
      0.022,
    )
    for (let j = 0; j < 3; j++)
      box(
        graphite,
        s * 0.673,
        0.269 + j * 0.052,
        -2.324,
        0.333,
        0.014,
        0.012,
        0,
        0,
        s * 0.053,
      )
    box(black, s * 0.651, 0.595, -2.281, 0.451, 0.132, 0.058, 0, 0, 0.14 * s)
    tube(
      white,
      [
        [s * 0.447, 0.588, -2.32],
        [s * 0.66, 0.616, -2.32],
        [s * 0.854, 0.647, -2.318],
      ],
      0.012,
    )
    for (let x of [0.552, 0.733]) {
      const y = 0.547 + (x - 0.552) * 0.14
      add(
        steel,
        new T.TorusGeometry(0.034, 0.005, 6, 32),
        s * (x + 0.029),
        y + 0.057,
        -2.326,
      )
      add(
        gloss,
        new T.SphereGeometry(0.03, 16, 10).scale(1, 1, 0.4),
        s * (x + 0.029),
        y + 0.057,
        -2.325,
      )
      add(
        white,
        new T.SphereGeometry(0.009, 10, 6),
        s * (x + 0.02),
        y + 0.065,
        -2.333,
      )
      tube(
        white,
        [
          [s * (x - 0.028), y + 0.047, -2.324],
          [s * x, y, -2.324],
          [s * (x + 0.074), y + 0.006, -2.324],
          [s * (x + 0.095), y + 0.06, -2.323],
        ],
        0.011,
      )
    }
  }
  box(black, 0, 0.168, -2.289, 1.877, 0.068, 0.192)
  // Recessed liners stop light and the opposite brake assembly showing
  // through the axle opening, even at full lift and lock.
  for (const z of [-1.48, 1.48]) {
    for (const side of [-1, 1]) {
      const liner = new T.CylinderGeometry(
        0.418,
        0.418,
        0.333,
        48,
        1,
        true,
        -Math.PI / 2,
        Math.PI,
      )
      liner.rotateY(Math.PI / 2).scale(1, -1, 1)
      add(rubber, liner, side * 0.811, 0.36, z, 0, 0, Math.PI / 2)
      box(black, 0.589 * side, 0.483, z, 0.098, 0.655, 0.94)
    }
  }
  flush(shells.sedan)
  function aperture(points, mat, z, depth) {
    const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)))
    add(
      mat,
      new T.ExtrudeGeometry(shape, {
        depth,
        bevelSize: 0.007,
        bevelThickness: 0.005,
        bevelSegments: 3,
      }),
      0,
      0,
      z,
    )
  }
  for (const side of [-1, 1]) {
    const path = [
      [0.024, 0.672],
      [0.354, 0.662],
      [0.428, 0.619],
      [0.396, 0.494],
      [0.329, 0.465],
      [0.047, 0.47],
      [0.019, 0.508],
    ]
    aperture(
      path.map(([x, y]) => [side * x, y]),
      steel,
      -2.32,
      0.052,
    )
    aperture(
      path.map(([x, y]) => [
        side * (0.21 + (x - 0.21) * 0.92),
        0.56 + (y - 0.56) * 0.87,
      ]),
      rubber,
      -2.329,
      0.018,
    )
    for (let i = 0; i < 8; i++) {
      const x = 0.061 + i * 0.044
      for (const offset of [-0.006, 0.006])
        box(
          graphite,
          side * (x + offset),
          0.565,
          -2.338,
          0.007,
          i === 7 ? 0.131 : 0.153,
          0.018,
          0,
          0.16 * side,
          -0.06 * side,
        )
    }
  }
  aperture(
    [
      [-0.406, 0.204],
      [-0.343, 0.368],
      [0.343, 0.368],
      [0.406, 0.204],
    ],
    black,
    -2.316,
    0.055,
  )
  for (let i = -9; i <= 9; i++)
    box(graphite, i * 0.035, 0.28, -2.325, 0.006, 0.134, 0.009)
  box(paint, 0, 0.417, -2.296, 0.867, 0.068, 0.058)
  flush(shells.sedan)
  // Hood roundel follows the hinge through engine installs.
  for (let i = 0; i < 4; i++)
    add(
      i % 2 ? white : basicBlue,
      new T.CircleGeometry(0.034, 12, (i * Math.PI) / 2, Math.PI / 2),
      0,
      0.804,
      -2.213,
      -1.21,
    )
  add(black, new T.TorusGeometry(0.041, 0.008, 8, 32), 0, 0.804, -2.213, -1.21)
  add(silver, new T.TorusGeometry(0.05, 0.002, 6, 32), 0, 0.804, -2.213, -1.21)

  // A narrow rubber reveal follows the actual moving panel perimeter.
  for (const sign of [-1, 1]) {
    tube(
      rubber,
      sections
        .filter(([z]) => z <= -1.2)
        .map(([z, w, h]) => [sign * w * 0.84, h + 0.012, z]),
      0.0038,
    )
  }
  flush(hoods.sedan)
  const lips = { sedan: new T.Group(), coupe: new T.Group() },
    ducks = { sedan: new T.Group(), coupe: new T.Group() }
  lip.add(...Object.values(lips))
  add(black, part('lip'), 0, 0.998, 2.128)
  flush(lips.sedan)
  const duck = new T.Group()
  add(carbon, part('lip').scale(1.03, 2.6, 1.3), 0, 0.998, 2.128)
  flush(ducks.sedan)
  duck.add(...Object.values(ducks))
  duck.visible = false
  deck.skin.add(duck)
  for (const s of [-1, 1]) add(black, part('stand'), s * 0.568, 0.985, 1.977)
  flush(wing)
  for (const s of [-1, 1]) {
    add(black, part('endplate'), s * 1.017, 1.269, 1.975)
    box(paint, s * 1.03, 1.342, 1.961, 0.008, 0.017, 0.332, -0.125)
  }
  add(black, part('wing'), 0, 1.268, 1.975)
  flush(foil)

  // The discs spin with the wheel. Calipers steer with it but stay upright.
  const wheel = new T.Group(),
    axle = new T.Group()
  const wheelPart = (key, mat, angle = 0) =>
    add(
      mat,
      part(key)
        .rotateZ(angle)
        .rotateY(Math.PI / 2),
    )
  wheelPart('caliper', calipers)
  flush(axle)
  axle.children[0].name = 'caliper'
  wheelPart('tire', rubber)
  // Circumferential tread channels and shoulder cuts share a batch.
  for (const x of [-0.078, -0.025, 0.025, 0.078])
    add(
      black,
      new T.TorusGeometry(0.355, 0.004, 5, 64),
      x,
      0,
      0,
      0,
      Math.PI / 2,
    )
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30
    for (const side of [-1, 1])
      box(
        black,
        side * 0.086,
        0.356 * Math.cos(a),
        0.356 * Math.sin(a),
        0.069,
        0.003,
        0.005,
        a,
        0,
        0,
      )
  }
  // Two raised sidewall ribs and the stepped brake disc share existing batches.
  for (const radius of [0.286, 0.313]) {
    add(
      rubber,
      new T.TorusGeometry(radius, 0.0021, 4, 48),
      0.137,
      0,
      0,
      0,
      Math.PI / 2,
    )
  }
  // A compound stripe between the ribs, hidden on street tires.
  add(
    stripe,
    new T.TorusGeometry(0.2995, 0.0045, 4, 48),
    0.139,
    0,
    0,
    0,
    Math.PI / 2,
  )
  const tread = new T.Group()
  tread.name = 'tread'
  flush(tread)
  // A shared annular decal travels with the rubber during tire swaps.
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 1024
  const ink = stamp.getContext('2d')
  ink.translate(512, 512)
  ink.textAlign = 'center'
  ink.font = 'bold 23px Arial'
  for (const [q, label] of [
    'REDLINE   SPORT',
    'RADIAL  XL',
    '275 / 35   R19',
    'ROTATION  ➜',
  ].entries()) {
    for (let i = 0; i < label.length; i++) {
      ink.save()
      ink.rotate((q * Math.PI) / 2 + (i - (label.length - 1) / 2) * 0.048)
      ink.fillStyle = '#090911'
      ink.fillText(label[i], 1, -461)
      ink.fillStyle = '#494954'
      ink.fillText(label[i], 0, -463)
      ink.restore()
    }
  }
  const relief = new T.CanvasTexture(stamp)
  relief.colorSpace = T.SRGBColorSpace
  const lettering = new T.Mesh(
    new T.RingGeometry(0.314, 0.344, 80),
    new T.MeshBasicMaterial({
      map: relief,
      transparent: true,
      depthWrite: false,
    }),
  )
  lettering.rotation.y = Math.PI / 2
  lettering.position.x = 0.138
  lettering.name = 'sidewall'
  tread.add(lettering)
  wheel.add(tread)
  const brake = new T.Group()
  brake.name = 'brake'
  const rotor = new T.Group()
  rotor.name = 'rotor'
  wheelPart('rotor', disc)
  flush(rotor)
  brake.add(rotor)
  // One reusable inspection insert. The other wheels and race camera
  // never draw the drilled face or the ventilation channels.
  const detail = new T.Group(),
    drilled = new T.Group(),
    slots = new T.Group()
  detail.add(drilled, slots)
  detail.visible = false
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    for (let j = 0; j < 3; j++) {
      const r = 0.135 + j * 0.028,
        t = a + j * 0.063
      add(
        black,
        new T.CircleGeometry(0.006, 8),
        0.0726,
        r * Math.cos(t),
        r * Math.sin(t),
        0,
        Math.PI / 2,
      )
    }
    box(
      black,
      0.06,
      0.215 * Math.cos(a),
      0.215 * Math.sin(a),
      0.011,
      0.002,
      0.03,
      a,
    )
  }
  flush(drilled)
  for (let i = 0; i < 14; i++) {
    const a = (i * Math.PI) / 7
    box(
      black,
      0.073,
      0.163 * Math.cos(a),
      0.163 * Math.sin(a),
      0.002,
      0.081,
      0.005,
      a + 0.5,
    )
  }
  flush(slots)
  // A bell sits behind the fasteners when the disc lifts off its hub.
  add(
    graphite,
    new T.RingGeometry(0.037, 0.115, 48),
    0.079,
    0,
    0,
    0,
    Math.PI / 2,
  )
  for (const radius of [0.112, 0.207])
    add(
      steel,
      new T.RingGeometry(radius, radius + 0.003, 64),
      0.073,
      0,
      0,
      0,
      Math.PI / 2,
    )
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 0.4
    add(
      silver,
      new T.CylinderGeometry(0.009, 0.009, 0.016, 6),
      0.086,
      0.064 * Math.cos(a),
      0.064 * Math.sin(a),
      0,
      0,
      Math.PI / 2,
    )
  }
  flush(detail)
  const bridge = new T.Group()
  bridge.visible = false
  box(graphite, 0.107, 0, 0.174, 0.014, 0.145, 0.054)
  for (const sign of [-1, 1]) {
    box(calipers, 0.111, sign * 0.064, 0.173, 0.012, 0.023, 0.067)
    add(
      silver,
      new T.CylinderGeometry(0.008, 0.008, 0.009, 6),
      0.122,
      sign * 0.064,
      0.174,
      0,
      0,
      Math.PI / 2,
    )
  }
  for (let j = 0; j < 3; j++)
    box(
      j === 0 ? silver : j === 1 ? calipers : steel,
      0.116,
      (j - 1) * 0.017,
      0.174,
      0.005,
      0.01,
      0.043,
      -0.32,
    )
  flush(bridge)
  add(
    black,
    new T.CylinderGeometry(0.103, 0.103, 0.025, 28),
    0.075,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  add(steel, new T.RingGeometry(0.081, 0.089, 28), 0.088, 0, 0, 0, Math.PI / 2)
  add(
    black,
    new T.CylinderGeometry(0.036, 0.036, 0.046, 24),
    0.142,
    0,
    0,
    0,
    0,
    Math.PI / 2,
  )
  flush(brake)
  wheel.add(brake)
  // Build only designs the player has seen. The four mounts share both
  // material batches, and swapping faces never touches the tire or brake.
  const faces = new Map()
  function face(style) {
    if (faces.has(style)) return faces.get(style)
    const set = new T.Group()
    const main =
      style === 1
        ? swatch(0xdd8538, 0.29, 0.38)
        : style === 2
          ? swatch(0xfff9ed, 0.34, 0.16)
          : style === 3
            ? gloss
            : style === 4
              ? gold
              : graphite
    const accent =
      style === 1 || style === 4
        ? graphite
        : style === 2 || style === 3
          ? caliper
          : silver
    const forged = style === 1 || style === 4
    const insert = (key, mat, angle = 0) =>
      add(
        mat,
        rimPart(key)
          .rotateZ(angle)
          .rotateY(Math.PI / 2),
      )
    wheelPart('barrel', main)
    wheelPart('bead', style && style !== 3 ? main : accent)
    wheelPart('hub', main)
    for (let i = 0; i < 5; i++)
      wheelPart('lug', accent, i * Math.PI * 0.4 + 0.6)
    if (style === 2) {
      for (let i = 0; i < 10; i++) insert('turbine', main, i * Math.PI * 0.2)
      insert('rimband', main)
      insert('stripe', accent)
    } else if (forged) {
      for (let i = 0; i < 6; i++) {
        insert('bronze', main, (i * Math.PI) / 3)
        insert('inset', accent, (i * Math.PI) / 3)
      }
    } else {
      for (let i = 0; i < 5; i++) {
        wheelPart('fork', main, i * Math.PI * 0.4)
        wheelPart('facet', accent, i * Math.PI * 0.4)
      }
    }
    add(accent, new T.CircleGeometry(0.023, 16), 0.166, 0, 0, 0, Math.PI / 2)
    flush(set)
    faces.set(style, set)
    return set
  }
  let fitted
  for (let s of [-1, 1])
    for (let z of [-1.48, 1.48]) {
      const mount = axle.clone(),
        rim = wheel.clone()
      const rotor = rim.getObjectByName('rotor')
      if (s === 1 && z < 0) {
        rotor.add(detail)
        mount.getObjectByName('caliper').add(bridge)
      }
      mount.add(rim)
      mount.position.set(0.874 * s, 0.36, z)
      mount.scale.x = s
      wheels.push({
        mount,
        rim,
        brake: rim.getObjectByName('brake'),
        rotor,
        detail: s === 1 && z < 0 ? detail : null,
        bridge: s === 1 && z < 0 ? bridge : null,
        caliper: mount.getObjectByName('caliper'),
        lettering: rim.getObjectByName('sidewall'),
        tread: rim.getObjectByName('tread'),
        side: s,
        z,
      })
      car.add(mount)
    }
  // Fit the coupe's panels. Every hinge, mount and wheel is shared, so all of
  // the garage's exploded views and installs work on every model.
  const finishes = {
    paint,
    rubber,
    gloss,
    graphite,
    black,
    lens,
    white,
    steel,
    silver,
    rear,
    smoke,
    red,
    hot,
    glass,
  }
  const m4 = sculptM4()
  const fascia = { hood: m4.hood.paint, deck: m4.deck.paint }
  for (const [parent, pieces] of [
    [shells.coupe, m4.body],
    [hoods.coupe, m4.hood],
    [decks.coupe, m4.deck],
  ])
    for (const [name, geo] of Object.entries(pieces))
      if (parent === shells.coupe || name !== 'paint')
        parent.add(new T.Mesh(geo, finishes[name]))
  for (const [group, pieces] of [
    [lips.coupe, m4.lip],
    [ducks.coupe, m4.duck],
  ])
    for (const [name, geo] of Object.entries(pieces))
      group.add(new T.Mesh(geo, name === 'carbon' ? carbon : black))
  // Quad tailpipes seated in the diffuser.
  for (const s of [-1, 1])
    for (const x of [0.385, 0.545]) {
      const z = band(rearAt(x), 0.255).z + 0.026
      add(
        steel,
        new T.TorusGeometry(0.07, 0.004, 6, 36),
        s * x,
        0.255,
        z + 0.007,
      )
      add(graphite, part('tip'), s * x, 0.255, z)
      add(black, part('sleeve'), s * x, 0.255, z)
      add(rubber, new T.CircleGeometry(0.061, 28), s * x, 0.255, z - 0.07)
    }
  flush(shells.coupe)
  // A roundel in the local XY plane, facing +Z.
  function roundel(parent, radius, x, y, z, tilt) {
    const at = (mat, g) => add(mat, g, x, y, z, tilt)
    at(
      silver,
      new T.CylinderGeometry(radius * 1.3, radius * 1.34, 0.006, 40).rotateX(
        Math.PI / 2,
      ),
    )
    at(black, new T.CircleGeometry(radius * 1.24, 40).translate(0, 0, 0.0036))
    for (let i = 0; i < 4; i++)
      at(
        i % 2 ? white : basicBlue,
        new T.CircleGeometry(
          radius * 0.76,
          10,
          (i * Math.PI) / 2,
          Math.PI / 2,
        ).translate(0, 0, 0.0046),
      )
    flush(parent)
  }
  {
    const z = -2.17,
      slope = Math.atan2(top(0, z + 0.02) - top(0, z - 0.02), 0.04)
    roundel(hoods.coupe, 0.034, 0, top(0, z) + 0.002, z, -Math.PI / 2 - slope)
  }
  // The sedan's greenhouse, pillars, door shut lines, roof and badge.
  const models = {
    // A longer roof and a more upright rear window over a separate trunk,
    // with a B-pillar between front and rear doors.
    sedan: {
      rows: [
        [-1.19, 0.83, 0.89, 0.9],
        [-1.12, 0.84, 0.87, 0.94],
        [-0.52, 0.727, 0.91, 1.37],
        [-0.33, 0.736, 0.918, 1.445],
        [0.6, 0.752, 0.94, 1.47],
        [0.98, 0.774, 0.946, 1.43],
        [1.34, 0.822, 0.972, 1.14],
        [1.5, 0.812, 0.978, 1.02],
      ],
      rail: [
        [0.849, 0.893, -1.13],
        [0.698, 1.38, -0.49],
        [0.643, 1.466, -0.3],
        [0.662, 1.47, 0.62],
        [0.712, 1.418, 1],
        [0.856, 1.02, 1.5],
      ],
      sail: [
        [0.738, 1.415, 0.98],
        [0.79, 1.24, 1.2],
        [0.84, 1.0, 1.42],
      ],
      sailWidth: 0.062,
      trim: true,
      pillars: [[0.775, 1.175, 0.05]],
      doors: [
        [
          [-0.766, 0.866, 0.97],
          [-0.777, 0.746, 0.972],
          [-0.755, 0.482, 0.958],
          [-0.729, 0.269, 0.956],
          [-0.571, 0.23, 0.956],
          [-0.05, 0.23, 0.956],
          [0.04, 0.25, 0.958],
          [0.05, 0.48, 0.962],
          [0.05, 0.7, 0.975],
          [0.04, 0.85, 0.976],
          [0.05, 0.92, 0.969],
        ],
        [
          [0.1, 0.92, 0.969],
          [0.11, 0.85, 0.976],
          [0.11, 0.7, 0.975],
          [0.11, 0.48, 0.962],
          [0.12, 0.25, 0.958],
          [0.2, 0.23, 0.956],
          [0.59, 0.23, 0.956],
          [0.774, 0.267, 0.963],
          [0.852, 0.46, 0.96],
          [0.857, 0.686, 0.974],
          [0.81, 0.82, 0.977],
          [0.829, 0.92, 0.969],
        ],
      ],
      handles: [
        [0.972, -0.3],
        [0.978, 0.55],
      ],
      roof: [1.488, 0.32, 1.02, -0.01],
      stop: [1.418, 1.04],
    },
  }
  const cabins = new T.Group(),
    builtCabins = new Map()
  body.add(cabins)
  function cabin(model, badgeText) {
    const id = model + badgeText
    if (builtCabins.has(id)) return builtCabins.get(id)
    const m = models.sedan,
      group = new T.Group()
    if (model === 'coupe') coupeCabin(group, badgeText)
    else sedanCabin(m, group, badgeText)
    // Seat silhouettes, dash and parcel shelf behind the tinted glass.
    box(black, 0, 0.938, 0.03, 1.423, 0.03, 1.22, -0.023)
    box(black, 0, 0.969, 0.789, 1.464, 0.031, 0.485, -0.024)
    box(black, 0, 0.937, -0.776, 1.49, 0.102, 0.336, -0.12)
    box(black, 0, 0.988, 1.146, 1.41, 0.061, 0.36)
    add(
      graphite,
      new T.TorusGeometry(0.14, 0.015, 8, 36),
      -0.371,
      1.02,
      -0.517,
      -0.37,
    )
    for (const side of [-1, 1]) {
      const seat = side * 0.361
      for (const [z, h] of [
        [0.36, 1.202],
        [0.988, 1.136],
      ]) {
        add(
          black,
          new T.SphereGeometry(1, 16, 10).scale(0.216, 0.251, 0.082),
          seat,
          h - 0.2,
          z,
          0.17,
        )
        add(
          graphite,
          new T.SphereGeometry(1, 16, 10).scale(0.123, 0.094, 0.072),
          seat,
          h,
          z + 0.031,
        )
        for (const j of [-1, 1])
          box(steel, seat + j * 0.055, h - 0.086, z + 0.021, 0.011, 0.08, 0.012)
      }
    }
    flush(group)
    group.visible = false
    cabins.add(group)
    builtCabins.set(id, group)
    return group
  }
  // The coupe's glasshouse, plate and badges come with its shell.
  function coupeCabin(group, badgeText) {
    const pieces = m4.cabin
    for (const [name, geo] of Object.entries(pieces)) {
      const mesh = new T.Mesh(geo, name === 'roof' ? twill : finishes[name])
      mesh.name = name
      group.add(mesh)
    }
    const label = (width, height, x, y, z, turn, draw) => {
      const c = document.createElement('canvas')
      c.width = 512
      c.height = Math.round((512 * height) / width)
      draw(c.getContext('2d'), c.width, c.height)
      const map = new T.CanvasTexture(c)
      map.colorSpace = T.SRGBColorSpace
      map.anisotropy = 4
      const mesh = new T.Mesh(
        new T.PlaneGeometry(width, height),
        new T.MeshBasicMaterial({ map, transparent: true }),
      )
      mesh.position.set(x, y, z)
      mesh.rotation.y = turn
      group.add(mesh)
      return mesh
    }
    // The plate leans with the boot face, clear of the crease beneath it.
    const low = band(girth, 0.64).z,
      high = band(girth, 0.77).z,
      lean = -Math.atan2(low - high, 0.13),
      at = (low + high) / 2 + 0.008
    box(black, 0, 0.705, at, 0.545, 0.138, 0.012, lean)
    label(0.52, 0.114, 0, 0.705, at + 0.0085, 0, (g, w, h) => {
      g.fillStyle = '#f4efe2'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#12122b'
      g.font = '900 84px Arial'
      g.textAlign = 'center'
      g.fillText('S7 • ' + badgeText, w / 2, h * 0.76)
    }).rotation.x = lean
    const badge = band(girth - 0.486, 0.888)
    label(0.15, 0.045, badge.x, badge.y, badge.z + 0.006, 0.05, (g, w, h) => {
      ;['#24bfff', '#212c84', '#fb2346'].forEach((v, i) => {
        g.fillStyle = v
        g.fillRect(40 + i * 38, 24, 30, h - 48)
      })
      g.fillStyle = '#14121f'
      g.font = 'italic 900 128px Arial'
      g.fillText(badgeText, 180, h * 0.8)
    })
    roundel(group, 0.036, 0, 0.872, band(girth, 0.872).z + 0.002, 0)
  }
  function sedanCabin(m, group, badgeText) {
    add(
      glass,
      loft(m.rows, (z, w, b, h) => [
        [w * 0.91, b],
        [w, b + 0.012],
        [w - 0.114 * (h - b), b + (h - b) * 0.8],
        [w * 0.89, h - 0.023],
        [w * 0.81, h],
        [w * 0.48, h + 0.015],
        [w * 0.07, h + 0.021],
      ]),
    )
    // Blades and articulated arms follow the lower edge of the windscreen.
    for (const offset of [-0.34, 0.34]) {
      tube(
        rubber,
        [
          [offset - 0.295, 0.963, -1.102],
          [offset, 0.982, -1.09],
          [offset + 0.296, 0.984, -1.066],
        ],
        0.008,
      )
      tube(
        black,
        [
          [offset + 0.19, 0.93, -1.15],
          [offset + 0.084, 0.967, -1.111],
          [offset, 0.985, -1.09],
        ],
        0.006,
      )
    }
    // Interpolate along the glazing between stations for the rear heater.
    const back = m.rows.slice(-3)
    for (let j = 1; j < 12; j++) {
      const [a, b] = j < 9 ? back : back.slice(1)
      const u = j < 9 ? j / 9 : (j - 9) / 3
      const [z, w, , h] = a.map((v, i) => v + (b[i] - v) * u)
      tube(
        graphite,
        [-0.68, -0.48, -0.07, 0.07, 0.48, 0.68].map((x) => [
          w * x,
          h + 0.022 - 0.016 * (x / 0.68) ** 2,
          z,
        ]),
        0.00115,
      )
    }
    const [roofY, roofZ, roofLength, roofTilt] = m.roof
    // Crown the roof across its width and blend the front and rear headers.
    const roofShape = new T.BoxGeometry(1.23, 0.022, roofLength, 22, 1, 12)
    const pos = roofShape.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / 0.615,
        v = (pos.getZ(i) * 2) / roofLength
      pos.setY(i, pos.getY(i) + 0.012 - 0.026 * u * u - 0.014 * v ** 4)
    }
    roofShape.computeVertexNormals()
    const roof = new T.Mesh(roofShape, black)
    roof.position.set(0, roofY, roofZ)
    roof.rotation.x = roofTilt
    roof.name = 'roof'
    group.add(roof)
    for (const side of [-1, 1])
      tube(
        gloss,
        m.rows.map(([z, w, b]) => [side * w, b + 0.019, z]),
        0.014,
      )
    box(red, 0, m.stop[0], m.stop[1], 0.63, 0.018, 0.027)
    for (const s of [-1, 1]) {
      tube(
        paint,
        m.rail.map(([x, y, z]) => [x * s, y, z]),
        0.039,
      )
      // A continuous sail panel joins the roof rail, quarter glass and shoulder.
      const vertices = [],
        indices = []
      const rail = new T.CatmullRomCurve3(
        m.rail.slice(-3).map(([x, y, z]) => new T.Vector3(s * x, y, z)),
      )
      const sail = new T.CatmullRomCurve3(
        m.sail.map(([x, y, z]) => new T.Vector3(s * x, y, z)),
      )
      for (let j = 0; j <= 18; j++) {
        const t = j / 18,
          a = rail.getPoint(t),
          b = sail.getPoint(t)
        b.x += s * 0.035
        b.y -= 0.035 * t
        for (let k = 0; k <= 6; k++) {
          const u = k / 6,
            pt = a.clone().lerp(b, u)
          pt.x += s * 0.033 * Math.sin(Math.PI * u)
          vertices.push(pt.x, pt.y, pt.z)
          const n = j * 7 + k
          if (j && k) indices.push(n - 8, n - 7, n, n - 8, n, n - 1)
        }
      }
      const quarter = new T.BufferGeometry()
      quarter.setAttribute(
        'position',
        new T.Float32BufferAttribute(vertices, 3),
      )
      quarter.setIndex(s < 0 ? indices.reverse() : indices)
      quarter.computeVertexNormals()
      add(paint, quarter)
      tube(
        paint,
        m.sail.map(([x, y, z]) => [(x + 0.017) * s, y, z]),
        0.036,
      )
      for (const [x, y, z] of m.pillars)
        box(black, s * x, y, z, 0.032, 0.455, 0.093, 0.11, 0, s * 0.14)
      // Door shut lines sit flush with the curved shell.
      for (const door of m.doors)
        tube(
          graphite,
          door.map(([z, y, x]) => [s * x, y, z]),
          0.004,
        )
      // A bright window line along the base of the side glass.
      if (m.trim)
        tube(
          silver,
          m.rows
            .slice(1, -1)
            .map(([z, w, b]) => [s * (w + 0.006), b + 0.008, z]),
          0.008,
        )
      for (const [x, z] of m.handles)
        box(graphite, s * x, 0.8, z, 0.022, 0.028, 0.15)
    }
    flush(group)
    const c = document.createElement('canvas')
    c.width = 1536
    c.height = 512
    const g = c.getContext('2d')
    g.fillStyle = '#fdf5e0'
    g.fillRect(559, 241, 418, 130)
    g.fillStyle = '#12122b'
    g.font = '900 83px Arial'
    g.textAlign = 'center'
    g.fillText('S7 • ' + badgeText, 768, 336)
    g.beginPath()
    g.arc(768, 131, 48, 0, Math.PI * 2)
    g.fill()
    for (let i = 0; i < 4; i++) {
      g.beginPath()
      g.moveTo(768, 131)
      g.arc(768, 131, 32, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2)
      g.fillStyle = i % 2 ? '#2694fc' : 'white'
      g.fill()
    }
    g.fillStyle = '#181629'
    g.font = 'italic 900 42px Arial'
    g.fillText(badgeText, 1265, 219)
    ;['#24bfff', '#212c84', '#fb2346'].forEach((v, i) => {
      g.fillStyle = v
      g.fillRect(1186 + i * 11, 188, 10, 31)
    })
    const texture = new T.CanvasTexture(c)
    texture.colorSpace = T.SRGBColorSpace
    texture.anisotropy = 4
    const badge = new T.Mesh(
      new T.PlaneGeometry(2, 0.667),
      new T.MeshBasicMaterial({ map: texture, transparent: true }),
    )
    badge.position.set(0, 0.617, 2.371)
    group.add(badge)
  }

  // Body kits: 1 street aero, 2 GT widebody, 3 competition, 4 CS carbon.
  // Every piece records the direction it slides out in the exploded view.
  const kits = new T.Group(),
    hoodKits = new T.Group(),
    builtKits = new Map([[0, []]])
  body.add(kits)
  hood.skin.add(hoodKits)
  // The coupe's body kit is swept along its own bodywork.
  function coupeKit(piece, wide, winglets, diffuser) {
    const both = (mat, g) => {
      add(mat, mirrored(g))
      add(mat, g)
    }
    piece(kits, [0, -0.25, -1], () => {
      both(carbon, plate(0, 1.06, 0.106, 0.09, wide ? -0.13 : -0.095, 0.018))
      if (winglets)
        for (const y of [0.35, 0.44])
          both(carbon, plate(0.93, 1.16, y, 0.004, -0.075, 0.012, 10))
    })
    const from = sideAt(-1.02),
      to = sideAt(1.02)
    for (const s of [-1, 1])
      piece(kits, [s, -0.3, 0], () => {
        const g = plate(from, to, 0.112, 0.06, wide ? -0.09 : -0.07, 0.026)
        add(carbon, s > 0 ? g : mirrored(g))
        if (wide)
          for (const z of [-1.48, 1.48]) {
            const arc = []
            for (let i = 0; i <= 22; i++) {
              const t = -0.02 + ((Math.PI + 0.04) * i) / 22,
                p = band(
                  sideAt(z + 0.455 * Math.cos(t)),
                  0.36 + 0.455 * Math.sin(t),
                  0.018,
                )
              arc.push([s * p.x, p.y, p.z])
            }
            tube(paint, arc, 0.046)
          }
      })
    if (diffuser)
      piece(kits, [0, -0.25, 1], () => {
        both(
          carbon,
          plate(girth - (wide ? 0.95 : 0.8), girth, 0.112, 0.16, -0.075, 0.018),
        )
        for (const x of [-0.27, -0.09, 0.09, 0.27])
          box(carbon, x, 0.175, 2.34, 0.016, 0.12, 0.2)
      })
  }
  function kit(look, model = shown.model) {
    const id = model + look
    if (builtKits.has(id)) return builtKits.get(id)
    const pieces = [],
      wide = look === 2,
      winglets = look === 2 || look === 4,
      vents = look >= 3,
      diffuser = look !== 3
    const piece = (parent, dir, make) => {
      const group = new T.Group()
      group.userData.dir = new T.Vector3(...dir)
      make()
      flush(group)
      group.userData.center = new T.Box3()
        .setFromObject(group)
        .getCenter(new T.Vector3())
      group.visible = false
      parent.add(group)
      pieces.push(group)
    }
    if (model === 'coupe') {
      coupeKit(piece, wide, winglets, diffuser)
    } else {
      piece(kits, [0, -0.25, -1], () => {
        const width = wide ? 1.96 : 1.86
        box(carbon, 0, 0.122, -2.34, width, 0.022, wide ? 0.36 : 0.28)
        for (const s of [-1, 1]) {
          box(carbon, s * (width / 2 - 0.01), 0.15, -2.33, 0.02, 0.07, 0.26)
          if (winglets)
            for (const y of [0.31, 0.39])
              box(
                carbon,
                s * 0.9,
                y,
                -2.27,
                0.2,
                0.016,
                0.1,
                0,
                s * 0.2,
                s * 0.35,
              )
        }
      })
      for (const s of [-1, 1])
        piece(kits, [s, -0.3, 0], () => {
          const x = s * (wide ? 1.02 : 0.99)
          box(carbon, x, 0.12, 0, 0.07, 0.05, wide ? 2 : 1.95)
          box(carbon, x + s * 0.03, 0.14, 0.95, 0.12, 0.012, 0.08)
          if (wide)
            for (const z of [-1.48, 1.48]) {
              const arc = []
              for (let i = 0; i <= 8; i++) {
                const t = Math.PI * (0.12 + (0.76 * i) / 8)
                arc.push([
                  s * 1.03,
                  0.36 + 0.47 * Math.sin(t),
                  z + 0.47 * Math.cos(t),
                ])
              }
              tube(paint, arc, 0.05)
            }
        })
      if (diffuser)
        piece(kits, [0, -0.25, 1], () => {
          box(carbon, 0, 0.12, 2.44, wide ? 1.6 : 1.4, 0.02, 0.3)
          for (const x of [-0.3, -0.1, 0.1, 0.3])
            box(carbon, x, 0.17, 2.45, 0.018, 0.12, 0.28)
        })
    }
    if (vents)
      piece(hoodKits, [0, 1, 0], () => {
        const rest = model === 'coupe' ? top(0.3, -1.55) - 0.909 : 0
        for (const s of [-1, 1]) {
          box(black, s * 0.32, 0.912 + rest, -1.55, 0.26, 0.01, 0.34)
          for (let j = 0; j < 5; j++)
            box(
              look === 4 ? carbon : graphite,
              s * 0.32,
              0.92 + rest,
              -1.68 + j * 0.065,
              0.24,
              0.008,
              0.02,
            )
        }
      })
    builtKits.set(id, pieces)
    return pieces
  }
  const shade = document.createElement('canvas')
  shade.width = shade.height = 128
  const sc = shade.getContext('2d'),
    gradient = sc.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#060310ff')
  gradient.addColorStop(0.63, '#060310d9')
  gradient.addColorStop(1, '#06031000')
  sc.fillStyle = gradient
  sc.fillRect(0, 0, 128, 128)
  // Bake a contact lobe beneath each tire into the same shadow texture.
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      const x = 64 + (side * 0.874 * 128) / 3.82,
        y = 64 + (end * 1.48 * 128) / 6.9
      const patch = sc.createRadialGradient(x, y, 2, x, y, 9)
      patch.addColorStop(0, '#030210')
      patch.addColorStop(1, '#03021000')
      sc.fillStyle = patch
      sc.fillRect(x - 10, y - 10, 20, 20)
    }
  // A second, denser contact patch under the engine and rear axle.
  for (let y of [37, 64, 91]) {
    const pad = sc.createRadialGradient(64, y, 8, 64, y, 41)
    pad.addColorStop(0, '#03020aff')
    pad.addColorStop(0.67, '#03020acc')
    pad.addColorStop(1, '#03020a00')
    sc.fillStyle = pad
    sc.fillRect(0, 0, 128, 128)
  }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.82, 6.9),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(shade),
      transparent: true,
      depthWrite: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.017
  car.add(shadow)
  const shown = { cabin: cabin('coupe', 'M4'), kit: 0, model: 'coupe' }
  shown.cabin.visible = true
  return {
    car,
    body,
    wing,
    hood,
    deck,
    lip,
    foil,
    wheels,
    setWorkshopMap(texture) {
      for (const mat of [paint, glass, twill])
        mat.uniforms.workshopMap.value = texture
    },
    paint: paint.uniforms,
    duck,
    // The pieces of the fitted body kit, for the exploded view.
    get kit() {
      return kit(shown.kit)
    },
    apply(build) {
      // Visual variants come from each part's look; older callers pass
      // slot indices, which are the same thing for the original parts.
      const look = build.looks ?? build
      paint.uniforms.base.value.setHex(build.paint)
      const aero = look.Aero ?? 0
      wing.visible = aero === 1
      lip.visible = aero === 0
      duck.visible = aero === 2
      body.position.y = build.height
      const model = build.model ?? 'coupe',
        badge = build.badge ?? 'M4'
      const coupe = model === 'coupe'
      for (const set of [shells, hoods, decks, lips, ducks]) {
        set.coupe.visible = coupe
        set.sedan.visible = !coupe
      }
      for (const [name, panel] of [
        ['hood', hood],
        ['deck', deck],
      ])
        panel.surface.geometry = panel.inside.geometry = (
          coupe ? fascia : panels
        )[name]
      if (shown.cabin !== cabin(model, badge)) {
        shown.cabin.visible = false
        shown.cabin = cabin(model, badge)
        shown.cabin.visible = true
      }
      const fittedKit = look.Body ?? 0
      hood.surface.material = fittedKit >= 3 ? twill : paint
      shown.cabin.getObjectByName('roof').material =
        fittedKit === 4 ? twill : black
      if (shown.kit !== fittedKit || shown.model !== model) {
        for (const piece of kit(shown.kit)) piece.visible = false
        shown.kit = fittedKit
        shown.model = model
        for (const piece of kit(fittedKit)) piece.visible = true
      }
      const tire = look.Tires ?? 0
      stripe.visible = tire > 0
      stripe.color.setHex([0xffffff, 0xff3b30, 0xffd21a, 0xf4f4ff][tire])
      const brakes = look.Brakes ?? 0
      slots.visible = brakes === 1
      drilled.visible = !slots.visible
      calipers.color.setHex([0xff2815, 0xffd21a, 0xffb21e, 0x1f6bff][brakes])
      disc.color.setHex(brakes === 2 ? 0x4a4440 : 0x797989)
      const style = look.Rims ?? 0
      if (fitted !== style) {
        const design = face(style)
        for (const wheel of wheels) {
          if (wheel.face) wheel.rim.remove(wheel.face)
          wheel.face = design.clone()
          wheel.rim.add(wheel.face)
        }
        fitted = style
      }
    },
    pose(state, travel, night, daylight = 0, studio = false) {
      for (let { mount, rim, lettering } of wheels) {
        rim.rotation.x = state.spin
        lettering.visible = studio
        if (mount.position.z < 0) mount.rotation.y = -state.wheel * 0.218
      }
      body.rotation.z = state.roll
      body.rotation.x = state.pitch
      for (let mat of [paint, glass, twill]) {
        mat.uniforms.studio.value = Number(studio)
        mat.uniforms.travel.value = travel
        mat.uniforms.night.value = night
        mat.uniforms.daylight.value = daylight
      }
    },
  }
}
