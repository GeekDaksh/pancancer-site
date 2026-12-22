// Scroll story inside the cell, drawn in the same microscope style as the hero cell.
// p = 0 to 1 is the section's scroll progress:
//   0.00-0.30  we move into the nucleus; chromatin fibres surround us
//   0.28-0.45  one fibre resolves into a DNA double helix
//   0.45-0.74  RNA polymerase opens the helix and builds an RNA copy of the gene
//   0.74-0.96  more RNA copies drift away: busy genes make many, quiet genes few
import * as THREE from 'three';
import { nucleusMaterial, mat, VERT, FRAG_HEAD, OUT } from './cell';

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const seg = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Matte material with a soft bright rim: reads as a stained structure, not plastic. */
function soft(color: number) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.66, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', `#include <dithering_fragment>
      float fr = pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.2);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1., .94, .97), fr*.42);`);
  };
  return m;
}

export function createInside(canvas: HTMLCanvasElement, reduced: () => boolean) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 80); cam.position.set(0, 0, 9);
  const key = new THREE.DirectionalLight(0xfff4f0, 2.3); key.position.set(-3, 4, 6); scene.add(key);
  const fill = new THREE.DirectionalLight(0xc9b6f2, 0.9); fill.position.set(4, -2, 3); scene.add(fill);
  scene.add(new THREE.AmbientLight(0xffffff, 0.45));
  const time = { value: 0 };
  let s = 21; const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);

  /* the nucleus we move into */
  const nucMat = nucleusMaterial(time, 0.97);
  const nucleus = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4, 64), nucMat); scene.add(nucleus);

  /* chromatin: loose fibres around us once we are inside */
  const fibreMat = mat(VERT(0, 1, 0), FRAG_HEAD + /* glsl */`
    uniform float uA;
    void main(){ vec3 n=normalize(vN), v=normalize(vV); float f=pow(1.-abs(dot(n,v)),1.5);
      vec3 c = mix(vec3(.30,.20,.55), vec3(.85,.80,1.), f)*(.6+.5*wrapL(n));
      gl_FragColor = vec4(c, uA*(.35+.65*f)); ${OUT} }`, { uTime: time, uA: { value: 0 } }, true);
  const chromatin = new THREE.Group(); scene.add(chromatin);
  for (let k = 0; k < 60; k++) {
    let p = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(5);
    const pts = [p.clone()];
    for (let i = 0; i < 16; i++) { p = p.clone().add(new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.1)); if (p.length() > 3.2) p.multiplyScalar(0.8); pts.push(p); }
    chromatin.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.016 + r() * 0.018, 6), fibreMat));
  }

  /* DNA: two sugar-phosphate backbones and base pairs, as instanced beads and rods */
  const NBP = 84, RISE = 0.34, R = 1, PER = 7, TW = (2 * Math.PI) / 10.5, OFF = Math.PI * 0.78;
  const BASES = 'ACGT', PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
  const COL: Record<string, string> = { A: '#E9849F', T: '#F2D9A6', U: '#F7E5C2', G: '#9C86E8', C: '#E8A07A' };
  const seqA = Array.from({ length: NBP }, () => BASES[Math.floor(r() * 4)]);
  const helix = new THREE.Group(); scene.add(helix);
  const beadGeo = new THREE.SphereGeometry(0.14, 18, 12), slabGeo = new THREE.BoxGeometry(1, 0.075, 0.3, 1, 1, 1);
  const back = new THREE.InstancedMesh(beadGeo, soft(0xffffff), NBP * PER * 2);       // backbone: beads close enough to read as one tube
  const slabs = new THREE.InstancedMesh(slabGeo, soft(0xffffff), NBP * 2);              // bases: flat slabs that meet in the middle
  const c = new THREE.Color();
  for (let i = 0; i < NBP * PER * 2; i++) back.setColorAt(i, c.set(i % 2 ? '#EADBE3' : '#F7EDF1'));
  for (let i = 0; i < NBP; i++) { slabs.setColorAt(i, c.set(COL[seqA[i]])); slabs.setColorAt(NBP + i, c.set(COL[PAIR[seqA[i]]])); }
  helix.add(back, slabs);

  /* RNA: one copy built along the template, then many finished copies drifting away */
  const rnaSug = new THREE.InstancedMesh(beadGeo, soft(0xf6c3d3), NBP), rnaRod = new THREE.InstancedMesh(slabGeo, soft(0xffffff), NBP);
  for (let i = 0; i < NBP; i++) rnaRod.setColorAt(i, c.set(COL[seqA[i] === 'A' ? 'U' : PAIR[seqA[i]]]));
  helix.add(rnaSug, rnaRod);
  const COPIES = 16, LEN = 16;
  const copies = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 14, 10), soft(0xffffff), COPIES * LEN);
  const cdir = Array.from({ length: COPIES }, () => new THREE.Vector3((r() - 0.5) * 1.6, (r() - 0.5) * 1.6, 0.1 + r() * 0.35).normalize());
  const corg = Array.from({ length: COPIES }, () => (r() - 0.5) * NBP * RISE * 0.8);
  for (let i = 0; i < COPIES * LEN; i++) copies.setColorAt(i, c.set(COL['AUGC'[Math.floor(r() * 4)]]));
  helix.add(copies);

  /* RNA polymerase: a soft translucent enzyme sitting on the open bubble */
  const polMat = mat(VERT(0.12, 1.3, 0.5), FRAG_HEAD + /* glsl */`
    uniform float uA;
    void main(){ vec3 n=normalize(vN+.15*vec3(snoise(vP*5.),snoise(vP*5.+3.),snoise(vP*5.-3.))), v=normalize(vV);
      float f=pow(1.-abs(dot(n,v)),2.);
      vec3 c = mix(vec3(.45,.33,.75), vec3(.92,.88,1.), f)*(.6+.5*wrapL(n));
      gl_FragColor = vec4(c, uA*(.12+.6*f)); ${OUT} }`, { uTime: time, uA: { value: 0 } }, true);
  const pol = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 32), polMat); pol.scale.set(1.25, 1, 1); pol.renderOrder = 3; helix.add(pol);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const at = (i: number, ang: number, rad: number) => new THREE.Vector3((i - NBP / 2) * RISE, rad * Math.cos(ang), rad * Math.sin(ang));
  const put = (m: THREE.InstancedMesh, k: number, p: THREE.Vector3, sc = 1) => { M.compose(p, Q.identity(), S.setScalar(sc)); m.setMatrixAt(k, M); };
  const AX = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  const rod = (m: THREE.InstancedMesh, k: number, a: THREE.Vector3, b: THREE.Vector3, sc = 1) => {   // flat slab from a to b, lying across the helix axis
    V.subVectors(b, a); const len = V.length() * sc; if (len < 1e-4) { M.makeScale(0, 0, 0); m.setMatrixAt(k, M); return; }
    V.normalize(); Y.copy(AX).addScaledVector(V, -AX.dot(V)).normalize(); Z.crossVectors(V, Y);
    M.makeBasis(V.clone().multiplyScalar(len), Y.multiplyScalar(sc), Z.multiplyScalar(sc)); M.setPosition(a.clone().add(b).multiplyScalar(0.5)); m.setMatrixAt(k, M);
  };

  let w = 0, h = 0;
  const resize = () => { w = canvas.clientWidth; h = canvas.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  resize(); addEventListener('resize', resize);

  const draw = (p: number) => {
    const t = time.value, narrow = w < 760;
    // 1. into the nucleus
    const enter = ease(seg(p, 0, 0.3));
    nucleus.scale.setScalar(lerp(0.55, 5.2, enter)); nucleus.rotation.y = t * 0.05;
    (nucMat.uniforms.uA as THREE.IUniform).value = lerp(0.97, 0, seg(p, 0.16, 0.3));
    nucleus.visible = p < 0.3;
    (fibreMat.uniforms.uA as THREE.IUniform).value = seg(p, 0.12, 0.24) * (1 - seg(p, 0.34, 0.46));
    chromatin.scale.setScalar(lerp(0.5, 1.6, enter)); chromatin.rotation.set(t * 0.02, t * 0.03, 0);
    chromatin.visible = p > 0.1 && p < 0.47;
    // 2. the helix condenses out of the fibres
    const form = ease(seg(p, 0.28, 0.44));
    helix.visible = p > 0.28;
    helix.scale.setScalar((narrow ? 0.56 : 0.82) * lerp(0.3, 1, form));
    helix.rotation.set(lerp(1.2, 0.18, form), lerp(-0.6, -0.25, form), narrow ? -1.15 : 0.08);
    helix.position.set(narrow ? 0.2 : 0.3, narrow ? 0.7 : 0.55, 0);
    const spin = t * 0.25 + p * 3;
    // 3. transcription: the polymerase walks along, opening a bubble; RNA forms on the template
    const tr = seg(p, 0.45, 0.74), s0 = 6, cpos = s0 + tr * (NBP - s0 - 8);
    pol.visible = tr > 0 && tr < 1; (polMat.uniforms.uA as THREE.IUniform).value = Math.min(seg(p, 0.45, 0.5), 1 - seg(p, 0.72, 0.76));
    pol.position.copy(at(cpos, 0, 0)).add(new THREE.Vector3(0, 0.55, 0));
    const exit = cpos - 5;
    const openAt = (i: number) => (tr > 0 && tr < 1 ? ease(clamp(1 - Math.abs(i - cpos) / 5.5)) : 0);
    const lift = (p0: THREE.Vector3, o: number) => p0.add(new THREE.Vector3(0, 1.35 * o + p0.y * 0.5 * o, 0.4 * o + p0.z * 0.5 * o));
    for (let j = 0; j < NBP * PER; j++) {
      const fi = j / PER, th = fi * TW + spin;
      put(back, j, at(fi, th, R)); put(back, NBP * PER + j, lift(at(fi, th + OFF, R), openAt(fi)));
    }
    for (let i = 0; i < NBP; i++) {
      const th = i * TW + spin, open = openAt(i);
      const a = at(i, th, R * 0.96), b0 = at(i, th + OFF, R * 0.96), b = lift(b0.clone(), open);
      const mid = a.clone().lerp(b0, 0.49), mid2 = a.clone().lerp(b0, 0.51);
      rod(slabs, i, a, open > 0.05 ? a.clone().lerp(b0, 0.36) : mid);
      rod(slabs, NBP + i, b, open > 0.05 ? b.clone().lerp(b.clone().add(a.clone().sub(b0)), 0.3) : mid2);
      // RNA nucleotides: none ahead of the polymerase, paired inside the bubble, peeling away behind it
      let made = tr > 0 && i >= s0 && i <= cpos;
      if (made) {
        let q: THREE.Vector3, stubTo: THREE.Vector3;
        if (i > exit) { q = at(i, th + OFF * 0.92, R * 0.9); stubTo = a.clone().lerp(b0, 0.42); }
        else {
          const k = exit - i, e = at(exit, exit * TW + spin + OFF, R);
          q = e.add(new THREE.Vector3(-k * 0.16, 0.45 + k * 0.3, Math.sin(k * 0.6 + t) * 0.35 + k * 0.05));
          stubTo = q.clone().add(new THREE.Vector3(0.12, -0.32, 0.1));
        }
        put(rnaSug, i, q); rod(rnaRod, i, q, stubTo);
      } else { put(rnaSug, i, V.set(0, 0, 0), 0); rod(rnaRod, i, V.set(0, 0, 0), new THREE.Vector3(0, 0.01, 0), 0); }
    }
    // 4. finished copies drift away, one after another
    const cp = seg(p, 0.74, 0.97);
    for (let k = 0; k < COPIES; k++) {
      const age = clamp(cp * 1.6 - (k / COPIES) * 0.7), d = cdir[k];
      const side = new THREE.Vector3().crossVectors(d, UP).normalize();
      for (let j = 0; j < LEN; j++) {
        const base = new THREE.Vector3(corg[k], 0.4, 0.3).addScaledVector(d, 1.0 + age * 4.2 + j * 0.15).addScaledVector(side, Math.sin(j * 0.7 + t + k) * 0.25);
        put(copies, k * LEN + j, base, age > 0 ? ease(clamp(age * 3 - j * 0.05)) : 0);
      }
    }
    [back, slabs, rnaSug, rnaRod, copies].forEach((m) => (m.instanceMatrix.needsUpdate = true));
    cam.position.x = Math.sin(t * 0.1) * 0.5; cam.position.y = Math.cos(t * 0.08) * 0.3; cam.lookAt(0, 0, 0);
    renderer.render(scene, cam);
  };

  let progress = 0, visible = false, raf = 0, last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!reduced()) time.value += dt;
    draw(progress);
    raf = visible ? requestAnimationFrame(loop) : 0;
  };
  return {
    setProgress(p: number) { progress = p; if (!raf) draw(p); },
    setVisible(v: boolean) { visible = v; if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(loop); } },
  };
}
