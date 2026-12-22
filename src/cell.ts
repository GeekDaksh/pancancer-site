// One living cell, drawn like a stained cell under a microscope rather than a glossy object.
// No clearcoat or room reflections (those made v1 look like plastic). Every surface is a small shader:
// the membrane is see-through in the middle and bright at the edge (fresnel), the cytoplasm is full of
// drifting granules, the nucleus has clumped chromatin and a nucleolus, mitochondria have folds (cristae),
// and an endoplasmic reticulum wraps the nucleus. Everything drifts on its own, like a live cell.
import * as THREE from 'three';

export const NOISE = /* glsl */`
vec3 m289(vec3 x){return x-floor(x*(1./289.))*289.;}vec4 m289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 perm(vec4 x){return m289(((x*34.)+1.)*x);}vec4 tis(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;i=m289(i);
vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 norm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*snoise(p);p*=2.03;a*=.5;}return s;}
`;

// shared vertex shader: optional wobble along the normal, passes object position, view normal and view vector
export const VERT = (amp: number, freq: number, speed: number) => /* glsl */`
uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
void main(){
  vec3 p = position;
  float d = snoise(p*${freq.toFixed(2)} + vec3(uTime*${speed.toFixed(2)}))*${amp.toFixed(3)}
          + snoise(p*${(freq * 3.1).toFixed(2)} - vec3(uTime*${(speed * 1.6).toFixed(2)}))*${(amp * 0.33).toFixed(3)};
  p += normal*d; vP = position;
  vec4 mv = modelViewMatrix*vec4(p,1.); vV = -mv.xyz; vN = normalize(normalMatrix*normal);
  gl_Position = projectionMatrix*mv;
}`;

// shared lighting helpers for the fragment shaders: soft wrap light, no hard reflections
export const FRAG_HEAD = /* glsl */`
uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
${NOISE}
const vec3 L = normalize(vec3(-.55,.7,.55));
float wrapL(vec3 n){ return clamp((dot(n,L)+.7)/1.7, 0., 1.); }
`;
export const OUT = `\n#include <colorspace_fragment>\n`;

export function mat(vert: string, frag: string, u: Record<string, THREE.IUniform>, transparent: boolean, side: THREE.Side = THREE.FrontSide) {
  return new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, transparent, depthWrite: !transparent, side });
}

/** Hematoxylin-violet nucleus with clumped chromatin, a nucleolus and a lighter envelope rim. alpha < 1 makes it see-through. */
export function nucleusMaterial(time: { value: number }, alpha: number) {
  return mat(VERT(0.05, 2.4, 0.18), FRAG_HEAD + /* glsl */`
    uniform vec3 uDeep; uniform vec3 uLite; uniform vec3 uRim; uniform float uA;
    void main(){
      vec3 bump = vec3(snoise(vP*9.), snoise(vP*9.+5.), snoise(vP*9.-5.));
      vec3 n = normalize(vN + bump*.22), v = normalize(vV);
      float clumps = smoothstep(-.15, .45, fbm(vP*4.5 + vec3(uTime*.03)));
      float speck = smoothstep(.55, .8, snoise(vP*26.));
      vec3 c = mix(uLite, uDeep, clamp(clumps*.8 + speck*.35, 0., 1.));
      float nl = length(vP - vec3(.22,.28,.48));
      c = mix(uDeep*.55, c, smoothstep(.16, .3, nl));
      c *= .45 + .65*wrapL(n);
      float f = pow(1.-abs(dot(n,v)), 2.6);
      c = mix(c, uRim, f*.55);
      gl_FragColor = vec4(c, uA >= 1. ? 1. : uA*(.75+.25*f)); ${OUT}
    }`, { uTime: time, uA: { value: alpha }, uDeep: { value: new THREE.Color(0x2a1257) }, uLite: { value: new THREE.Color(0x8a6cc8) }, uRim: { value: new THREE.Color(0xd9cdf5) } }, alpha < 1);
}

export type CellApi = { setColour(hex: string): void; setPose(x: number, y: number, s: number, spin: number): void; thumb(hex: string): string };

export function createCell(canvas: HTMLCanvasElement, reduced: () => boolean): CellApi {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  const PR = Math.min(2, devicePixelRatio);
  renderer.setPixelRatio(PR);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); cam.position.set(0, 0, 9);

  const time = { value: 0 };
  const col = { value: new THREE.Color(0xe9849f) };              // tissue colour, eased toward target
  const group = new THREE.Group(); scene.add(group);
  const body = new THREE.Group(); group.add(body);              // breathes
  const SC = new THREE.Vector3(1.08, 0.96, 1);

  /* membrane: thin and clear in the middle, bright at the edge, with a fine bumpy texture */
  const membraneFrag = (back: boolean) => FRAG_HEAD + /* glsl */`
  uniform vec3 uCol;
  void main(){
    vec3 bump = vec3(snoise(vP*7.+uTime*.15), snoise(vP*7.+11.), snoise(vP*7.-uTime*.12));
    vec3 n = normalize(vN + bump*.16); vec3 v = normalize(vV); ${back ? 'n = -n;' : ''}
    float f = pow(1.-abs(dot(n,v)), 2.3);
    float g = fbm(vP*3.2 + vec3(0., uTime*.04, 0.));
    vec3 base = uCol*(.5+.55*wrapL(n))*(.88+.28*g);
    vec3 rim = mix(uCol, vec3(1.), .6);
    vec3 c = mix(base, rim, f*.85);
    c += pow(max(dot(n, normalize(L+v)), 0.), 14.)*.08;          // broad, dull sheen; no mirror highlight
    float a = (.13 + .72*f + .07*g) * ${back ? '.5' : '1.'};
    gl_FragColor = vec4(c, clamp(a, 0., .95));
    ${OUT}
  }`;
  const memU = { uTime: time, uCol: col };
  const memGeo = new THREE.IcosahedronGeometry(1.55, 64);
  const memBack = new THREE.Mesh(memGeo, mat(VERT(0.09, 0.65, 0.3), membraneFrag(true), memU, true, THREE.BackSide)); memBack.renderOrder = 0;
  const memFront = new THREE.Mesh(memGeo, mat(VERT(0.09, 0.65, 0.3), membraneFrag(false), memU, true)); memFront.renderOrder = 5;
  // cytoplasm body: denser in the middle where the cell is thicker
  const fill = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 48), mat(VERT(0.08, 0.65, 0.3), FRAG_HEAD + /* glsl */`
    uniform vec3 uCol;
    void main(){ vec3 n=normalize(vN), v=normalize(vV); float t=pow(abs(dot(n,v)),1.4);
      float g = fbm(vP*2.4 + vec3(uTime*.05));
      gl_FragColor = vec4(uCol*(.55+.25*g), .16 + .16*t); ${OUT} }`, memU, true));
  fill.renderOrder = 4;
  [memBack, fill, memFront].forEach((m) => { m.scale.copy(SC); body.add(m); });

  /* nucleus: hematoxylin violet with clumped chromatin, a dark nucleolus and a lighter envelope rim */
  const NUC = new THREE.Vector3(-0.12, 0.08, 0.1);
  const nucMat = nucleusMaterial(time, 1);
  const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(0.64, 48), nucMat);
  nucleus.position.copy(NUC); nucleus.scale.set(1.1, 0.92, 1); body.add(nucleus);

  /* endoplasmic reticulum: thin translucent tubes looping round the nucleus */
  const tubeFrag = FRAG_HEAD + /* glsl */`
    uniform vec3 uCol; uniform float uA;
    void main(){ vec3 n=normalize(vN), v=normalize(vV); float f=pow(1.-abs(dot(n,v)),1.6);
      vec3 c = mix(uCol, vec3(1.), .55)*(.6+.5*wrapL(n));
      gl_FragColor = vec4(c, uA*(.25+.75*f)); ${OUT} }`;
  let s = 11; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const erMat = mat(VERT(0, 1, 0), tubeFrag, { uTime: time, uCol: col, uA: { value: 0.55 } }, true);
  for (let k = 0; k < 5; k++) {
    const R = 0.82 + k * 0.08, tilt = (r() - 0.5) * 0.9, ph = r() * 6, pts: THREE.Vector3[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, rr = R + Math.sin(a * 5 + ph) * 0.05 + Math.sin(a * 11 + ph * 2) * 0.025;
      pts.push(new THREE.Vector3(Math.cos(a) * rr * 1.08, Math.sin(a * 3 + ph) * 0.12 + tilt * Math.sin(a), Math.sin(a) * rr).add(NUC));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 220, 0.014, 6, true), erMat);
    tube.renderOrder = 2; body.add(tube);
  }

  /* mitochondria with cristae folds, and clear vesicles that only show at their rim */
  const mitoMat = mat(VERT(0, 1, 0), FRAG_HEAD + /* glsl */`
    uniform vec3 uCol;
    void main(){ vec3 n=normalize(vN), v=normalize(vV);
      float folds = abs(sin(vP.y*95. + snoise(vP*11.)*2.6));
      vec3 lite = mix(uCol, vec3(.92,.55,.45), .45), dark = lite*.55;
      vec3 c = mix(dark, lite, .35 + .65*smoothstep(0.,1.,folds));
      c *= .55 + .55*wrapL(n); c = mix(c, mix(uCol, vec3(1.), .7), pow(1.-abs(dot(n,v)),2.)*.6);
      gl_FragColor = vec4(c, 1.); ${OUT} }`, { uTime: time, uCol: col }, false);
  const vesMat = mat(VERT(0, 1, 0), tubeFrag, { uTime: time, uCol: col, uA: { value: 0.8 } }, true);
  const parts: { m: THREE.Mesh; base: THREE.Vector3; ph: number; spin: THREE.Vector3 }[] = [];
  const mitoGeo = new THREE.CapsuleGeometry(0.042, 0.2, 8, 14);
  for (let k = 0; k < 30; k++) {
    const mito = k < 16, m = new THREE.Mesh(mito ? mitoGeo : new THREE.SphereGeometry(0.035 + r() * 0.05, 20, 14), mito ? mitoMat : vesMat);
    let p: THREE.Vector3;
    do { p = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).multiplyScalar(1.3); } while (p.length() > 1.28 || p.distanceTo(NUC) < 0.9);
    m.position.copy(p); m.rotation.set(r() * 3, r() * 3, r() * 3); m.renderOrder = mito ? 0 : 3;
    body.add(m); parts.push({ m, base: p.clone(), ph: r() * 6, spin: new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.4) });
  }

  /* granules: a few thousand ribosome-sized specks drifting through the cytoplasm */
  const N = 2400, gp = new Float32Array(N * 3), ga = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    let p: THREE.Vector3;
    do { p = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).multiplyScalar(1.45); } while (p.length() > 1.42 || p.distanceTo(NUC) < 0.72);
    p.multiply(SC); gp.set([p.x, p.y, p.z], i * 3); ga[i] = r();
  }
  const gGeo = new THREE.BufferGeometry(); gGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3)); gGeo.setAttribute('aR', new THREE.BufferAttribute(ga, 1));
  const granules = new THREE.Points(gGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: time, uCol: col, uPR: { value: PR } },
    vertexShader: /* glsl */`uniform float uTime; uniform float uPR; attribute float aR; varying float vR; ${NOISE}
      void main(){ vec3 p = position; float t = uTime*.12;
        p += .05*vec3(snoise(p*1.6+vec3(t,0.,0.)), snoise(p*1.6+vec3(0.,t,4.)), snoise(p*1.6+vec3(8.,0.,t)));
        vec4 mv = modelViewMatrix*vec4(p,1.); vR = aR;
        gl_PointSize = (1.4 + aR*aR*3.6) * uPR * (9./-mv.z); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`uniform vec3 uCol; varying float vR;
      void main(){ float d = length(gl_PointCoord-.5); float a = smoothstep(.5,.15,d);
        vec3 c = vR > .82 ? mix(uCol, vec3(1.), .7) : uCol*.42;
        gl_FragColor = vec4(c, a*(vR > .82 ? .75 : .5)); ${OUT} }`,
  }));
  granules.renderOrder = 3; body.add(granules);

  let w = 0, h = 0;
  const resize = () => { w = canvas.clientWidth; h = canvas.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);

  const target = new THREE.Color(0xe9849f);
  const pose = { x: 0, y: 0, s: 1, spin: 0 }, cur = { x: 0, y: 0, s: 1 };
  const clock = new THREE.Clock();
  const animate = (t: number) => {
    body.scale.setScalar(1 + Math.sin(t * 0.9) * 0.012);                               // slow breathing
    for (const p of parts) {                                                           // organelles jostle on their own
      p.m.position.set(p.base.x + Math.sin(t * 0.7 + p.ph) * 0.045, p.base.y + Math.sin(t * 0.53 + p.ph * 2) * 0.045, p.base.z + Math.sin(t * 0.61 + p.ph * 3) * 0.045);
      p.m.rotation.x += p.spin.x * 0.01; p.m.rotation.y += p.spin.y * 0.01; p.m.rotation.z += p.spin.z * 0.01;
    }
    granules.rotation.y = t * 0.035;                                                   // cytoplasm slowly streams round
  };
  const loop = () => {
    const dt = Math.min(0.05, clock.getDelta()), still = reduced();
    if (!still) time.value += dt;
    const k = still ? 1 : 1 - Math.exp(-dt * 5);
    col.value.lerp(target, k);
    cur.x += (pose.x - cur.x) * k; cur.y += (pose.y - cur.y) * k; cur.s += (pose.s - cur.s) * k;
    group.position.set(cur.x, cur.y, 0); group.scale.setScalar(cur.s);
    group.rotation.y = pose.spin + (still ? 0 : time.value * 0.12);
    group.rotation.x = 0.3 + (still ? 0 : Math.sin(time.value * 0.35) * 0.07);
    if (!still) animate(time.value);
    if (canvas.style.opacity !== '0') renderer.render(scene, cam);
    requestAnimationFrame(loop);
  };
  loop();

  const tcam = new THREE.PerspectiveCamera(30, 1, 0.1, 50); tcam.position.set(0, 0, 7.4);
  return {
    setColour(hex) { target.set(hex); },
    setPose(x, y, sc, spin) { pose.x = x; pose.y = y; pose.s = sc; pose.spin = spin; },
    thumb(hex) {
      const keep = { c: col.value.clone(), p: group.position.clone(), s: group.scale.clone(), r: group.rotation.clone() };
      col.value.set(hex); group.position.set(0, 0, 0); group.scale.setScalar(1); group.rotation.set(0.3, 0.6, 0);
      renderer.setPixelRatio(1); renderer.setSize(240, 240, false);
      renderer.render(scene, tcam); const url = canvas.toDataURL('image/png');
      renderer.setPixelRatio(PR); renderer.setSize(w, h, false);
      col.value.copy(keep.c); group.position.copy(keep.p); group.scale.copy(keep.s); group.rotation.copy(keep.r);
      return url;
    },
  };
}
