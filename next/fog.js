import * as T from 'three'
import { heading } from './light.js'
// Haze takes its colour from the sky photograph at the horizon, so distance
// melts into the picture instead of into one flat tint.
const ring = [
  [0.764, 0.817, 0.867],
  [0.916, 0.943, 0.942],
  [0.975, 0.969, 0.958],
  [0.996, 1.009, 0.978],
  [0.782, 0.82, 0.856],
  [0.626, 0.671, 0.749],
  [0.544, 0.59, 0.676],
  [0.613, 0.626, 0.671],
  [0.638, 0.633, 0.648],
  [0.816, 0.751, 0.687],
  [1.112, 0.947, 0.778],
  [1.582, 1.294, 0.933],
  [1.953, 1.44, 0.954],
  [2.319, 1.584, 0.897],
  [2.319, 1.729, 0.814],
  [1.772, 1.256, 0.841],
  [1.44, 1.07, 0.786],
  [1.316, 1.053, 0.808],
  [0.726, 0.634, 0.592],
  [0.382, 0.413, 0.506],
  [0.358, 0.428, 0.551],
  [0.543, 0.571, 0.635],
  [0.46, 0.517, 0.626],
  [0.624, 0.685, 0.767],
]
const soft = ring.map((_, i) =>
  [0, 1, 2].map((c) => (ring[(i + 23) % 24][c] + 2 * ring[i][c] + ring[(i + 1) % 24][c]) / 4),
)
export function haze(scene, density) {
  scene.fog = new T.FogExp2(0xffffff, density)
  T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogAt;\n#endif'
  T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogAt=mvPosition.xyz;\n#endif'
  T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
 varying vec3 vFogAt; uniform float fogDensity;uniform vec3 fogColor;
 const vec3 hazeRing[24]=vec3[24](${soft.map((c) => `vec3(${c.map((v) => v.toFixed(3))})`).join(',')});
#endif`
  T.ShaderChunk.fog_fragment = `#ifdef USE_FOG
 vec3 fd=normalize((vec4(vFogAt,0.)*viewMatrix).xyz); float fl=length(vFogAt);
 float fa=fract((degrees(atan(fd.x,-fd.z))-${heading.toFixed(1)}+220.25)/360.)*24.-.5; fa=mod(fa+24.,24.);
 vec3 fc=mix(hazeRing[int(fa)],hazeRing[int(mod(fa+1.,24.))],fract(fa));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,fc,1.-exp(-pow(fl*fogDensity,1.25)));
#endif`
}
