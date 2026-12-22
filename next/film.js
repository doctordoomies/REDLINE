import * as T from 'three'
import { BlendFunction, Effect } from 'postprocessing'
// One film curve: exposure, contrast around mid grey, AgX, then a light grade.
export class Film extends Effect {
  constructor() {
    super(
      'Film',
      `uniform float gain;
 const mat3 IN=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859);
 const mat3 OUT=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405);
 vec3 curve(vec3 x){vec3 a=x*x,b=a*a;return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;}
 void mainImage(const in vec4 c,const in vec2 uv,out vec4 o){
  vec3 x=max(c.rgb,0.)*gain; float l=dot(x,vec3(.2126,.7152,.0722));
  x*=pow(max(l,1e-5)/.18,.20);
  x=mix(vec3(dot(x,vec3(.2126,.7152,.0722))),x,1.12); x=max(x,0.);
  x=IN*x; x=clamp((log2(max(x,1e-10))+12.47393)/16.5,0.,1.); x=curve(x);
  l=dot(x,vec3(.2126,.7152,.0722)); x=l+1.34*(x-l);
  x=OUT*x; x=pow(max(x,0.),vec3(2.2));
  vec2 v=uv-.5; x*=1.-.42*dot(v,v);
  o=vec4(clamp(x,0.,1.),c.a);}`,
      { blendFunction: BlendFunction.SET, uniforms: new Map([['gain', new T.Uniform(1)]]) },
    )
  }
}
