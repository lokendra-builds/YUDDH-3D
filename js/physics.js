import * as THREE from 'three';

// Lightweight secondary motion for the realistic (Rocketbox) fighters, driven from RealSkin.update():
//  * ponytail  - BIJLI's modelled ponytail is re-skinned onto a 6-bone chain (child of Bip01_Head)
//                simulated as a verlet rope (gravity, head inertia, neck/shoulder/back sphere
//                collisions, soft shape memory), plus a bundle of alpha-tested strand cards.
//  * jiggle    - spring-damper offsets per region (hood rim, hoodie hem, vest flaps, trunks hem,
//                chest / belly / thigh flesh) applied in the vertex shader, weighted per vertex by
//                skin weights + geometric masks; driven by anchor acceleration and by hits.
//  * ragdoll   - verlet particles on the key joints with distance constraints, braces, joint
//                limits and a ground plane; overrides the retargeted bone rotations with a weight
//                that ramps with the fighter state ('air' -> 'down'/'ko' -> 'getup').
// Everything is visual only: Fighter.pos and the hidden mannequin (hit boxes, camera) are untouched.

const DT = 1 / 60;
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const _v = new V3(), _v2 = new V3(), _v3 = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4();
const _id = new Q();
const finite = v => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

// ------------------------------------------------------------------ per-avatar config (model-space cm)
// cloth regions (4..7 of the jiggle slots); flesh regions 0..3 are generic
const CLOTH = {
  Male_Adult_18: [   // KAAL: hood (rim weighted), hoodie hem
    { name: 'hood', anchor: 'Bip01_Head', w: 16, z: 0.28, gain: 0.32, max: 0.016, hit: 0.18,
      mask: (p, W, R, body) => body * W('Bip01_Head') * (0.35 + 0.65 * sstep(R.Bip01_Head.z - 2, R.Bip01_Head.z + 8, p.z)) },
    { name: 'hem', anchor: 'Bip01_Pelvis', w: 13, z: 0.22, gain: 0.4, max: 0.022, hit: 0.3,
      mask: (p, W, R, body) => body * (W('Bip01_Pelvis') + W('Bip01_Spine')) * sstep(89, 92, p.y) * (1 - sstep(94, 104, p.y)) },
  ],
  Male_Adult_05: [   // GAJRAJ: open vest front flaps (L/R) + back hem
    { name: 'vestA', anchor: 'Bip01_Spine1', side: 1, w: 10, z: 0.2, gain: 0.45, max: 0.022, hit: 0.4, mask: vestMask(1) },
    { name: 'vestB', anchor: 'Bip01_Spine1', side: -1, w: 10.5, z: 0.2, gain: 0.45, max: 0.022, hit: 0.4, mask: vestMask(-1) },
    { name: 'vestBack', anchor: 'Bip01_Pelvis', w: 12, z: 0.24, gain: 0.35, max: 0.018, hit: 0.25,
      mask: (p, W, R, body) => body * (W('Bip01_Pelvis') + W('Bip01_Spine')) * (1 - sstep(R.Bip01_Spine.z - 6, R.Bip01_Spine.z - 2, p.z)) * sstep(83, 86, p.y) * (1 - sstep(88, 100, p.y)) },
  ],
  Sports_Male_01: [  // VEER: trunks hem per leg
    { name: 'hemL', anchor: 'Bip01_L_Thigh', w: 17, z: 0.25, gain: 0.3, max: 0.012, hit: 0.18, mask: hemMask('L') },
    { name: 'hemR', anchor: 'Bip01_R_Thigh', w: 17.5, z: 0.25, gain: 0.3, max: 0.012, hit: 0.18, mask: hemMask('R') },
  ],
};
function vestMask(side) {
  return (p, W, R, body) => {
    const zc = R.Bip01_Spine1.z;
    const front = sstep(zc - 1, zc + 5, p.z);
    const lat = sstep(1.5, 8, p.x * side);
    const h = sstep(83, 86.5, p.y) * (1 - sstep(96, 126, p.y));
    return body * Math.min(1, W('Bip01_Spine') + W('Bip01_Spine1') + W('Bip01_Pelvis') + 0.6 * W('Bip01_Spine2')) * front * lat * h;
  };
}
function hemMask(S) {
  return (p, W, R, body) => {
    const sx = Math.sign(R[`Bip01_${S}_Thigh`].x) || 1;
    return body * sstep(-1.5, 2.5, p.x * sx) * sstep(75.5, 78.5, p.y) * (1 - sstep(80, 87, p.y));
  };
}
const FLESH = [
  { name: 'chest', anchor: 'Bip01_Spine2', w: 26, z: 0.16, gain: 0.25, max: 0.007, hit: 0.32 },
  { name: 'belly', anchor: 'Bip01_Spine', w: 22, z: 0.18, gain: 0.25, max: 0.01, hit: 0.36 },
  { name: 'thighL', anchor: 'Bip01_L_Thigh', w: 24, z: 0.18, gain: 0.22, max: 0.008, hit: 0.26 },
  { name: 'thighR', anchor: 'Bip01_R_Thigh', w: 24.5, z: 0.18, gain: 0.22, max: 0.008, hit: 0.26 },
];

// ragdoll joints: [key, bone, radius (m), headOffset?]
const JOINTS = [
  ['pel', 'Bip01_Pelvis', 0.11], ['chest', 'Bip01_Spine2', 0.12], ['neck', 'Bip01_Neck', 0.06], ['head', 'Bip01_Head', 0.1],
  ['shL', 'Bip01_L_UpperArm', 0.06], ['elL', 'Bip01_L_Forearm', 0.05], ['haL', 'Bip01_L_Hand', 0.045],
  ['shR', 'Bip01_R_UpperArm', 0.06], ['elR', 'Bip01_R_Forearm', 0.05], ['haR', 'Bip01_R_Hand', 0.045],
  ['hipL', 'Bip01_L_Thigh', 0.08], ['knL', 'Bip01_L_Calf', 0.06], ['ftL', 'Bip01_L_Foot', 0.05],
  ['hipR', 'Bip01_R_Thigh', 0.08], ['knR', 'Bip01_R_Calf', 0.06], ['ftR', 'Bip01_R_Foot', 0.05],
];
// [a, b, stiffness]
const LINKS = [
  ['pel', 'chest', 1], ['chest', 'neck', 1], ['neck', 'head', 1],
  ['chest', 'shL', 1], ['chest', 'shR', 1], ['neck', 'shL', 1], ['neck', 'shR', 1], ['shL', 'shR', 1],
  ['shL', 'elL', 1], ['elL', 'haL', 1], ['shR', 'elR', 1], ['elR', 'haR', 1],
  ['pel', 'hipL', 1], ['pel', 'hipR', 1], ['hipL', 'hipR', 1],
  ['hipL', 'knL', 1], ['knL', 'ftL', 1], ['hipR', 'knR', 1], ['knR', 'ftR', 1],
  // torso braces (spine bends a little), neck braces
  ['shL', 'hipL', 0.5], ['shR', 'hipR', 0.5], ['shL', 'hipR', 0.35], ['shR', 'hipL', 0.35],
  ['chest', 'hipL', 0.6], ['chest', 'hipR', 0.6], ['pel', 'shL', 0.4], ['pel', 'shR', 0.4],
  ['head', 'chest', 0.45], ['head', 'shL', 0.3], ['head', 'shR', 0.3],
];
const RAG_STATES = ['air', 'down', 'ko'];

// ------------------------------------------------------------------------------------------
export class SkinPhysics {
  constructor(skin, id) {
    this.skin = skin;
    this.id = id;
    skin.model.traverse(o => { if (o.isSkinnedMesh && !this.mesh) this.mesh = o; });
    if (!this.mesh) return;
    // clones share the loaded geometry: give this fighter its own (skin weights / jiggle masks change)
    this.mesh.geometry = this.mesh.geometry.clone();
    skin.model.updateMatrixWorld(true);
    // rest positions of every bone in model space (bones are still in bind pose here)
    this.R = {};
    for (const [n, b] of Object.entries(skin.bones)) {
      const p = skin.model.worldToLocal(b.getWorldPosition(new V3()));
      this.R[n] = p;
    }
    this.unit = skin.model.getWorldScale(new V3()).x;   // metres per model unit (cm)
    this.lastKey = null;
    this.ragW = 0;
    try { this.setupPonytail(); } catch (e) { console.warn('ponytail failed', e); this.pony = null; }
    try { this.setupJiggle(); } catch (e) { console.warn('jiggle failed', e); this.jig = null; }
    this.setupRagdoll();
  }

  // ============================================================ ponytail
  setupPonytail() {
    if (this.id !== 'Sports_Female_02') return;
    const mesh = this.mesh, g = mesh.geometry, sk = mesh.skeleton;
    const hi = sk.bones.findIndex(b => b.name === 'Bip01_Head');
    if (hi < 0) return;
    const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const head = sk.bones[hi];
    const toModel = mesh.matrix, toGeo = mesh.matrix.clone().invert();
    // geometry -> head-local (rest), through the skeleton's own bind data
    const g2h = sk.boneInverses[hi].clone().multiply(mesh.bindMatrix);
    const h2g = g2h.clone().invert();
    const sel = [];
    const p = new V3();
    for (let i = 0; i < P.count; i++) {
      let hw = 0;
      for (let k = 0; k < 4; k++) if (SI.getComponent(i, k) === hi) hw += SW.getComponent(i, k);
      if (hw < 0.75) continue;
      p.fromBufferAttribute(P, i).applyMatrix4(toModel);
      if (Math.abs(p.x) > 9) continue;
      if ((p.y < 151 && p.z < -13.5) || (p.y < 153.5 && p.z < -16.5)) sel.push(i);
    }
    if (sel.length < 30) return;
    // chain polyline (model space): tie point -> centroids along the hang direction
    const tie = new V3(0, 152, -14.5);
    let tip = null, minY = Infinity;
    const mp = sel.map(i => new V3().fromBufferAttribute(P, i).applyMatrix4(toModel));
    for (const q of mp) if (q.y < minY) { minY = q.y; tip = q; }
    const tipC = new V3(); let nt = 0;
    for (const q of mp) if (q.y < minY + 2.5) { tipC.add(q); nt++; }
    tipC.divideScalar(nt);
    const axis = tipC.clone().sub(tie); const alen = axis.length(); axis.normalize();
    const NS = 6;
    const pts = [tie.clone()];
    for (let k = 1; k <= NS; k++) {
      const a = (k - 0.5) / NS, b = Math.min(1.01, (k + 0.5) / NS);
      const c = new V3(); let n = 0;
      for (const q of mp) { const t = _v.copy(q).sub(tie).dot(axis) / alen; if (t >= a && t < b) { c.add(q); n++; } }
      pts.push(n ? c.divideScalar(n) : tie.clone().addScaledVector(axis, alen * k / NS));
    }
    pts[NS].lerp(tipC, 0.5).addScaledVector(axis, 1.5);   // a little past the last strands
    pts.forEach(q => { q.x *= 0.3; });                        // keep it centred
    // head-local rest points
    const hl = pts.map(q => q.clone().applyMatrix4(toGeo).applyMatrix4(g2h));
    // chain bones
    const bones = [], inv = [];
    let parent = head;
    for (let k = 0; k < NS; k++) {
      const b = new THREE.Bone(); b.name = `Pony_${k}`;
      b.position.copy(k === 0 ? hl[0] : hl[k].clone().sub(hl[k - 1]));
      parent.add(b); parent = b; bones.push(b);
      inv.push(new THREE.Matrix4().makeTranslation(-hl[k].x, -hl[k].y, -hl[k].z).multiply(sk.boneInverses[hi]));
    }
    const base = sk.bones.length;
    const nsk = new THREE.Skeleton([...sk.bones, ...bones], [...sk.boneInverses, ...inv]);
    mesh.bind(nsk, mesh.bindMatrix);
    sk.dispose();
    // param along the chain (geometry space polyline)
    const gp = pts.map(q => q.clone().applyMatrix4(toGeo));
    const paramOf = q => {
      let best = Infinity, s = 0;
      for (let k = 0; k < NS; k++) {
        const a = gp[k], d = _v2.copy(gp[k + 1]).sub(a); const L2 = d.lengthSq();
        const t = Math.min(1, Math.max(0, _v3.copy(q).sub(a).dot(d) / L2));
        const dist = _v3.copy(a).addScaledVector(d, t).distanceToSquared(q);
        if (dist < best) { best = dist; s = k + t; }
      }
      return s;
    };
    // tent weights: Pony_j centred at j+0.5; head (j = -1) near the tie
    const chainW = s => {
      const u = s - 0.5, i = Math.floor(u), f = u - i;
      const out = [];
      const idx = j => (j < 0 ? hi : base + Math.min(NS - 1, j));
      if (i >= NS - 1) return [[idx(NS - 1), 1]];
      out.push([idx(i), 1 - f], [idx(i + 1), f]);
      return out;
    };
    this.ponyParam = new Float32Array(P.count).fill(-1);
    for (const i of sel) {
      const s = paramOf(_v.fromBufferAttribute(P, i));
      this.ponyParam[i] = s;
      const ws = [0, 1, 2, 3].map(k => [SI.getComponent(i, k), SW.getComponent(i, k)]);
      let hw = 0; const rest = [];
      for (const [b, w] of ws) { if (b === hi) hw += w; else if (w > 0) rest.push([b, w]); }
      const merged = new Map(rest.map(([b, w]) => [b, w]));
      for (const [b, w] of chainW(s)) merged.set(b, (merged.get(b) ?? 0) + w * hw);
      const arr = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
      const sum = arr.reduce((a, [, w]) => a + w, 0) || 1;
      for (let k = 0; k < 4; k++) { SI.setComponent(i, k, arr[k]?.[0] ?? 0); SW.setComponent(i, k, (arr[k]?.[1] ?? 0) / sum); }
    }
    SI.needsUpdate = true; SW.needsUpdate = true;

    const L = [];
    for (let k = 0; k < NS; k++) L.push(hl[k + 1].distanceTo(hl[k]));
    this.pony = {
      head, bones, hl, NS, L, base, dirs: [],
      x: [], xp: [], init: false,
      ks: [0, 0.07, 0.045, 0.03, 0.02, 0.014, 0.01],
    };
    for (let k = 0; k < NS; k++) this.pony.dirs.push(hl[k + 1].clone().sub(hl[k]).normalize());
    // collision spheres: [bone, model-space centre offset (cm) from that bone, nominal radius (cm)]
    const R = this.R;
    const sph = [
      ['Bip01_Head', new V3(0, 8, 0), 9.5],
      ['Bip01_Neck', new V3(0, 3, -1), 6],
      ['Bip01_Spine2', new V3(0, 2, -5), 12],
      ['Bip01_L_Clavicle', null, 6.5], ['Bip01_R_Clavicle', null, 6.5],
    ];
    this.pony.spheres = [];
    for (const [bn, off, r0] of sph) {
      const b = this.skin.bones[bn]; if (!b) continue;
      let c = R[bn].clone();
      if (off) c.add(off);
      else { const ua = R[bn.replace('Clavicle', 'UpperArm')]; if (ua) c.lerp(ua, 0.6); c.z -= 3; }
      // shrink so the rest chain sits outside (it drapes against the neck)
      let r = r0;
      for (let k = 1; k <= NS; k++) r = Math.min(r, c.distanceTo(pts[k]) - 1.4);
      if (r < 2) continue;
      const local = b.worldToLocal(this.skin.model.localToWorld(c.clone()));
      this.pony.spheres.push({ b, local, r: r * this.unit, w: new V3() });
    }
    this.addStrandCards(gp, g2h, h2g);
  }

  // bundle of alpha-tested strand cards around the modelled ponytail, skinned to the same chain
  addStrandCards(gp, g2h, h2g) {
    const pony = this.pony, mesh = this.mesh, NS = pony.NS, base = pony.base;
    const hiIdx = mesh.skeleton.bones.indexOf(pony.head);
    const SUB = 3, rows = NS * SUB + 1;
    const pos = [], nrm = [], uv = [], si = [], sw = [], idx = [];
    const cards = [];
    const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
    for (let c = 0; c < 14; c++) {
      const ang = (c / 14) * Math.PI * 2 + rnd() * 0.3;
      cards.push({ ang, rad: 2.4 + rnd() * 1.4, w: 1.6 + rnd() * 1.2, s0: 0.25 + rnd() * 0.3, s1: NS - rnd() * 0.8, tw: rnd() * 0.6 - 0.3, id: c });
    }
    const pt = s => { const k = Math.min(NS - 1, Math.floor(s)), f = s - k; return gp[k].clone().lerp(gp[k + 1], f); };
    const tan = s => { const k = Math.min(NS - 1, Math.floor(s)); return gp[k + 1].clone().sub(gp[k]).normalize(); };
    const up = new V3(0, 0, 1);    // geometry space z = up
    for (const cd of cards) {
      const start = pos.length / 3;
      for (let r = 0; r < rows; r++) {
        const t = r / (rows - 1);
        const s = cd.s0 + (cd.s1 - cd.s0) * t;
        const c = pt(s), T = tan(s);
        const side = new V3().crossVectors(T, up); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize();
        const back = new V3().crossVectors(side, T).normalize();
        // radial placement; bundle narrows a bit at the tie and the tip
        const taper = (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, s / NS * 1.15 + 0.05))) ;
        const dirR = side.clone().multiplyScalar(Math.cos(cd.ang)).addScaledVector(back, Math.sin(cd.ang));
        const dirT = side.clone().multiplyScalar(-Math.sin(cd.ang + cd.tw)).addScaledVector(back, Math.cos(cd.ang + cd.tw));
        const ctr = c.clone().addScaledVector(dirR, cd.rad * taper);
        const hw = cd.w * (1 - 0.75 * t * t) * 0.5;
        for (const e of [-1, 1]) {
          const q = ctr.clone().addScaledVector(dirT, e * hw);
          pos.push(q.x, q.y, q.z); nrm.push(dirR.x, dirR.y, dirR.z);
          uv.push((e + 1) * 0.5 + cd.id * 1.37, t);
          // weights
          const u = s - 0.5, i = Math.floor(u), f = u - i;
          const ix = j => (j < 0 ? hiIdx : base + Math.min(NS - 1, j));
          if (i >= NS - 1) { si.push(ix(NS - 1), 0, 0, 0); sw.push(1, 0, 0, 0); }
          else { si.push(ix(i), ix(i + 1), 0, 0); sw.push(1 - f, f, 0, 0); }
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        const a = start + r * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    geo.setIndex(idx);
    const uHairCol = { value: new THREE.Color(0.035, 0.026, 0.022) };
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.55, metalness: 0, sheen: 0.2, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x3a3028),
      specularIntensity: 0.3, alphaTest: 0.5, side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uHairCol = uHairCol;
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec3 uHairCol;\nfloat ph(float x){ return fract(sin(x * 127.1) * 43758.5453); }`)
        .replace('#include <alphatest_fragment>', `
          {
            // strands across the card: cells of random width, tapering + ending at random lengths
            float sx = vUv.x * 26.0; float cell = floor(sx); float fx = fract(sx);
            float len = 0.55 + 0.45 * ph(cell + 3.1);
            float w = 0.5 * (1.0 - smoothstep(len * 0.7, len, vUv.y));
            float strand = 1.0 - smoothstep(w * 0.6, w, abs(fx - 0.5 + (ph(cell) - 0.5) * 0.3));
            float edge = smoothstep(0.0, 0.08, fract(vUv.x)) * smoothstep(1.0, 0.92, fract(vUv.x));
            diffuseColor.a = strand * edge * step(0.15, ph(cell + 9.7) + 0.2);
            diffuseColor.rgb *= uHairCol * mix(0.55, 1.15, ph(cell + 1.7)) * mix(0.7, 1.0, vUv.y);
          }
          #include <alphatest_fragment>`);
    };
    mat.customProgramCacheKey = () => 'ponycards';
    mat.defines = { USE_UV: '' };
    const cm = new THREE.SkinnedMesh(geo, mat);
    cm.name = 'ponyCards';
    cm.position.copy(mesh.position); cm.quaternion.copy(mesh.quaternion); cm.scale.copy(mesh.scale);
    cm.bindMode = mesh.bindMode;
    cm.bind(mesh.skeleton, mesh.bindMatrix);
    cm.frustumCulled = false; cm.castShadow = true; cm.receiveShadow = true;
    mesh.parent.add(cm);
    pony.cards = { mesh: cm, mat, uHairCol, listed: false };   // joins skin.mats on the first step (after addSkinShading)
    void g2h; void h2g;
  }

  stepPonytail(dt) {
    const P = this.pony; if (!P) return;
    const head = P.head;
    // follow the shell hair colour (wardrobe tints included)
    const hc = this.skin.hair?.uniforms?.uHairCol;
    if (P.cards && !P.cards.listed) { P.cards.listed = true; this.skin.mats.push(P.cards.mat); }
    if (hc && P.cards) P.cards.uHairCol.value = hc.value;
    head.updateWorldMatrix(true, false);
    const hm = head.matrixWorld;
    const rest = k => _v.copy(P.hl[k]).applyMatrix4(hm);
    const NS = P.NS;
    if (!P.init || rest(0).distanceTo(P.x[0]) > 0.6) {
      P.x = []; P.xp = [];
      for (let k = 0; k <= NS; k++) { P.x.push(rest(k).clone()); P.xp.push(rest(k).clone()); }
      P.init = true;
    }
    const L = P.L.map(l => l * this.unit);
    if (dt > 0) {
      const root = rest(0).clone();
      const dRoot = root.clone().sub(P.x[0]);
      P.x[0].copy(root); P.xp[0].copy(root);
      for (const s of P.spheres) s.w.copy(s.local).applyMatrix4(s.b.matrixWorld);
      const grav = -9.81 * 1.5 * dt * dt;
      for (let k = 1; k <= NS; k++) {
        const x = P.x[k], xp = P.xp[k];
        // partial carry with the head (keeps big launches / ragdoll from stretching the hair)
        const carry = 0.35;
        x.addScaledVector(dRoot, carry); xp.addScaledVector(dRoot, carry);
        _v2.copy(x).sub(xp).multiplyScalar(0.955);
        if (_v2.length() > 0.12) _v2.setLength(0.12);
        xp.copy(x);
        x.add(_v2); x.y += grav;
        // soft shape memory towards the styled rest drape
        x.lerp(rest(k), P.ks[k]);
      }
      for (let it = 0; it < 4; it++) {
        for (let k = 0; k < NS; k++) {
          const a = P.x[k], b = P.x[k + 1];
          _v2.copy(b).sub(a); const d = _v2.length() || 1e-6;
          const corr = (d - L[k]) / d;
          if (k === 0) b.addScaledVector(_v2, -corr);
          else { a.addScaledVector(_v2, corr * 0.35); b.addScaledVector(_v2, -corr * 0.65); }
        }
        for (let k = 1; k <= NS; k++) {
          const x = P.x[k];
          for (const s of P.spheres) {
            _v2.copy(x).sub(s.w); const d = _v2.length(); const r = s.r + 0.012;
            if (d < r && d > 1e-6) x.addScaledVector(_v2, (r - d) / d);
          }
          if (x.y < 0.015) x.y = 0.015;
        }
      }
      // exact lengths from the root (no stretch)
      for (let k = 0; k < NS; k++) {
        _v2.copy(P.x[k + 1]).sub(P.x[k]);
        P.x[k + 1].copy(P.x[k]).addScaledVector(_v2.normalize(), L[k]);
      }
      for (let k = 0; k <= NS; k++) if (!finite(P.x[k])) { P.init = false; return; }
    }
    // chain bone rotations: swing each segment from its rest direction to the simulated one
    const hq = head.getWorldQuaternion(_q2);
    let parentQ = hq.clone();
    for (let k = 0; k < NS; k++) {
      const restDir = _v.copy(P.dirs[k]).applyQuaternion(hq).normalize();
      const cur = _v3.copy(P.x[k + 1]).sub(P.x[k]).normalize();
      const world = _q.setFromUnitVectors(restDir, cur).multiply(hq);
      P.bones[k].quaternion.copy(parentQ.clone().invert().multiply(world));
      parentQ.copy(world);
    }
  }

  // ============================================================ jiggle (vertex shader springs)
  setupJiggle() {
    const mesh = this.mesh, g = mesh.geometry, names = mesh.skeleton.bones.map(b => b.name);
    const P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
    const R = this.R;
    const regions = [...FLESH, ...(CLOTH[this.id] ?? [])].slice(0, 8);
    const bodyMat = Array.isArray(mesh.material) ? mesh.material.indexOf(this.skin.partMats.body) : 0;
    const matOf = new Int8Array(P.count).fill(-1);
    for (const gr of g.groups) for (let i = gr.start; i < gr.start + gr.count; i++) matOf[g.index ? g.index.getX(i) : i] = gr.materialIndex;
    const A = new Float32Array(P.count * 4), B = new Float32Array(P.count * 4);
    const p = new V3();
    const wOf = i => n => { let w = 0; for (let k = 0; k < 4; k++) if (names[SI.getComponent(i, k)] === n) w += SW.getComponent(i, k); return w; };
    const flesh = {
      chest: (q, W) => W('Bip01_Spine2') * sstep(R.Bip01_Spine2.z + 1, R.Bip01_Spine2.z + 7, q.z) * (1 - sstep(R.Bip01_Neck.y - 12, R.Bip01_Neck.y - 4, q.y)) * (1 - sstep(8, 15, Math.abs(q.x))),
      belly: (q, W) => (W('Bip01_Spine') + W('Bip01_Spine1')) * sstep(R.Bip01_Spine.z + 2, R.Bip01_Spine.z + 9, q.z),
      thighL: (q, W) => thigh(q, W, 'L'), thighR: (q, W) => thigh(q, W, 'R'),
    };
    const thigh = (q, W, S) => {
      const h = R[`Bip01_${S}_Thigh`], k = R[`Bip01_${S}_Calf`];
      const d = _v2.copy(k).sub(h); const t = _v3.copy(q).sub(h).dot(d) / d.lengthSq();
      return W(`Bip01_${S}_Thigh`) * sstep(0.12, 0.35, t) * (1 - sstep(0.7, 0.92, t));
    };
    let any = new Array(regions.length).fill(0);
    for (let i = 0; i < P.count; i++) {
      if (this.ponyParam && this.ponyParam[i] >= 0) continue;
      p.fromBufferAttribute(P, i).applyMatrix4(mesh.matrix);
      const W = wOf(i), body = matOf[i] === bodyMat ? 1 : 0;
      regions.forEach((r, j) => {
        const w = Math.min(1, Math.max(0, r.mask ? r.mask(p, W, R, body) : flesh[r.name](p, W) * body));
        if (w > 1e-3) { (j < 4 ? A : B)[i * 4 + (j % 4)] = w; any[j]++; }
      });
    }
    g.setAttribute('aJig0', new THREE.BufferAttribute(A, 4));
    g.setAttribute('aJig1', new THREE.BufferAttribute(B, 4));
    this.jig = {
      regions: regions.map((r, j) => {
        const b = this.skin.bones[r.anchor];
        // anchor point = region's weighted centroid, in the anchor bone's local frame
        const c = new V3(); let ws = 0;
        const arr = j < 4 ? A : B;
        for (let i = 0; i < P.count; i++) { const w = arr[i * 4 + (j % 4)]; if (w > 0) { c.addScaledVector(p.fromBufferAttribute(P, i).applyMatrix4(mesh.matrix), w); ws += w; } }
        if (ws > 0) c.divideScalar(ws); else c.copy(R[r.anchor] ?? new V3());
        const local = b ? b.worldToLocal(this.skin.model.localToWorld(c)) : new V3();
        return { ...r, b, local, o: new V3(), v: new V3(), c0: null, c1: null, count: any[j] };
      }).filter(r => r.b),
      uni: { value: Array.from({ length: 8 }, () => new V3()) },
      wrapped: false,
    };
  }

  wrapMaterials() {
    const J = this.jig; if (!J || J.wrapped) return;
    J.wrapped = true;
    const skin = this.skin, uni = J.uni;
    for (const m of [skin.partMats.body, skin.partMats.head, skin.partMats.opacity]) {
      if (!m) continue;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        prev?.call(m, sh, r);
        sh.uniforms.uJig = uni;
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', `#include <common>\nattribute vec4 aJig0;\nattribute vec4 aJig1;\nuniform vec3 uJig[8];`)
          .replace('#include <skinning_vertex>', `#include <skinning_vertex>
            #ifdef USE_SKINNING
            {
              vec3 jo = aJig0.x * uJig[0] + aJig0.y * uJig[1] + aJig0.z * uJig[2] + aJig0.w * uJig[3]
                      + aJig1.x * uJig[4] + aJig1.y * uJig[5] + aJig1.z * uJig[6] + aJig1.w * uJig[7];
              vec3 jn = normalize(objectNormal);
              jo -= jn * min(dot(jo, jn), 0.0) * 0.8;   // don't push cloth / flesh into the body
              transformed += jo;
            }
            #endif`);
      };
      // bone count differs per avatar (ponytail bones) -> distinct programs
      m.customProgramCacheKey = () => `realskin|${skin.boneCount ?? 0}|jig`;
      m.needsUpdate = true;
    }
  }

  stepJiggle(dt, hit) {
    const J = this.jig; if (!J) return;
    this.wrapMaterials();
    const mesh = this.mesh;
    mesh.updateWorldMatrix(true, false);
    const inv3 = new THREE.Matrix3().setFromMatrix4(_m.copy(mesh.matrixWorld).invert());
    J.regions.forEach((r, j) => {
      const c = _v.copy(r.local).applyMatrix4(r.b.matrixWorld);
      if (dt > 0) {
        if (!r.c0 || r.c0.distanceTo(c) > 0.5) { r.c0 = c.clone(); r.c1 = c.clone(); r.o.set(0, 0, 0); r.v.set(0, 0, 0); }
        const acc = _v2.copy(c).addScaledVector(r.c0, -2).add(r.c1).divideScalar(dt * dt);   // anchor acceleration
        if (acc.length() > 250) acc.setLength(250);
        r.c1.copy(r.c0); r.c0.copy(c);
        const w = r.w;
        // a = -w^2 o - 2 z w v - gain * acc
        const a = _v3.copy(r.o).multiplyScalar(-w * w).addScaledVector(r.v, -2 * r.z * w).addScaledVector(acc, -r.gain);
        r.v.addScaledVector(a, dt);
        if (hit) r.v.addScaledVector(hit.dir, r.hit * hit.k).y += r.hit * hit.k * 0.35 * (j % 2 ? 1 : -1);
        r.o.addScaledVector(r.v, dt);
        // soft limit (tanh) so big impulses saturate smoothly instead of hitting a wall
        const l = r.o.length();
        if (l > 1e-6) { const s = r.max * Math.tanh(l / r.max) / l; r.o.multiplyScalar(s); if (l > r.max) r.v.multiplyScalar(0.8); }
        if (!finite(r.o) || !finite(r.v)) { r.o.set(0, 0, 0); r.v.set(0, 0, 0); }
      }
      J.uni.value[j].copy(r.o).applyMatrix3(inv3);
    });
  }

  // ============================================================ ragdoll
  setupRagdoll() {
    const B = this.skin.bones;
    this.rag = null;
    if (!JOINTS.every(([, n]) => B[n])) return;
    // head particle: head centre (above the head bone along neck->head)
    const head = B.Bip01_Head;
    const hc = this.R.Bip01_Head.clone().add(this.R.Bip01_Head.clone().sub(this.R.Bip01_Neck).setLength(9));
    const headOff = head.worldToLocal(this.skin.model.localToWorld(hc));
    const J = JOINTS.map(([k, n, r]) => ({ k, b: B[n], r, off: k === 'head' ? headOff : null, x: new V3(), xp: new V3(), a: new V3(), ap: null }));
    const ix = Object.fromEntries(J.map((j, i) => [j.k, i]));
    this.rag = { J, ix, links: LINKS.map(([a, b, s]) => ({ a: ix[a], b: ix[b], s, L: 0 })), active: false, fwdSign: 1, t: 0 };
  }

  animPos(j, out) {
    return j.off ? out.copy(j.off).applyMatrix4(j.b.matrixWorld) : j.b.getWorldPosition(out);
  }

  stepRagdoll(dt, hit) {
    const R = this.rag; if (!R) return;
    const f = this.skin.fighter;
    const st = f?.state;
    const want = RAG_STATES.includes(st);
    const J = R.J, X = i => J[i].x;
    this.skin.model.updateMatrixWorld(true);
    for (const j of J) this.animPos(j, j.a);
    if (dt > 0) {
      // --- activation: start exactly at the animated pose with its velocity + a tumble kick
      if (want && !R.active) {
        R.active = true; R.t = 0;
        const hd = _v2.set(-Math.sin(f.facing), 0, -Math.cos(f.facing));   // hit direction (away from attacker)
        for (const j of J) {
          j.x.copy(j.a);
          // the game's launch velocity (the clip snaps into its hit pose, so its own velocity is noise)
          const vel = _v.set(f.vel?.x ?? 0, f.vy ?? 0, f.vel?.z ?? 0);
          const leg = ['knL', 'knR', 'ftL', 'ftR'].includes(j.k);
          vel.addScaledVector(hd, leg ? -0.3 : 0.35);
          if (j.k === 'head') vel.addScaledVector(hd, 0.5);
          j.xp.copy(j.x).addScaledVector(vel, -dt);
        }
        // backward tumble: rigid spin about the centre of mass (top away from the attacker)
        this.spin(hd, 2.1 + Math.min(0.9, Math.max(0, (f.vy ?? 0) - 5) * 0.2) + (hit ? Math.min(0.5, hit.k * 0.25) : 0), dt);
        for (const l of R.links) l.L = J[l.a].a.distanceTo(J[l.b].a);
        const legL = (k1, k2, k3) => J[R.ix[k1]].a.distanceTo(J[R.ix[k2]].a) + J[R.ix[k2]].a.distanceTo(J[R.ix[k3]].a);
        R.legLen = (legL('hipL', 'knL', 'ftL') + legL('hipR', 'knR', 'ftR')) / 2;
        R.armLen = (legL('shL', 'elL', 'haL') + legL('shR', 'elR', 'haR')) / 2;
        // which way the pelvis frame faces (for the knee / elbow hinge limits)
        const fw = this.frameFwd(J, 'a', 'hipL', 'hipR', 'pel', 'chest', _v3);
        R.fwdSign = Math.sign(fw.dot(_v.set(Math.sin(f.facing), 0, Math.cos(f.facing)))) || 1;
        R.vyMatched = true;
      }
      if (R.active) this.simulate(dt, f, hit);
      // --- weight
      if (want && R.active) this.ragW = 1;
      else if (R.active) this.ragW = Math.max(0, this.ragW - (st === 'getup' ? 1 / 16 : 1 / 5));
      if (!want && this.ragW <= 0) R.active = false;
      for (const j of J) (j.ap ??= new V3()).copy(j.a);
    }
    if (R.active && this.ragW > 0) this.applyRagdoll(this.ragW);
  }

  spin(hd, mag, dt) {
    const J = this.rag.J;
    const com = new V3(); for (const j of J) com.add(j.x); com.divideScalar(J.length);
    const w = new V3().crossVectors(new V3(0, 1, 0), hd).normalize().multiplyScalar(mag);
    for (const j of J) { const r = _v.copy(j.x).sub(com); j.xp.addScaledVector(_v3.crossVectors(w, r), -dt); }
  }

  frameFwd(J, key, l, r, lo, hi, out) {
    const ix = this.rag.ix;
    const x = _v.copy(J[ix[r]][key]).sub(J[ix[l]][key]);
    const y = new V3().copy(J[ix[hi]][key]).sub(J[ix[lo]][key]);
    return out.crossVectors(x, y).normalize();
  }

  simulate(dt, f, hit) {
    const R = this.rag, J = R.J, ix = R.ix;
    const st = f?.state; R.t++;
    const t = f?.t ?? 0;
    const g = (st === 'air' ? 26 : 22) * dt * dt;
    // match the game's vertical launch velocity once (juggles re-match after each hit)
    if (hit && st === 'air') R.vyMatched = false;
    if (st === 'air' && !R.vyMatched && f) {
      const pel = J[ix.pel];
      const vy = (pel.x.y - pel.xp.y) / dt;
      const dv = (f.vy ?? 0) - vy;
      for (const j of J) j.xp.y -= dv * dt;
      R.vyMatched = true;
    }
    if (hit && R.t > 1) {   // juggle / ground hits (the launching hit is in the activation kick)
      if (st === 'air') this.spin(hit.dir, 0.45 * hit.k, dt);
      for (const j of J) {
        const up = ['chest', 'neck', 'head', 'shL', 'shR'].includes(j.k) ? 1 : 0.4;
        j.xp.addScaledVector(hit.dir, -hit.k * 1.2 * up * dt);
      }
    }
    // pose drive towards the animation (weak in the air, settles while down, strong on get-up)
    let kd = 0;
    if (st === 'down') kd = 0.06 * sstep(14, 42, t);
    else if (st === 'ko') kd = 0.02 * sstep(20, 60, t);
    else if (st === 'getup' || !RAG_STATES.includes(st)) kd = 0.28;
    // horizontal drift correction: keep the body over the game's position (camera / hit logic)
    const pel = J[ix.pel];
    const kc = st === 'air' ? 0.05 : 0.08;
    const sx = (pel.a.x - pel.x.x) * kc, sz = (pel.a.z - pel.x.z) * kc;
    for (const j of J) {
      const v = _v.copy(j.x).sub(j.xp).multiplyScalar(0.985);
      if (v.length() > 0.4) v.setLength(0.4);
      j.xp.copy(j.x);
      j.x.add(v); j.x.y -= g;
      j.x.x += sx; j.x.z += sz; j.xp.x += sx; j.xp.z += sz;
      if (kd > 0) j.x.lerp(j.a, kd);
    }
    const links = R.links;
    for (let it = 0; it < 8; it++) {
      for (const l of links) {
        const a = J[l.a].x, b = J[l.b].x;
        _v.copy(b).sub(a); const d = _v.length() || 1e-6;
        const c = (d - l.L) / d * 0.5 * l.s;
        a.addScaledVector(_v, c); b.addScaledVector(_v, -c);
      }
      this.limits();
      for (const j of J) if (j.x.y < j.r) j.x.y = j.r;
    }
    // ground friction
    for (const j of J) {
      if (j.x.y <= j.r + 0.005) {
        j.xp.x += (j.x.x - j.xp.x) * 0.35; j.xp.z += (j.x.z - j.xp.z) * 0.35;
        if (j.xp.y < j.x.y) j.xp.y += (j.x.y - j.xp.y) * 0.5;   // damp bounce
      }
    }
    for (const j of J) if (!finite(j.x) || !finite(j.xp)) { R.active = false; this.ragW = 0; return; }
  }

  limits() {
    const R = this.rag, J = R.J, ix = R.ix;
    const X = k => J[ix[k]].x;
    const minDist = (a, b, d) => {
      const A = X(a), B = X(b); _v.copy(B).sub(A); const l = _v.length() || 1e-6;
      if (l < d) { const c = (d - l) / l * 0.5; A.addScaledVector(_v, -c); B.addScaledVector(_v, c); }
    };
    // pelvis / chest forward
    const fp = this.frameFwd(J, 'x', 'hipL', 'hipR', 'pel', 'chest', new V3()).multiplyScalar(R.fwdSign);
    const fc = this.frameFwd(J, 'x', 'shL', 'shR', 'pel', 'neck', new V3()).multiplyScalar(R.fwdSign);
    for (const S of ['L', 'R']) {
      // knees bend forward only, legs can't fold completely
      const H = X('hip' + S), K = X('kn' + S), F = X('ft' + S);
      const m = _v2.copy(H).add(F).multiplyScalar(0.5);
      const along = _v3.copy(K).sub(m).dot(fp);
      if (along < 0.015) K.addScaledVector(fp, 0.015 - along);
      minDist('hip' + S, 'ft' + S, R.legLen * 0.42);
      // elbows don't hyper-extend forward; arms can't fold through the shoulder
      const Sh = X('sh' + S), E = X('el' + S), Hd = X('ha' + S);
      const me = _v2.copy(Sh).add(Hd).multiplyScalar(0.5);
      const ae = _v3.copy(E).sub(me).dot(fc);
      if (ae > 0.03) E.addScaledVector(fc, 0.03 - ae);
      minDist('sh' + S, 'ha' + S, R.armLen * 0.3);
      // feet / hands stay out of the torso core
      minDist('pel', 'ha' + S, 0.12);
    }
    // spine can't crunch / head can't fold into the chest
    minDist('pel', 'neck', J[ix.pel].a.distanceTo(J[ix.neck].a) * 0.82);
    minDist('head', 'pel', J[ix.pel].a.distanceTo(J[ix.head].a) * 0.8);
  }

  // rotate the retargeted bones so their segments follow the particles (blended by w)
  applyRagdoll(w) {
    const R = this.rag, J = R.J, ix = R.ix, B = this.skin.bones;
    const A = k => J[ix[k]].a, X = k => J[ix[k]].x;
    const basis = (l, r, lo, hi, P) => {
      const x = new V3().copy(P(r)).sub(P(l)).normalize();
      const y = new V3().copy(P(hi)).sub(P(lo));
      y.addScaledVector(x, -y.dot(x)).normalize();
      const z = new V3().crossVectors(x, y);
      return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    };
    const dPel = basis('hipL', 'hipR', 'pel', 'chest', X).multiply(basis('hipL', 'hipR', 'pel', 'chest', A).invert());
    const dCh = basis('shL', 'shR', 'pel', 'neck', X).multiply(basis('shL', 'shR', 'pel', 'neck', A).invert());
    const swing = (parentD, a0, a1) => {
      const da = new V3().copy(A(a1)).sub(A(a0)).applyQuaternion(parentD).normalize();
      const dr = new V3().copy(X(a1)).sub(X(a0)).normalize();
      return new Q().setFromUnitVectors(da, dr).multiply(parentD);
    };
    const dNeck = swing(dCh, 'neck', 'head');
    const D = {
      Bip01_Pelvis: dPel, Bip01_Spine: dPel.clone().slerp(dCh, 0.33), Bip01_Spine1: dPel.clone().slerp(dCh, 0.66), Bip01_Spine2: dCh,
      Bip01_Neck: dNeck, Bip01_Head: dNeck, Bip01_L_Clavicle: dCh, Bip01_R_Clavicle: dCh,
    };
    for (const S of ['L', 'R']) {
      const ua = swing(dCh, 'sh' + S, 'el' + S), fa = swing(ua, 'el' + S, 'ha' + S);
      const th = swing(dPel, 'hip' + S, 'kn' + S), ca = swing(th, 'kn' + S, 'ft' + S);
      Object.assign(D, { [`Bip01_${S}_UpperArm`]: ua, [`Bip01_${S}_Forearm`]: fa, [`Bip01_${S}_Hand`]: fa,
        [`Bip01_${S}_Thigh`]: th, [`Bip01_${S}_Calf`]: ca, [`Bip01_${S}_Foot`]: ca });
    }
    // animated world rotations (before any change), then write top-down
    const order = ['Bip01_Pelvis', 'Bip01_Spine', 'Bip01_Spine1', 'Bip01_Spine2', 'Bip01_Neck', 'Bip01_Head', 'Bip01_L_Clavicle', 'Bip01_R_Clavicle',
      'Bip01_L_UpperArm', 'Bip01_R_UpperArm', 'Bip01_L_Forearm', 'Bip01_R_Forearm', 'Bip01_L_Hand', 'Bip01_R_Hand',
      'Bip01_L_Thigh', 'Bip01_R_Thigh', 'Bip01_L_Calf', 'Bip01_R_Calf', 'Bip01_L_Foot', 'Bip01_R_Foot'].filter(n => B[n]);
    const animQ = new Map(order.map(n => [n, B[n].getWorldQuaternion(new Q())]));
    const outQ = new Map();
    const pelB = B.Bip01_Pelvis;
    // pelvis translation
    const pp = new V3().copy(A('pel')).lerp(X('pel'), w);
    pelB.parent.updateWorldMatrix(true, false);
    pelB.position.copy(pelB.parent.worldToLocal(pp));
    for (const n of order) {
      const b = B[n];
      const d = _id.clone().slerp(D[n], w);
      const world = d.multiply(animQ.get(n));
      const pq = outQ.get(b.parent.name) ?? (animQ.has(b.parent.name) ? animQ.get(b.parent.name) : b.parent.getWorldQuaternion(new Q()));
      b.quaternion.copy(pq.clone().invert().multiply(world));
      outQ.set(n, world);
    }
    this.skin.model.updateMatrixWorld(true);
  }

  // ============================================================ per-frame entry (end of RealSkin.update)
  step() {
    const f = this.skin.fighter;
    // advance only when the game ticked this fighter (hitstop / pause freeze everything)
    let dt = DT;
    if (f) {
      const key = f.state + ':' + f.t;
      dt = key !== this.lastKey ? DT : 0;
      this.lastKey = key;
    }
    let hit = null;
    if (f) {
      if (this.prevHp != null && f.hp < this.prevHp && dt > 0) {
        const dmg = this.prevHp - f.hp;
        hit = { dir: new V3(-Math.sin(f.facing), 0, -Math.cos(f.facing)), k: Math.min(1.6, 0.5 + dmg * 0.06) };
      }
      // round reset / rematch (hp restored, fighter teleported): drop the ragdoll immediately
      if (this.prevHp != null && f.hp > this.prevHp) {
        if (this.rag) this.rag.active = false;
        this.ragW = 0;
        if (this.pony) this.pony.init = false;
      }
      if (dt > 0 || this.prevHp == null || f.hp > this.prevHp) this.prevHp = f.hp;
    }
    try { this.stepRagdoll(dt, hit); } catch (e) { this.rag = null; console.warn('ragdoll disabled', e); }
    this.skin.model.updateMatrixWorld(true);
    this.stepPonytail(dt);
    this.stepJiggle(dt, hit);
  }
}
