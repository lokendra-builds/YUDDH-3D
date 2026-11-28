import * as THREE from 'three';
import { detailMaps } from './textures.js';

// Garment SHAPE for the Rocketbox fighters (the costume.js repaint only changes texture).
//
//  1. body deformation: every body vertex gets a radial direction (from its limb / spine axis,
//     blended by skin weights, so duplicated seam vertices move identically) and four channel
//     weights: x = loose hips/thighs, y = loose calves (gathered at the ankle), z = loose sleeves
//     (gathered at the wrist), w = torso bulk (vest / hoodie). Outfits set uShape (metres -> mesh
//     units) and the shared vertex chunk pushes the skinned vertex out. Cloth folds come from a
//     position-based noise baked into the weights.
//  2. extra skinned pieces bound to the avatar skeleton, built from the body surface itself:
//     bands (belts, sashes, wrist / ankle wraps, armlets, knee pads, shin guards = full or partial
//     rings fitted to the deformed body cross-section and inheriting the nearest skin weights),
//     shells (offset copies of body / head triangles with crisp or ragged alpha edges: ninja mask,
//     raw hood rim) and sash tails (verlet ribbons hanging from a belt, colliding with the thighs).
//  Everything is procedural; per-outfit pieces are rebuilt + disposed when the wardrobe changes.

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const V3 = THREE.Vector3;

// ------------------------------------------------------------------ shared vertex chunk
// declared on every realistic-avatar material (body / head / shells) so programs stay identical
export const SHAPE_DECL = `
attribute vec3 aShapeDir;
attribute vec4 aShapeW;
uniform vec4 uShape;`;
export const SHAPE_NORMAL = `
vec3 shDir = aShapeDir;
#ifdef USE_SKINNING
  shDir = (skinMatrix * vec4(aShapeDir, 0.0)).xyz;
#endif`;
export const SHAPE_VERTEX = `
#ifdef USE_SKINNING
  transformed += shDir * dot(aShapeW, uShape);
#endif`;

// per avatar: where the clothes end (leg / arm param 0 = hip / shoulder, 1 = ankle / wrist), torso cloth
const AV = {
  Sports_Male_01: { legEnd: 0.3, armEnd: 0, torso: 0 },
  Male_Adult_18: { legEnd: 1, armEnd: 1, torso: 1 },
  Sports_Female_02: { legEnd: 1, armEnd: 0, torso: 1 },
  Male_Adult_05: { legEnd: 1, armEnd: 1, torso: 1 },
};

function bodyMesh(skin) { let m = null; skin.model.traverse(o => { if (o.isSkinnedMesh && !m && o.name !== 'shellHair' && !o.userData.garment) m = o; }); return m; }

// smooth 3d value noise (deterministic, position based)
function vnoise(x, y, z) {
  const h = (i, j, k) => { let n = (i * 374761393 + j * 668265263 + k * 1442695041) | 0; n = (n ^ (n >>> 13)) * 1274126177; return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), fx), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx), fy), fz);
}

// ------------------------------------------------------------------ setup (once per avatar geometry)
// rest data lives on the shared geometry (SkeletonUtils.clone shares it between mirror fighters)
export function prepareShape(skin, id) {
  const mesh = bodyMesh(skin);
  if (!mesh) return;
  const g = mesh.geometry;
  skin.shapeU = { value: new THREE.Vector4(0, 0, 0, 0) };
  const ws = mesh.getWorldScale(new V3()).x / Math.max(1e-6, skin.model.parent.getWorldScale(new V3()).x);
  skin.unitPerM = 1 / ws;
  if (g.userData.shape) {   // geometry.clone() copies userData but the attributes may be gone
    const D = skin.shapeData = g.userData.shape;
    if (!g.attributes.aShapeW) { g.setAttribute('aShapeDir', new THREE.BufferAttribute(D.dirRaw, 3)); g.setAttribute('aShapeW', new THREE.BufferAttribute(D.W, 4)); }
    return;
  }
  const cfg = AV[id] ?? { legEnd: 1, armEnd: 1, torso: 1 };
  const P = g.attributes.position, N = g.attributes.normal, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const bones = mesh.skeleton.bones, names = bones.map(b => b.name);
  const R = {};
  mesh.skeleton.boneInverses.forEach((m, i) => { R[names[i]] = new V3().setFromMatrixPosition(m.clone().invert()); });
  const toModel = mesh.matrix.clone(), nModel = new THREE.Matrix3().getNormalMatrix(toModel);
  const toRaw = new THREE.Matrix3().getNormalMatrix(toModel.clone().invert());
  const matOf = new Int8Array(P.count).fill(-1);
  for (const gr of g.groups) for (let i = gr.start; i < gr.start + gr.count; i++) matOf[i] = gr.materialIndex;
  const bodyIdx = mesh.material.indexOf?.(skin.partMats.body) ?? 0;

  // limb segments: [from, to, kind, param offset]
  const seg = {};
  for (const S of ['L', 'R']) {
    seg[`Bip01_${S}_Thigh`] = [`Bip01_${S}_Thigh`, `Bip01_${S}_Calf`, 'leg', 0];
    seg[`Bip01_${S}_Calf`] = [`Bip01_${S}_Calf`, `Bip01_${S}_Foot`, 'leg', 0.5];
    seg[`Bip01_${S}_UpperArm`] = [`Bip01_${S}_UpperArm`, `Bip01_${S}_Forearm`, 'arm', 0];
    seg[`Bip01_${S}_Forearm`] = [`Bip01_${S}_Forearm`, `Bip01_${S}_Hand`, 'arm', 0.5];
  }
  const TORSO = new Set(['Bip01_Pelvis', 'Bip01_Spine', 'Bip01_Spine1', 'Bip01_Spine2', 'Bip01_L_Clavicle', 'Bip01_R_Clavicle']);
  const neckY = R.Bip01_Neck?.y ?? 150, pelvY = R.Bip01_Pelvis?.y ?? 90, spineZ = R.Bip01_Spine?.z ?? 0;
  const shY = R.Bip01_L_UpperArm?.y ?? neckY - 10;

  const dirRaw = new Float32Array(P.count * 3), W = new Float32Array(P.count * 4);
  const pos = new Float32Array(P.count * 3), nrm = new Float32Array(P.count * 3), dirM = new Float32Array(P.count * 3);
  const dom = new Int16Array(P.count);
  const q = new V3(), n = new V3(), d = new V3(), tmp = new V3(), ab = new V3();
  const legP = s => {
    const up = 1 - 0.65 * sstep(0.3, 0.95, s);
    const lo = sstep(0.32, 0.78, s);
    const gather = 1 - sstep(0.9, 0.985, s);
    const hem = cfg.legEnd < 1 ? 1 - sstep(cfg.legEnd - 0.05, cfg.legEnd, s) : 1;
    return [up * gather * hem, lo * gather * hem];
  };
  const armP = s => cfg.armEnd ? sstep(0.0, 0.18, s) * (1 - sstep(0.9, 0.985, s)) * (cfg.armEnd < 1 ? 1 - sstep(cfg.armEnd - 0.05, cfg.armEnd, s) : 1) : 0;
  for (let i = 0; i < P.count; i++) {
    q.fromBufferAttribute(P, i).applyMatrix4(toModel);
    n.fromBufferAttribute(N, i).applyMatrix3(nModel).normalize();
    pos.set([q.x, q.y, q.z], i * 3); nrm.set([n.x, n.y, n.z], i * 3);
    d.set(0, 0, 0);
    let c0 = 0, c1 = 0, c2 = 0, c3 = 0, best = -1, bw = 0;
    for (let k = 0; k < 4; k++) {
      const w = SW.getComponent(i, k); if (w <= 0) continue;
      const bi = SI.getComponent(i, k), bn = names[bi];
      if (w > bw) { bw = w; best = bi; }
      const sg = seg[bn];
      if (sg) {
        const A = R[sg[0]], B = R[sg[1]];
        ab.copy(B).sub(A);
        const t = Math.min(1, Math.max(0, tmp.copy(q).sub(A).dot(ab) / ab.lengthSq()));
        tmp.copy(A).addScaledVector(ab, t);
        tmp.subVectors(q, tmp).normalize();
        d.addScaledVector(tmp, w);
        const s = sg[3] + 0.5 * t;
        if (sg[2] === 'leg') { const [a, b] = legP(s); c0 += w * a; c1 += w * b; }
        else c2 += w * armP(s);
      } else if (TORSO.has(bn)) {
        tmp.set(q.x, 0, q.z - spineZ);
        if (tmp.lengthSq() < 1e-6) tmp.copy(n);
        tmp.normalize();
        d.addScaledVector(tmp, w);
        if (bn === 'Bip01_Pelvis' && q.y < pelvY + 2) {           // hips / seat belong to the trousers
          const [a] = legP(0); c0 += w * a * 0.85;
          c3 += w * cfg.torso * sstep(pelvY - 6, pelvY + 2, q.y);
        } else {
          let tw = cfg.torso * (1 - sstep(neckY - 7, neckY - 2, q.y));
          if (bn.includes('Clavicle')) tw *= 1 - sstep(shY - 4, shY + 4, q.y) * 0.5;
          c3 += w * tw;
        }
      } else {
        d.addScaledVector(n, w);
      }
    }
    if (matOf[i] !== bodyIdx) { c0 = c1 = c2 = c3 = 0; }
    if (d.lengthSq() < 1e-8) d.copy(n);
    d.normalize();
    // cloth folds: long vertical ripples on legs, softer on torso / sleeves
    const f1 = vnoise(q.x * 0.22, q.y * 0.045, q.z * 0.22), f2 = vnoise(q.x * 0.5 + 7, q.y * 0.12, q.z * 0.5);
    const fold = 0.55 + 0.75 * f1 + 0.3 * (f2 - 0.5);
    W.set([c0 * fold, c1 * fold, c2 * (0.75 + 0.5 * f2), c3 * (0.8 + 0.4 * f1)], i * 4);
    dirM.set([d.x, d.y, d.z], i * 3);
    tmp.copy(d).applyMatrix3(toRaw).normalize();
    dirRaw.set([tmp.x, tmp.y, tmp.z], i * 3);
    dom[i] = best;
  }
  g.setAttribute('aShapeDir', new THREE.BufferAttribute(dirRaw, 3));
  g.setAttribute('aShapeW', new THREE.BufferAttribute(W, 4));
  g.userData.shape = { dirRaw, R, names, pos, nrm, dirM, W, dom, matOf, bodyIdx, toModel, toRaw };
  skin.shapeData = g.userData.shape;
}

// ------------------------------------------------------------------ materials
const sheenOf = c => c.clone().multiplyScalar(1.5).lerp(new THREE.Color(1, 1, 1), 0.1);
let _tex = null;
function fabricTex() {
  if (_tex) return _tex;
  let D = null; try { D = detailMaps(); } catch { /* no canvas */ }
  _tex = D;
  return _tex;
}
function fabric(col, o = {}) {
  const D = fabricTex();
  const c = new THREE.Color(col);
  const m = new THREE.MeshPhysicalMaterial({
    color: c, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0,
    sheen: o.sheen ?? 0.6, sheenRoughness: 0.55, sheenColor: sheenOf(c),
    clearcoat: o.cc ?? 0, clearcoatRoughness: 0.4,
    normalMap: o.normal === false ? null : D?.clothNormal ?? null,
    normalScale: new THREE.Vector2(o.ns ?? 0.6, o.ns ?? 0.6),
    side: o.side ?? THREE.FrontSide,
  });
  m.userData.garment = true;
  return m;
}

// ------------------------------------------------------------------ geometry helpers
function deformedPos(skin, i, out) {
  const D = skin.shapeData, u = skin.shapeU.value, inf = skin.inflate, unit = 1;
  const W = D.W, k = i * 4;
  const amt = W[k] * u.x + W[k + 1] * u.y + W[k + 2] * u.z + W[k + 3] * u.w;
  out.set(D.pos[i * 3], D.pos[i * 3 + 1], D.pos[i * 3 + 2]);
  out.x += D.dirM[i * 3] * amt; out.y += D.dirM[i * 3 + 1] * amt; out.z += D.dirM[i * 3 + 2] * amt;
  if (inf) {
    const mesh = skin._bodyMesh ??= bodyMesh(skin);
    const SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight;
    let f = 0; for (let c = 0; c < 4; c++) f += inf[SI.getComponent(i, c)] * SW.getComponent(i, c);
    out.x += D.nrm[i * 3] * f * unit; out.y += D.nrm[i * 3 + 1] * f * unit; out.z += D.nrm[i * 3 + 2] * f * unit;
  }
  return out;
}

function finishMesh(skin, geo, mat, name) {
  const mesh = skin._bodyMesh ??= bodyMesh(skin);
  const sm = new THREE.SkinnedMesh(geo, mat);
  sm.name = name; sm.userData.garment = true;
  sm.position.copy(mesh.position); sm.quaternion.copy(mesh.quaternion); sm.scale.copy(mesh.scale);
  sm.bindMode = mesh.bindMode;
  sm.bind(mesh.skeleton, mesh.bindMatrix);
  sm.frustumCulled = false; sm.castShadow = true; sm.receiveShadow = true;
  mesh.parent.add(sm);
  return sm;
}

// band around a limb / the torso, fitted to the (deformed) body cross-section.
// spec: { axis: [A, B] model points | bone, t: [t0, t1], arc: [centreDeg, halfDeg] | null, thick (m),
//         rows, segs, bones: Set of allowed dominant bones, maxR (cm), tuck (m), lumps: [{a, h, w}] }
function band(skin, spec, mat) {
  const D = skin.shapeData, mesh = skin._bodyMesh ??= bodyMesh(skin), U = skin.unitPerM;
  const R = D.R;
  let A, B;
  if (Array.isArray(spec.axis)) [A, B] = spec.axis; else { A = R[spec.axis]; B = R[spec.to]; }
  if (!A || !B) return null;
  const ax = B.clone().sub(A), len = ax.length(); ax.normalize();
  const e1 = new V3(0, 0, 1).addScaledVector(ax, -ax.z);
  if (e1.lengthSq() < 1e-4) e1.set(1, 0, 0).addScaledVector(ax, -ax.x);
  e1.normalize();
  const e2 = new V3().crossVectors(ax, e1).normalize();
  const allowed = new Set([...spec.bones].map(n => D.names.indexOf(n)).filter(i => i >= 0));
  const [t0, t1] = spec.t, maxR = spec.maxR ?? 30;
  const pad = 2.5 / len;
  // candidates (deformed rest positions)
  const cand = [], p = new V3(), r = new V3();
  const n = D.dom.length;
  for (let i = 0; i < n; i++) {
    if (D.matOf[i] !== D.bodyIdx && !spec.head) continue;
    if (!allowed.has(D.dom[i])) continue;
    deformedPos(skin, i, p);
    r.copy(p).sub(A);
    const t = r.dot(ax) / len;
    if (t < t0 - pad || t > t1 + pad) continue;
    r.addScaledVector(ax, -t * len);
    const rad = r.length();
    if (rad > maxR) continue;
    cand.push({ i, t, th: Math.atan2(r.dot(e2), r.dot(e1)), rad, x: p.x, y: p.y, z: p.z });
  }
  if (cand.length < 3) return null;
  const rows = spec.rows ?? 6, full = !spec.arc;
  const segs = spec.segs ?? (full ? 36 : 14);
  const a0 = full ? -Math.PI : (spec.arc[0] - spec.arc[1]) * Math.PI / 180;
  const a1 = full ? Math.PI : (spec.arc[0] + spec.arc[1]) * Math.PI / 180;
  const cols = full ? segs : segs + 1;
  const angOf = j => a0 + (a1 - a0) * j / segs;
  const tOf = k => t0 + (t1 - t0) * k / (rows - 1);
  const win = Math.max((t1 - t0) / (rows - 1) * 0.75, 1.0 / len);
  const aw = Math.max(Math.PI * 2 / 36, (a1 - a0) / segs) * 0.75;
  const rad = new Float32Array(rows * cols).fill(NaN);
  // exact cross-sections: cut the (deformed) body triangles with each row's plane
  const dp = new Float32Array(n * 3).fill(NaN), tv = new Float32Array(n);
  const vtx = i => {
    if (Number.isNaN(dp[i * 3])) { deformedPos(skin, i, p); dp[i * 3] = p.x; dp[i * 3 + 1] = p.y; dp[i * 3 + 2] = p.z; tv[i] = (p.x - A.x) * ax.x + (p.y - A.y) * ax.y + (p.z - A.z) * ax.z; }
    return i;
  };
  const tris = [];
  for (let t = 0; t < n; t += 3) {
    if (D.matOf[t] !== D.bodyIdx && !spec.head) continue;
    const ok = (allowed.has(D.dom[t]) ? 1 : 0) + (allowed.has(D.dom[t + 1]) ? 1 : 0) + (allowed.has(D.dom[t + 2]) ? 1 : 0);
    if (ok < 2) continue;
    vtx(t); vtx(t + 1); vtx(t + 2);
    const lo = Math.min(tv[t], tv[t + 1], tv[t + 2]) / len, hi = Math.max(tv[t], tv[t + 1], tv[t + 2]) / len;
    if (hi < t0 - pad || lo > t1 + pad) continue;
    tris.push(t);
  }
  const bin = (k, x, y, z) => {
    r.set(x - A.x, y - A.y, z - A.z);
    const along = r.dot(ax); r.addScaledVector(ax, -along);
    const rr = r.length(); if (rr > maxR) return;
    const th = Math.atan2(r.dot(e2), r.dot(e1));
    let j;
    if (full) j = Math.round((th - a0) / (a1 - a0) * segs) % cols;
    else { j = Math.round((th - a0) / (a1 - a0) * segs); if (j < -1 || j > cols) return; j = Math.min(cols - 1, Math.max(0, j)); }
    if (j < 0) j += cols;
    const o = k * cols + j;
    if (!(rad[o] >= rr)) rad[o] = rr;
  };
  for (let k = 0; k < rows; k++) {
    const d0 = tOf(k) * len;
    for (const t of tris) {
      const pts = [];
      for (let e = 0; e < 3; e++) {
        const i = t + e, jn = t + (e + 1) % 3, a = tv[i] - d0, bb = tv[jn] - d0;
        if ((a < 0) === (bb < 0)) continue;
        const f = a / (a - bb);
        pts.push([dp[i * 3] + (dp[jn * 3] - dp[i * 3]) * f, dp[i * 3 + 1] + (dp[jn * 3 + 1] - dp[i * 3 + 1]) * f, dp[i * 3 + 2] + (dp[jn * 3 + 2] - dp[i * 3 + 2]) * f]);
      }
      if (pts.length < 2) continue;
      const [P0, P1] = pts;
      for (let sI = 0; sI <= 6; sI++) { const f = sI / 6; bin(k, P0[0] + (P1[0] - P0[0]) * f, P0[1] + (P1[1] - P0[1]) * f, P0[2] + (P1[2] - P0[2]) * f); }
    }
  }
  // fill holes (around, then across rows), smooth
  for (let k = 0; k < rows; k++) {
    const row = Array.from({ length: cols }, (_, j) => rad[k * cols + j]);
    const ok = row.map(v => !Number.isNaN(v));
    if (!ok.some(Boolean)) continue;
    for (let j = 0; j < cols; j++) if (!ok[j]) {
      let l = j, rr = j, dl = 0, dr = 0;
      do { l = (l - 1 + cols) % cols; dl++; } while (!ok[l] && dl < cols);
      do { rr = (rr + 1) % cols; dr++; } while (!ok[rr] && dr < cols);
      if (!full) { if (j - dl < 0) { l = rr; dl = dr; } if (j + dr >= cols) { rr = l; dr = dl; } }
      rad[k * cols + j] = (row[l] * dr + row[rr] * dl) / (dl + dr);
    }
  }
  for (let k = 0; k < rows; k++) if (Number.isNaN(rad[k * cols])) {
    let kk = -1; for (let o = 1; o < rows && kk < 0; o++) { if (k - o >= 0 && !Number.isNaN(rad[(k - o) * cols])) kk = k - o; else if (k + o < rows && !Number.isNaN(rad[(k + o) * cols])) kk = k + o; }
    if (kk < 0) return null;
    for (let j = 0; j < cols; j++) rad[k * cols + j] = rad[kk * cols + j];
  }
  const sm = new Float32Array(rad);
  for (let pass = 0; pass < 3; pass++) {
    for (let k = 0; k < rows; k++) for (let j = 0; j < cols; j++) {
      const jl = full ? (j - 1 + cols) % cols : Math.max(0, j - 1), jr = full ? (j + 1) % cols : Math.min(cols - 1, j + 1);
      sm[k * cols + j] = (rad[k * cols + jl] + 2 * rad[k * cols + j] + rad[k * cols + jr]) / 4;
    }
    for (let k = 0; k < rows; k++) for (let j = 0; j < cols; j++) {
      const kl = Math.max(0, k - 1), kr = Math.min(rows - 1, k + 1);
      rad[k * cols + j] = (sm[kl * cols + j] + 2 * sm[k * cols + j] + sm[kr * cols + j]) / 4;
    }
  }
  // the band tends to be as wide as the widest row in a short band (tight fabric bridges hollows)
  if (spec.taut) for (let j = 0; j < cols; j++) {
    let mx = 0; for (let k = 0; k < rows; k++) mx = Math.max(mx, rad[k * cols + j]);
    for (let k = 0; k < rows; k++) rad[k * cols + j] = rad[k * cols + j] * (1 - spec.taut) + mx * spec.taut;
  }
  // output: rows + 2 tuck rows, cols (+2 tuck cols for arcs)
  const thick = (spec.thick ?? 0.006) * 100, tuck = (spec.tuck ?? 0.003) * 100;   // cm (model units)
  const RW = rows + 2, CW = full ? cols : cols + 2;
  const vpos = [], vuv = [], vsi = [], vsw = [];
  const cp = new V3();
  const uvK = spec.uv ?? 0.12;
  const lumpAt = (a, u) => {
    let h = 0;
    for (const L of spec.lumps ?? []) {
      let da = Math.abs(a - L.a * Math.PI / 180); if (da > Math.PI) da = 2 * Math.PI - da;
      const ww = L.w * Math.PI / 180;
      h = Math.max(h, L.h * 100 * (1 - sstep(ww * 0.7, ww, da)) * sstep(0, 0.25, u) * sstep(0, 0.25, 1 - u));
    }
    return h;
  };
  for (let kk = 0; kk < RW; kk++) {
    const k = Math.min(rows - 1, Math.max(0, kk - 1));
    const uAcross = kk === 0 ? 0 : kk === RW - 1 ? 1 : (k / (rows - 1));
    for (let jj = 0; jj < CW; jj++) {
      const j = full ? jj : Math.min(cols - 1, Math.max(0, jj - 1));
      const a = angOf(j);
      const edgeRow = kk === 0 || kk === RW - 1, edgeCol = !full && (jj === 0 || jj === CW - 1);
      let prof = Math.min(sstep(-0.05, 0.3, uAcross), sstep(-0.05, 0.3, 1 - uAcross));
      if (!full) { const ua = j / (cols - 1); prof = Math.min(prof, sstep(-0.05, 0.3, ua), sstep(-0.05, 0.3, 1 - ua)); }
      prof = 0.35 + 0.65 * prof;
      const rr = rad[k * cols + j] + ((edgeRow || edgeCol) ? -tuck : thick * prof + lumpAt(a, uAcross));
      const tt = (kk === 0 ? t0 - 0.15 / len : kk === RW - 1 ? t1 + 0.15 / len : tOf(k));
      cp.copy(A).addScaledVector(ax, tt * len).addScaledVector(e1, Math.cos(a) * rr).addScaledVector(e2, Math.sin(a) * rr);
      vpos.push(cp.x, cp.y, cp.z);
      vuv.push(a * (rad[k * cols + j] || 5) * uvK, tt * len * uvK);
      // skin weights: nearest candidate (surface point)
      let bi = 0, bd = Infinity;
      const sx = cp.x - (cp.x - A.x) * 0, sy = cp.y, sz = cp.z;
      for (let c = 0; c < cand.length; c++) {
        const C = cand[c], dd = (C.x - sx) ** 2 + (C.y - sy) ** 2 + (C.z - sz) ** 2;
        if (dd < bd) { bd = dd; bi = c; }
      }
      const SI = mesh.geometry.attributes.skinIndex, SW = mesh.geometry.attributes.skinWeight, vi = cand[bi].i;
      for (let c = 0; c < 4; c++) { vsi.push(SI.getComponent(vi, c)); vsw.push(SW.getComponent(vi, c)); }
    }
  }
  const idx = [];
  const colsQ = full ? CW : CW - 1;
  for (let kk = 0; kk < RW - 1; kk++) for (let jj = 0; jj < colsQ; jj++) {
    const j2 = full ? (jj + 1) % CW : jj + 1;
    const a = kk * CW + jj, b = kk * CW + j2, c = (kk + 1) * CW + jj, d = (kk + 1) * CW + j2;
    idx.push(a, c, b, b, c, d);
  }
  return makeSkinned(skin, vpos, vuv, vsi, vsw, idx, mat, spec.name ?? 'band', !spec.flip);
}

function makeSkinned(skin, vpos, vuv, vsi, vsw, idx, mat, name, flip) {
  const D = skin.shapeData;
  const raw = new Float32Array(vpos.length), inv = D.toModel.clone().invert(), p = new V3();
  for (let i = 0; i < vpos.length; i += 3) { p.set(vpos[i], vpos[i + 1], vpos[i + 2]).applyMatrix4(inv); raw[i] = p.x; raw[i + 1] = p.y; raw[i + 2] = p.z; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(raw, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(vuv, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(vsi, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(vsw, 4));
  if (flip) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return finishMesh(skin, geo, mat, name);
}

// offset copy of body / head triangles: sel(q, n, dom name, uv) -> weight 0..1 (edge at 0.5)
function shell(skin, spec, mat) {
  const D = skin.shapeData, mesh = skin._bodyMesh ??= bodyMesh(skin), g = mesh.geometry;
  const part = spec.part === 'head' ? mesh.material.indexOf(skin.partMats.head) : D.bodyIdx;
  if (part < 0) return null;
  const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const AD = g.attributes.aShapeDir, AW = g.attributes.aShapeW;
  const q = new V3(), n = new V3();
  const wv = new Float32Array(P.count).fill(-1);
  const wOf = i => {
    if (wv[i] >= 0) return wv[i];
    q.set(D.pos[i * 3], D.pos[i * 3 + 1], D.pos[i * 3 + 2]); n.set(D.nrm[i * 3], D.nrm[i * 3 + 1], D.nrm[i * 3 + 2]);
    return (wv[i] = Math.max(0, Math.min(1, spec.sel(q, n, D.names[D.dom[i]], UV.getX(i), UV.getY(i)))));
  };
  const keep = [];
  for (const gr of g.groups) if (gr.materialIndex === part) for (let t = gr.start; t < gr.start + gr.count; t += 3) {
    const w = Math.max(wOf(t), wOf(t + 1), wOf(t + 2));
    if (w > 0.2) keep.push(t);
  }
  if (!keep.length) return null;
  const cnt = keep.length * 3, U = 100;   // model units per metre (cm)
  const aP = new Float32Array(cnt * 3), aN = new Float32Array(cnt * 3), aUv = new Float32Array(cnt * 2), aSI = new Uint16Array(cnt * 4),
    aSW = new Float32Array(cnt * 4), aD = new Float32Array(cnt * 3), aW = new Float32Array(cnt * 4), aG = new Float32Array(cnt);
  const off = (spec.off ?? 0.004) * U, push = new V3(), pr = new V3();
  let o = 0;
  for (const t of keep) for (let k = 0; k < 3; k++, o++) {
    const i = t + k, w = wv[i];
    q.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i).normalize();
    const lift = off * (spec.flatOff ? 1 : 0.6 + 0.4 * sstep(0.3, 0.8, w));
    q.addScaledVector(n, lift);
    if (spec.push) {
      pr.set(D.pos[i * 3], D.pos[i * 3 + 1], D.pos[i * 3 + 2]);
      spec.push(pr, w, push);
      push.applyMatrix3(D.toRaw);
      q.add(push);
    }
    aP.set([q.x, q.y, q.z], o * 3); aN.set([n.x, n.y, n.z], o * 3);
    aUv.set([UV.getX(i), UV.getY(i)], o * 2);
    for (let c = 0; c < 4; c++) { aSI[o * 4 + c] = SI.getComponent(i, c); aSW[o * 4 + c] = SW.getComponent(i, c); aW[o * 4 + c] = AW.getComponent(i, c); }
    aD.set([AD.getX(i), AD.getY(i), AD.getZ(i)], o * 3);
    aG[o] = w;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(aP, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(aN, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(aUv, 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(aSI, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(aSW, 4));
  geo.setAttribute('aShapeDir', new THREE.BufferAttribute(aD, 3));
  geo.setAttribute('aShapeW', new THREE.BufferAttribute(aW, 4));
  geo.setAttribute('aGw', new THREE.BufferAttribute(aG, 1));
  // deform like the body (muscle inflation + garment shape), cut the edge (crisp or ragged)
  const inf = skin.inflate, NB = skin.boneCount;
  const ragged = spec.ragged ?? 0, uvRep = spec.uvRep ?? 40;
  mat.onBeforeCompile = sh => {
    sh.uniforms.uShape = skin.shapeU;
    if (inf) sh.uniforms.uInf = { value: Array.from(inf) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SHAPE_DECL}\nattribute float aGw;\nvarying float vGw;\nvarying vec2 vGuv;\n${inf ? `uniform float uInf[${NB}];` : ''}`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>\n${SHAPE_NORMAL}`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        ${inf ? `#ifdef USE_SKINNING
        transformed += normalize(objectNormal) * (uInf[int(skinIndex.x)] * skinWeight.x + uInf[int(skinIndex.y)] * skinWeight.y
                     + uInf[int(skinIndex.z)] * skinWeight.z + uInf[int(skinIndex.w)] * skinWeight.w);
        #endif` : ''}
        ${SHAPE_VERTEX}
        vGw = aGw; vGuv = uv;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vGw;\nvarying vec2 vGuv;
        float gh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float gn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(gh(i), gh(i + vec2(1, 0)), f.x), mix(gh(i + vec2(0, 1)), gh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <alphatest_fragment>', `
        float gcut = vGw + ${ragged.toFixed(3)} * (gn(vGuv * ${uvRep.toFixed(1)}) * 0.7 + gn(vGuv * ${(uvRep * 2.3).toFixed(1)}) * 0.3 - 0.5);
        if (gcut < 0.5) discard;
        #include <alphatest_fragment>`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>`);
  };
  mat.customProgramCacheKey = () => `garmshell|${inf ? NB : 0}|${ragged}|${uvRep}`;
  return finishMesh(skin, geo, mat, spec.name ?? 'shell');
}

// ------------------------------------------------------------------ sash tails (verlet ribbons)
class Ribbon {
  constructor(skin, opt, mat) {
    this.skin = skin;
    const D = skin.shapeData, b = skin.bones[opt.bone ?? 'Bip01_Pelvis'];
    this.bone = b;
    const bi = D.names.indexOf(b.name);
    const mesh = skin._bodyMesh ??= bodyMesh(skin);
    const bindInv = mesh.skeleton.boneInverses[bi];
    this.local = opt.at.clone().applyMatrix4(bindInv);                      // anchor in bone space
    this.localOut = opt.out.clone().normalize().transformDirection(bindInv);  // outward, bone space
    this.localSide = new V3(0, 1, 0).cross(opt.out).normalize().transformDirection(bindInv);
    this.n = opt.segs ?? 7;
    this.len = opt.len; this.width = opt.width; this.seg = opt.len / this.n;
    this.pts = []; this.prev = [];
    this.inited = false;
    const geo = new THREE.BufferGeometry();
    const nv = (this.n + 1) * 2;
    this.posA = new Float32Array(nv * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.posA, 3));
    const uv = [], idx = [];
    for (let i = 0; i <= this.n; i++) { uv.push(0, i / this.n * opt.len * 8, 1, i / this.n * opt.len * 8); if (i < this.n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3); }
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.mesh.userData.garment = true; this.mesh.name = 'sashTail';
    this.root = skin.model.parent;
    this.root.add(this.mesh);
    this.coll = opt.coll ?? [];
    this.taper = opt.taper ?? 0.7;
  }
  step() {
    const b = this.bone, root = this.root;
    b.updateMatrixWorld(true);
    const A = _r1.copy(this.local).applyMatrix4(b.matrixWorld);
    const out = _r2.copy(this.localOut).transformDirection(b.matrixWorld);
    const side = _r3.copy(this.localSide).transformDirection(b.matrixWorld);
    const rs = root.getWorldScale(_r4).x;
    const L = this.seg * rs;
    if (!this.inited) {
      this.inited = true;
      for (let i = 0; i <= this.n; i++) { const p = A.clone().addScaledVector(out, 0.01 * i).add(_r4.set(0, -L * i, 0)); this.pts.push(p); this.prev.push(p.clone()); }
    }
    const P = this.pts, Pv = this.prev;
    const g = -9.8 * (1 / 3600);
    // collision spheres (thighs / seat), world space
    const S = this.coll.map(c => {
      const bb = this.skin.bones[c.bone]; const ch = this.skin.bones[c.to];
      if (!bb || !ch) return null;
      const a = bb.getWorldPosition(new V3()), z = ch.getWorldPosition(new V3());
      return { a, z, r: c.r * rs };
    }).filter(Boolean);
    for (let i = 1; i <= this.n; i++) {
      const p = P[i], v = _r4.copy(p).sub(Pv[i]).multiplyScalar(0.94);
      Pv[i].copy(p);
      p.add(v); p.y += g;
    }
    for (let it = 0; it < 4; it++) {
      P[0].copy(A);
      for (let i = 0; i < this.n; i++) {
        const a = P[i], c = P[i + 1], d = _r4.copy(c).sub(a), l = d.length() || 1e-6;
        const k = (l - L) / l;
        if (i === 0) c.addScaledVector(d, -k);
        else { a.addScaledVector(d, k * 0.5); c.addScaledVector(d, -k * 0.5); }
      }
      // keep outside the body: half-space in front of the anchor + capsule colliders
      for (let i = 1; i <= this.n; i++) {
        const p = P[i];
        const o = _r5.copy(p).sub(A).dot(out);
        if (o < 0.006 * rs * Math.min(1, i)) p.addScaledVector(out, 0.006 * rs * Math.min(1, i) - o);
        for (const s of S) {
          const ab = _r5.copy(s.z).sub(s.a); const t = Math.max(0, Math.min(1, _r6.copy(p).sub(s.a).dot(ab) / ab.lengthSq()));
          const c = _r6.copy(s.a).addScaledVector(ab, t); const dd = _r7.copy(p).sub(c); const l = dd.length();
          if (l < s.r && l > 1e-6) p.addScaledVector(dd, (s.r - l) / l);
        }
      }
    }
    // ribbon vertices in root space
    const inv = _rm.copy(root.matrixWorld).invert();
    for (let i = 0; i <= this.n; i++) {
      const w = this.width * rs * 0.5 * (1 - this.taper * 0.5 * i / this.n);
      const t = i < this.n ? _r5.copy(P[i + 1]).sub(P[i]) : _r5.copy(P[i]).sub(P[i - 1]);
      const sd = _r6.copy(side).addScaledVector(t.normalize(), -side.dot(t)).normalize();
      const l = _r7.copy(P[i]).addScaledVector(sd, -w).applyMatrix4(inv), r = _r8.copy(P[i]).addScaledVector(sd, w).applyMatrix4(inv);
      this.posA.set([l.x, l.y, l.z, r.x, r.y, r.z], i * 6);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
const _r1 = new V3(), _r2 = new V3(), _r3 = new V3(), _r4 = new V3(), _r5 = new V3(), _r6 = new V3(), _r7 = new V3(), _r8 = new V3(), _rm = new THREE.Matrix4();

// ------------------------------------------------------------------ outfit designs
// shape: [hips/thighs, calves, sleeves, torso] in metres. pieces: list of builders (skin, ctx) -> meshes
const LEGB = S => new Set([`Bip01_${S}_Thigh`, `Bip01_${S}_Calf`]);
const ARMB = S => new Set([`Bip01_${S}_UpperArm`, `Bip01_${S}_Forearm`, `Bip01_${S}_Hand`]);
const WAIST = new Set(['Bip01_Pelvis', 'Bip01_Spine', 'Bip01_L_Thigh', 'Bip01_R_Thigh']);
const both = f => ['L', 'R'].map(f);
const waistAxis = (R, y0, y1) => [new V3(0, R.Bip01_Pelvis.y + y0, R.Bip01_Spine.z), new V3(0, R.Bip01_Pelvis.y + y1, R.Bip01_Spine.z)];

// piece factories ------------------------------------------------------------
const P = {
  // belt / sash round the waist: y range relative to the pelvis bone (cm)
  belt: (y0, y1, matKey, o = {}) => (sk, M) => {
    const R = sk.shapeData.R;
    const m = band(sk, { name: 'belt', axis: waistAxis(R, y0, y1), t: [0, 1], thick: o.thick ?? 0.008, rows: o.rows ?? 5, segs: 48,
      bones: WAIST, maxR: 30, taut: o.taut ?? 0.6, lumps: o.lumps, uv: 0.2 }, M[matKey]);
    return m ? [m] : [];
  },
  // ring on a limb: bone, t range, material, options (arc, thick)
  ring: (bone, to, t, matKey, o = {}) => (sk, M) => both(S => band(sk, { name: o.name ?? 'ring', axis: `Bip01_${S}_${bone}`, to: `Bip01_${S}_${to}`, t,
    thick: o.thick ?? 0.005, rows: o.rows ?? 5, segs: o.segs, arc: o.arc && S === 'R' ? [-o.arc[0], o.arc[1]] : o.arc, bones: o.bones?.(S) ?? (bone === 'Thigh' || bone === 'Calf' ? LEGB(S) : ARMB(S)),
    maxR: o.maxR ?? 16, taut: o.taut ?? 0.5, lumps: S === 'R' ? o.lumps?.map(l => ({ ...l, a: -l.a })) : o.lumps, uv: o.uv ?? 0.25 }, M[matKey])).filter(Boolean),
  // spiral cloth wrap: a few overlapping narrow rings
  wrap: (bone, to, t0, t1, n, matKey, o = {}) => (sk, M) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = t0 + (t1 - t0) * i / n, b = a + (t1 - t0) / n * 1.25;
      out.push(...P.ring(bone, to, [a, b], matKey, { thick: (o.thick ?? 0.003) + 0.0006 * (i % 2), rows: 3, taut: 0.7, ...o })(sk, M));
    }
    return out;
  },
  tails: (list, matKey) => (sk, M) => {
    const R = sk.shapeData.R;
    const out = [];
    for (const t of list) {
      const a = t.a * Math.PI / 180;
      const outD = new V3(Math.sin(a), 0, Math.cos(a));
      // anchor on the belt surface: probe the body radius at that height / angle
      const y = R.Bip01_Pelvis.y + t.y;
      const r = surfaceRadius(sk, y, a) + (t.off ?? 1.2);
      const at = new V3(Math.sin(a) * r, y, R.Bip01_Spine.z + Math.cos(a) * r);
      const rb = new Ribbon(sk, { at, out: outD, len: t.len, width: t.w, segs: 8, taper: t.taper ?? 0.5,
        coll: [{ bone: 'Bip01_L_Thigh', to: 'Bip01_L_Calf', r: 0.095 }, { bone: 'Bip01_R_Thigh', to: 'Bip01_R_Calf', r: 0.095 }] }, M[matKey]);
      out.push(rb);
    }
    return out;
  },
  // offset shell over body / head triangles
  shell: (spec, matKey) => (sk, M) => { const m = shell(sk, spec, M[matKey]); return m ? [m] : []; },
};

function surfaceRadius(sk, y, a) {
  const D = sk.shapeData, p = new V3(); let best = 8;
  const zc = D.R.Bip01_Spine.z;
  for (let i = 0; i < D.dom.length; i++) {
    if (D.matOf[i] !== D.bodyIdx) continue;
    const py = D.pos[i * 3 + 1]; if (Math.abs(py - y) > 1.5) continue;
    deformedPos(sk, i, p);
    const dx = p.x, dz = p.z - zc, r = Math.hypot(dx, dz);
    if (r > 30) continue;
    let da = Math.abs(Math.atan2(dx, dz) - a); if (da > Math.PI) da = 2 * Math.PI - da;
    if (da < 0.12 && r > best) best = r;
  }
  return best;
}

// head-shell selectors (model space cm, relative to the mid-eyebrow bone)
const faceMask = R => (q, n, dom) => {
  const B = R.Bip01_MMiddleEyebrow, dy = q.y - B.y, dz = q.z - B.z;
  const nose = R.Bip01_MNose ?? B;
  if (dom === 'Bip01_MTongue' || dom.includes('Eye')) return 0;
  // outward facing only (no mouth interior)
  const c = new V3(0, B.y - 4, B.z - 9), o = n.dot(new V3().subVectors(q, c).normalize());
  if (o < 0.1) return 0;
  const top = 1 - sstep(nose.y - B.y - 0.5, nose.y - B.y + 1.8 + 1.2 * Math.abs(q.x) / 6, dy);   // from the nose bridge down
  const back = sstep(-14, -9, dz);                                   // up to behind the jaw
  return top * back * sstep(-32, -24, dy);
};

// outfit table ---------------------------------------------------------------
const GARB = {
  Sports_Male_01: {
    mats: S => ({ band: [S.top, { rough: 0.6, sheen: 0.4 }], tape: [S.shoes, { rough: 0.9, sheen: 0.3, ns: 0.9 }],
      acc: [S.accent, { rough: 0.6 }], sash: [mixHex(S.accent, S.bottom, 0.3), { rough: 0.7, sheen: 0.8 }], gold: [S.accent, { rough: 0.35, metal: 0.9, sheen: 0, normal: false }] }),
    A: { shape: [0.012, 0, 0, 0], pieces: [P.belt(-4.5, 1.0, 'band', { thick: 0.006 }),
      P.wrap('Calf', 'Foot', 0.78, 0.96, 3, 'tape', { maxR: 12 })] },
    B: { shape: [0.034, 0, 0, 0], pieces: [P.belt(-4.5, 1.5, 'band', { thick: 0.009 }),
      P.ring('UpperArm', 'Forearm', [0.32, 0.44], 'acc', { thick: 0.007, taut: 0.7 }),
      P.wrap('Calf', 'Foot', 0.74, 0.96, 4, 'tape', { maxR: 12 })] },
    C: { shape: [0.018, 0, 0, 0], pieces: [P.belt(-6.5, 2.5, 'gold', { thick: 0.012, rows: 6, lumps: [{ a: 0, h: 0.012, w: 14 }] }),
      P.ring('UpperArm', 'Forearm', [0.3, 0.4], 'gold', { thick: 0.005, taut: 0.8 }),
      P.ring('Forearm', 'Hand', [0.6, 0.78], 'gold', { thick: 0.004, taut: 0.8 }),
      P.tails([{ a: 75, y: -3, len: 0.34, w: 0.07 }, { a: 95, y: -3.5, len: 0.28, w: 0.06 }], 'sash')] },
  },
  Male_Adult_18: {
    mats: S => ({ pad: [S.accent, { rough: 0.55, sheen: 0.2, cc: 0.3 }], belt: [EXTRA_BELT[S.variant] ?? 0x3a0b10, { rough: 0.6, sheen: 0.2, cc: 0.2 }],
      wrap: [shade(S.top, 1.6), { rough: 0.9, ns: 1 }], mask: [S.top, { rough: 0.9, sheen: 0.5, ns: 0.8 }],
      sash: [S.accent, { rough: 0.75, sheen: 0.7 }], cuff: [S.bottom, { rough: 0.85, ns: 1.0 }], hood: [S.top, { rough: 0.88, sheen: 0.6, ns: 0.8, side: THREE.DoubleSide }] }),
    A: { shape: [0.008, 0.006, 0.006, 0.004], pieces: [
      P.ring('Thigh', 'Calf', [0.3, 0.4], 'belt', { thick: 0.005, lumps: [{ a: -90, h: 0.022, w: 30 }], maxR: 16 }),
      P.ring('Calf', 'Foot', [-0.07, 0.13], 'pad', { arc: [0, 70], thick: 0.014, rows: 6, maxR: 14 }),
      P.ring('Forearm', 'Hand', [0.25, 0.75], 'pad', { arc: [-90, 60], thick: 0.006, rows: 6, maxR: 12 })] },
    B: { shape: [0.024, 0.05, 0.012, 0.002], pieces: [
      P.shell({ part: 'head', sel: null, off: 0.0035, name: 'mask' }, 'mask'),
      P.belt(3, 11, 'sash', { thick: 0.008, rows: 6, taut: 0.7 }),
      P.tails([{ a: 160, y: 6, len: 0.42, w: 0.075 }, { a: -170, y: 5.5, len: 0.36, w: 0.065 }], 'sash'),
      P.wrap('Calf', 'Foot', 0.5, 0.95, 5, 'wrap', { maxR: 16 }),
      P.wrap('Forearm', 'Hand', 0.45, 0.95, 4, 'wrap', { maxR: 12 })] },
    C: { shape: [0.02, 0.026, 0.02, 0.022], pieces: [
      P.ring('Calf', 'Foot', [0.86, 0.97], 'cuff', { thick: 0.007, taut: 0.4 }),
      P.ring('Forearm', 'Hand', [0.86, 0.97], 'cuff', { thick: 0.005, taut: 0.4, maxR: 12 }),
      P.shell({ part: 'body', sel: null, off: 0.004, ragged: 0.55, uvRep: 60, name: 'hoodRim' }, 'hood')] },
  },
  Sports_Female_02: {
    mats: S => ({ acc: [S.accent, { rough: 0.5, sheen: 0.3, cc: 0.2 }], gold: [S.accent, { rough: 0.32, metal: 0.9, sheen: 0, normal: false }],
      sash: [S.accent, { rough: 0.6, sheen: 0.8 }], guard: [mixHex(S.bottom, S.accent, 0.18), { rough: 0.45, cc: 0.4, sheen: 0.1, ns: 0.3 }] }),
    A: { shape: [0, 0, 0, 0.003], pieces: [
      P.ring('Forearm', 'Hand', [0.78, 0.94], 'acc', { thick: 0.005, maxR: 10 }),
      P.ring('Calf', 'Foot', [-0.05, 0.12], 'acc', { arc: [0, 65], thick: 0.01, rows: 6, maxR: 12 })] },
    B: { shape: [0.03, 0.055, 0, 0.004], pieces: [
      P.belt(1, 6.5, 'sash', { thick: 0.007, taut: 0.7 }),
      P.tails([{ a: 40, y: 1.5, len: 0.4, w: 0.065 }, { a: 62, y: 1.0, len: 0.32, w: 0.055 }], 'sash'),
      P.ring('UpperArm', 'Forearm', [0.42, 0.5], 'gold', { thick: 0.004, taut: 0.8, maxR: 10 }),
      P.ring('Forearm', 'Hand', [0.8, 0.92], 'gold', { thick: 0.004, taut: 0.8, maxR: 10 })] },
    C: { shape: [0, 0, 0, 0], pieces: [
      P.belt(2, 5, 'acc', { thick: 0.004 }),
      P.ring('Calf', 'Foot', [0.12, 0.8], 'guard', { arc: [0, 55], thick: 0.007, rows: 8, maxR: 12 }),
      P.ring('Calf', 'Foot', [0.1, 0.14], 'acc', { arc: [0, 58], thick: 0.0085, rows: 3, maxR: 12 }),
      P.ring('Calf', 'Foot', [0.77, 0.81], 'acc', { arc: [0, 58], thick: 0.0085, rows: 3, maxR: 12 }),
      P.ring('Forearm', 'Hand', [0.3, 0.92], 'acc', { arc: [80, 75], thick: 0.0035, rows: 7, maxR: 10 })] },
  },
  Male_Adult_05: {
    mats: S => ({ sash: [mixHex(S.accent, S.top, 0.45), { rough: 0.7, sheen: 0.8 }], leather: [S.shoes, { rough: 0.5, cc: 0.35, sheen: 0.1 }],
      iron: [0x2a2a2c, { rough: 0.38, metal: 0.95, sheen: 0, normal: false }], wrap: [EXTRA_WRAP[S.variant] ?? 0xd8ccb0, { rough: 0.9, ns: 1 }],
      gold: [S.accent, { rough: 0.35, metal: 0.9, sheen: 0, normal: false }] }),
    A: { shape: [0.03, 0.05, 0.008, 0.014], pieces: [
      P.belt(4, 12, 'sash', { thick: 0.012, rows: 6, taut: 0.7 }),
      P.tails([{ a: 18, y: 6, len: 0.45, w: 0.085 }, { a: -14, y: 5.5, len: 0.38, w: 0.07 }], 'sash')] },
    B: { shape: [0.014, 0.016, 0.01, 0.024], pieces: [
      P.belt(4, 11, 'leather', { thick: 0.01, rows: 6, lumps: [{ a: 0, h: 0.016, w: 12 }] }),
      P.wrap('Calf', 'Foot', 0.55, 0.95, 4, 'wrap', { maxR: 16, thick: 0.004 })] },
    C: { shape: [0, 0, 0, 0], pieces: [
      P.belt(4, 12.5, 'leather', { thick: 0.013, rows: 6, lumps: [{ a: 0, h: 0.02, w: 15 }] }),
      P.ring('Forearm', 'Hand', [0.55, 0.85], 'iron', { thick: 0.008, rows: 6, taut: 0.9, maxR: 14 }),
      P.ring('Calf', 'Foot', [-0.07, 0.14], 'leather', { arc: [0, 70], thick: 0.016, rows: 6, maxR: 16 })] },
  },
};
const EXTRA_BELT = { A: 0x4a0b10, B: 0x5a0a10, C: 0x16161a };
const EXTRA_WRAP = { A: 0xa48b66, B: 0xe0d6c0, C: 0x3a3430 };
function mixHex(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t).getHex(); }
function shade(hex, k) { const c = new THREE.Color(hex); c.multiplyScalar(k); return c.getHex(); }

// ------------------------------------------------------------------ apply / rebuild
export function applyGarments(skin, id, S) {
  if (!skin.shapeData || !skin.shapeU) return;
  const G = GARB[id], v = G?.[S.variant];
  const U = skin.unitPerM;
  const sh = v?.shape ?? [0, 0, 0, 0];
  skin.shapeU.value.set(sh[0] * U, sh[1] * U, sh[2] * U, sh[3] * U);
  // geometry depends on the variant; colours only touch materials
  const colKey = JSON.stringify([S.top, S.bottom, S.accent, S.shoes]);
  const cur = skin.garments;
  if (cur && cur.variant === S.variant && cur.id === id) {
    if (cur.colKey !== colKey) { cur.colKey = colKey; recolor(cur, G.mats(S)); }
    return;
  }
  disposeGarments(skin);
  if (!v) return;
  const spec = G.mats(S);
  const M = {};
  for (const [k, [col, o]] of Object.entries(spec)) M[k] = fabric(col, o);
  const meshes = [], ribbons = [];
  const R = skin.shapeData.R;
  for (const make of v.pieces) {
    let list = [];
    try {
      // late-bound selectors (need the rest skeleton)
      list = make(skin, M, R);
    } catch (e) { console.warn('garment piece failed', e); }
    for (const it of list) (it instanceof Ribbon ? ribbons : meshes).push(it);
  }
  const mats = Object.values(M);
  for (const m of mats) skin.mats.push(m);
  skin.garments = { id, variant: S.variant, colKey, meshes, ribbons, mats, M,
    update() {
      for (const r of ribbons) r.step();
      const body = skin.partMats.body;
      for (const m of meshes) if (m.userData.bodyMap && m.material.map !== body.map) {
        Object.assign(m.material, { map: body.map, normalMap: body.normalMap, roughnessMap: body.roughnessMap });
        m.material.color.set(0xffffff); m.material.normalScale.set(1, -1); m.material.roughness = 1; m.material.needsUpdate = true;
      }
    } };
}
function recolor(G, spec) {
  for (const [k, [col]] of Object.entries(spec)) {
    const m = G.M[k]; if (!m) continue;
    m.color.set(col); m.sheenColor.copy(sheenOf(m.color));
  }
}
export function disposeGarments(skin) {
  const G = skin.garments; if (!G) return;
  for (const m of G.meshes) { m.parent?.remove(m); m.geometry.dispose(); }
  for (const r of G.ribbons) { r.mesh.parent?.remove(r.mesh); r.mesh.geometry.dispose(); }
  for (const m of G.mats) { m.dispose(); const i = skin.mats.indexOf(m); if (i >= 0) skin.mats.splice(i, 1); }
  skin.garments = null;
}

// pieces whose selectors need the rest skeleton
GARB.Male_Adult_18.B.pieces[0] = (sk, M) => { const m = shell(sk, { part: 'head', sel: faceMask(sk.shapeData.R), off: 0.0035, name: 'mask' }, M.mask); return m ? [m] : []; };
GARB.Male_Adult_18.C.pieces[2] = (sk, M) => {
  const D = sk.shapeData, R = D.R, B = R.Bip01_MMiddleEyebrow;
  // face-opening rim = open boundary edges of the hood geometry above the collar
  const key = i => Math.round(D.pos[i * 3] * 20) + ',' + Math.round(D.pos[i * 3 + 1] * 20) + ',' + Math.round(D.pos[i * 3 + 2] * 20);
  const E = new Map();
  for (let t = 0; t < D.dom.length; t += 3) {
    if (D.matOf[t] !== D.bodyIdx || D.pos[t * 3 + 1] < B.y - 25) continue;
    for (let k = 0; k < 3; k++) {
      const a = t + k, b = t + (k + 1) % 3, ka = key(a), kb = key(b), e = ka < kb ? ka + '|' + kb : kb + '|' + ka;
      const v = E.get(e); if (v) v.n++; else E.set(e, { n: 1, a, b });
    }
  }
  const rim = [];
  for (const { n, a, b } of E.values()) if (n === 1) for (const i of [a, b]) if (D.pos[i * 3 + 1] > B.y - 11) rim.push(D.pos[i * 3], D.pos[i * 3 + 1], D.pos[i * 3 + 2]);
  if (!rim.length) return [];
  const sel = q => {
    if (q.y < B.y - 12) return 0;
    let best = 1e9;
    for (let k = 0; k < rim.length; k += 3) { const d = (rim[k] - q.x) ** 2 + (rim[k + 1] - q.y) ** 2 + (rim[k + 2] - q.z) ** 2; if (d < best) best = d; }
    return 1 - sstep(1.5, 5.5, Math.sqrt(best));
  };
  const m = shell(sk, { part: 'body', sel, off: 0.0045, ragged: 0.75, uvRep: 22, name: 'hoodRim',
    push: (q, w, out) => out.set(0, -0.5 * w * w, 1.3 * w * w) }, M.hood);
  if (m) m.userData.bodyMap = true;
  return m ? [m] : [];
};
