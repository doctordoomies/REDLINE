import * as T from 'three'
const loader = new T.TextureLoader()
export function surface(name, maps = ['diff', 'nor_gl', 'arm']) {
  return Object.fromEntries(
    maps.map((k) => {
      const t = loader.load(`./assets/tex/${name}_${k}.webp`)
      t.wrapS = t.wrapT = T.RepeatWrapping
      t.anisotropy = 16
      if (k === 'diff') t.colorSpace = T.SRGBColorSpace
      return [k, t]
    }),
  )
}
export const noise = `
 float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
 float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
 float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}`
// Asphalt in metres: scanned aggregate, worn paint, wheel tracks, patches and
// tar. The scan is sampled twice at unrelated offsets so it never repeats.
export function asphalt() {
  const s = surface('asphalt_02')
  const m = new T.MeshStandardMaterial({
    map: s.diff,
    normalMap: s.nor_gl,
    roughnessMap: s.arm,
    metalness: 0,
    normalScale: new T.Vector2(0.9, 0.9),
  })
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRoad;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoad=vec2(uv.x,uv.y-modelMatrix[3].z);')
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
 varying vec2 vRoad; float wear,paintMask; vec2 uvA,uvB,cracked; float cr; float mixAB;${noise}
 float dash(float x,float at,float w,float aa){return 1.-smoothstep(w-aa,w+aa,abs(x-at));}`,
      )
      .replace(
        '#include <map_fragment>',
        `
 vec2 R=vRoad; uvA=R/3.1; uvB=mat2(.8,.6,-.6,.8)*R/4.3+vec2(.37,.71);
 // Most of the road uses the scan's sound strip; its cracks appear in patches.
 mixAB=smoothstep(.50,.58,fbm(R*vec2(.11,.045)+3.));
 cracked=uvA; uvA=vec2(.17+abs(fract(uvA.x*1.22)-.5)*.8,uvA.y); uvB=vec2(.17+abs(fract(uvB.x*1.22)-.5)*.8,uvB.y);
 cr=smoothstep(.60,.66,fbm(R*vec2(.11,.045)+3.));
 vec3 base=mix(mix(texture2D(map,uvA).rgb,texture2D(map,uvB).rgb,mixAB),texture2D(map,cracked).rgb,cr);
 float macro=fbm(R*vec2(.35,.05)),fine=fbm(R*vec2(2.1,.5));
 float lane=mod(R.x+7.2,3.6)-1.8;
 float inside=1.-smoothstep(7.2,7.5,abs(R.x));
 float track=(exp(-pow((abs(lane)-.78)/.34,2.)))*inside;
 float oil=exp(-pow(lane/.32,2.))*inside;
 base*=mix(.66,1.1,macro)*.74;
 base=mix(base,base*.72,track*(.45+.5*fine));
 base=mix(base,base*.62,oil*.55*fbm(R*vec2(1.,.12)+9.));
 float aa=fwidth(R.x)*.75+.004;
 float edge=dash(abs(R.x),7.35,.075,aa);
 float gap=smoothstep(0.,.02,fract(R.y/12.))*(1.-smoothstep(.25,.27,fract(R.y/12.)));
 float centre=(dash(abs(R.x),3.6,.065,aa))*gap;
 float mid=dash(abs(R.x),.13,.055,aa);
 paintMask=clamp(edge+centre+mid,0.,1.);
 wear=smoothstep(.30,.62,fbm(R*vec2(9.,5.))*.75+.35*texture2D(map,uvA*2.).g+.12);
 paintMask*=mix(1.,wear,.62);
 vec3 tone=mix(vec3(.62,.61,.57),vec3(.66,.42,.07),step(.5,mid));
 base=mix(base,tone*mix(.78,1.,fine),paintMask*.92);
 diffuseColor.rgb*=base;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `float rg=mix(texture2D(roughnessMap,uvA).g,texture2D(roughnessMap,uvB).g,mixAB);
 float roughnessFactor=clamp(rg*.98-.17*track-.12*oil+.06*(macro-.5),.3,1.);
 roughnessFactor=mix(roughnessFactor,.55,paintMask*.8);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `vec3 nA=texture2D(normalMap,uvA).xyz*2.-1.,nB=texture2D(normalMap,uvB).xyz*2.-1.;
  vec3 mapN=mix(mix(nA,nB,mixAB),texture2D(normalMap,cracked).xyz*2.-1.,cr); mapN.xy*=normalScale*mix(1.,.45,paintMask);
 normal=normalize(tbn*mapN);`,
      )
  }
  return m
}
