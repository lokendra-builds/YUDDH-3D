import * as THREE from 'three';

// Shell-rendered strand hair for the realistic (Rocketbox) avatars.
//
// The avatars only have hair painted into the head texture. We take the scalp (and, for some,
// beard) triangles of the head material, duplicate them into N shells that share the avatar's
// skeleton, and push each shell out along the skinned normal (leaning along a combed flow
// direction). The fragment shader cuts every shell with procedural strand cells (alpha test),
// strands taper and end at random heights, roots are darkened (self-shadow) and a Kajiya-Kay
// highlight runs along the strand direction. The hairline comes from a mask derived from the
// painted texture itself (dark texels relative to the avatar's own skin tone), so it matches.

// per-avatar look (metres; flow: 'crown' = grows away from the crown whorl, 'back' = tied back)
const CFG = {
  Sports_Male_01: { len: 0.0105, shells: 20, lean: 0.75, flow: 'crown', stretch: 2.2, freq: 560, radius: 0.42, spec: 0.22,
    beard: { len: 0.0018, shells: 6, freq: 900 } },
  Sports_Female_02: { len: 0.0065, shells: 18, lean: 1.5, flow: 'back', stretch: 9, ao: 0.62, freq: 800, radius: 0.62, spec: 0.32 },
  Male_Adult_05: { len: 0.0090, shells: 20, lean: 0.8, flow: 'crown', stretch: 2.2, freq: 600, radius: 0.42, spec: 0.18,
    beard: { len: 0.0032, shells: 9, freq: 820, light: true } },
  // KAAL wears a hood: short dark hair only where it shows (a fringe / temples just under the hood's
  // opening, length clamped to the gap between scalp and hood so nothing pokes through) + stubble
  Male_Adult_18: { len: 0.014, shells: 16, lean: 1.1, flow: 'fringe', stretch: 3, freq: 430, radius: 0.4, spec: 0.03, ao: 0.4,
    hood: true, beard: { len: 0.0022, shells: 7, freq: 950 } },
};

const MASK = 256;

export function addShellHair(skin, id, look) {
  const cfg = CFG[id];
  if (!cfg) return;
  let mesh = null;
  skin.model.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  if (!mesh || !Array.isArray(mesh.material)) return;
  const headMat = skin.partMats?.head;
  const hi = mesh.material.indexOf(headMat);
  if (hi < 0) return;
  const brow = skin.bones.Bip01_MMiddleEyebrow;
  if (!brow) return;

  // rest-pose frame in avatar model space (y up, +z forward, FBX units = cm)
  skin.model.updateMatrixWorld(true);
  const B = skin.model.worldToLocal(brow.getWorldPosition(new THREE.Vector3()));
  const g = mesh.geometry;
  const toModel = mesh.matrix.clone();                       // mesh -> model (mesh is a child of model)
  const nModel = new THREE.Matrix3().getNormalMatrix(toModel);
  const toMeshDir = new THREE.Matrix3().getNormalMatrix(toModel.clone().invert());
  const ws = mesh.getWorldScale(new THREE.Vector3()).x / Math.max(1e-6, skin.model.parent.getWorldScale(new THREE.Vector3()).x);
  const unitPerM = 1 / ws;                                    // metres -> mesh units

  // snapshot head triangles now (bind pose == raw geometry), build once the texture pixels are in
  const tris = [];
  for (const gr of g.groups) if (gr.materialIndex === hi) for (let i = gr.start; i < gr.start + gr.count; i += 3) tris.push(i);
  if (!tris.length) return;

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    try { build(skin, mesh, cfg, img, tris, { B, toModel, nModel, toMeshDir, unitPerM }); }
    catch (e) { console.warn('hair build failed', e); }
  };
  img.onerror = () => console.warn('hair: head texture failed to load');
  img.src = skin.avatarBase + 'head_color.jpg';
}

export function updateShellHair(skin) {
  const h = skin.hair;
  if (!h) return;
  h.uniforms.uTime.value = performance.now() / 1000;
}

// ------------------------------------------------------------------------------------------
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function hsv(r, g, b) {
  const v = Math.max(r, g, b), m = Math.min(r, g, b);
  return [v, v > 1e-4 ? (v - m) / v : 0];
}

function build(skin, mesh, cfg, img, tris, F) {
  const { B, toModel, nModel, toMeshDir, unitPerM } = F;
  // --- texture pixels
  const cv = document.createElement('canvas');
  cv.width = cv.height = MASK;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, MASK, MASK);
  const px = ctx.getImageData(0, 0, MASK, MASK).data;
  const texel = (u, v) => {   // three.js uv (flipY) -> image row
    u = u - Math.floor(u); v = v - Math.floor(v);
    const x = Math.min(MASK - 1, Math.floor(u * MASK)), y = Math.min(MASK - 1, Math.floor((1 - v) * MASK));
    const k = (y * MASK + x) * 4;
    return [px[k] / 255, px[k + 1] / 255, px[k + 2] / 255];
  };

  const g = mesh.geometry;
  const P = g.attributes.position, N = g.attributes.normal, UV = g.attributes.uv;
  const SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  const modelPos = i => p.fromBufferAttribute(P, i).applyMatrix4(toModel);
  const modelNrm = i => n.fromBufferAttribute(N, i).applyMatrix3(nModel).normalize();

  // --- avatar's own skin tone: front of the neck (never hair / beard)
  const vs = [], ss = [];
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const q = modelPos(t + k);
    const dy = q.y - B.y, dz = q.z - B.z;
    if (dy < -19 && dy > -30 && dz > -9 && Math.abs(q.x) < 5) {
      const c = texel(UV.getX(t + k), UV.getY(t + k));
      const [v, s] = hsv(...c);
      if (v > 0.05) { vs.push(v); ss.push(s); }
    }
  }
  const med = a => { a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0.7; };
  const skinV = med(vs), skinS = Math.max(0.15, med(ss));

  // --- colour masks per texel: R scalp hair (dark vs. skin), G beard (darker or greyer than skin)
  const mask = new Uint8Array(MASK * MASK * 4);
  const hairC = (r, gg, b) => { const [v] = hsv(r, gg, b); return 1 - sstep(0.4, 0.62, v / skinV); };
  const beardC = (r, gg, b) => {
    const [v, s] = hsv(r, gg, b);
    const dark = 1 - sstep(0.55, 0.85, v / skinV);
    const grey = cfg.beard?.light ? (1 - sstep(0.6, 0.86, s / skinS)) * sstep(0.25, 0.45, v / skinV) : 0;
    return Math.max(dark, grey);
  };
  const raw = new Float32Array(MASK * MASK * 2);
  for (let i = 0; i < MASK * MASK; i++) {
    const r = px[i * 4] / 255, gg = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
    const black = r + gg + b < 0.03;                       // unused atlas space
    raw[i * 2] = black ? 0 : hairC(r, gg, b);
    raw[i * 2 + 1] = black ? 0 : beardC(r, gg, b);
  }
  for (let y = 0; y < MASK; y++) for (let x = 0; x < MASK; x++) {   // 3x3 blur, softer hairline
    let a = 0, c = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const xx = Math.min(MASK - 1, Math.max(0, x + ox)), yy = Math.min(MASK - 1, Math.max(0, y + oy));
      const k = (yy * MASK + xx) * 2; a += raw[k]; c += raw[k + 1];
    }
    const o = ((MASK - 1 - y) * MASK + x) * 4;               // DataTexture rows are bottom-up
    mask[o] = Math.round(a / 9 * 255); mask[o + 1] = Math.round(c / 9 * 255);
  }
  // B / A: wide blur of R / G = "distance into the hair" (strands thin out towards the hairline)
  {
    const R = 7, tmp = new Float32Array(MASK * MASK * 2);
    for (let pass = 0; pass < 2; pass++) for (let y = 0; y < MASK; y++) for (let x = 0; x < MASK; x++) {
      let a = 0, c = 0;
      for (let d = -R; d <= R; d++) {
        const xx = pass ? x : Math.min(MASK - 1, Math.max(0, x + d)), yy = pass ? Math.min(MASK - 1, Math.max(0, y + d)) : y;
        const k = yy * MASK + xx;
        if (pass) { a += tmp[k * 2]; c += tmp[k * 2 + 1]; } else { a += mask[k * 4]; c += mask[k * 4 + 1]; }
      }
      const k = y * MASK + x;
      if (pass) { mask[k * 4 + 2] = Math.round(a / (2 * R + 1)); mask[k * 4 + 3] = Math.round(c / (2 * R + 1)); }
      else { tmp[k * 2] = a / (2 * R + 1); tmp[k * 2 + 1] = c / (2 * R + 1); }
    }
  }
  if (cfg.hood) for (let k = 0; k < MASK * MASK; k++) { mask[k * 4] = 255; mask[k * 4 + 2] = 255; }   // density comes from geometry
  const maskTex = new THREE.DataTexture(mask, MASK, MASK, THREE.RGBAFormat);
  maskTex.magFilter = THREE.LinearFilter; maskTex.minFilter = THREE.LinearFilter;
  maskTex.wrapS = maskTex.wrapT = THREE.RepeatWrapping;
  maskTex.needsUpdate = true;
  const maskAt = (u, v, ch) => {
    u = u - Math.floor(u); v = v - Math.floor(v);
    const x = Math.min(MASK - 1, Math.floor(u * MASK)), y = Math.min(MASK - 1, Math.floor(v * MASK));
    return mask[(y * MASK + x) * 4 + ch] / 255;
  };

  // --- geometric regions (model space, cm relative to the mid-eyebrow bone)
  const C = new THREE.Vector3(0, B.y - 2, B.z - 9);           // rough head centre
  const geoScalp = q => {
    const dy = q.y - B.y, dz = q.z - B.z;
    const front = sstep(-7.5, -4.5, dz);                      // 1 on the face, 0 behind the temples
    const faceCut = sstep(1.0, 3.0, dy);                       // above the brows
    const backCut = sstep(-14, -10, dy);                       // nape
    return Math.max(front * faceCut, (1 - front) * backCut);
  };
  const geoBeard = q => {
    const dy = q.y - B.y, dz = q.z - B.z;
    return sstep(-9.5, -6.5, dz) * (1 - sstep(-6.2, -4.8, dy)) * sstep(-19, -15, dy);
  };
  const outward = (q, nn) => nn.dot(_t.copy(q).sub(C).normalize());

  // --- hooded avatars: hair density / length from the gap between scalp and hood (ray cast along
  // the scalp normal against the hood triangles); visible fringe = uncovered skin close to the hood
  let hoodD = null, hoodL = null;
  if (cfg.hood) {
    const hoodTris = [];
    const bodyIdx = mesh.material.indexOf(skin.partMats.body);
    const qa = new THREE.Vector3(), qb = new THREE.Vector3(), qc = new THREE.Vector3();
    for (const gr of g.groups) if (gr.materialIndex === bodyIdx) for (let i = gr.start; i < gr.start + gr.count; i += 3) {
      modelPos(i); if (p.y < B.y - 14 && modelPos(i + 1).y < B.y - 14) continue;
      qa.copy(modelPos(i)); qb.copy(modelPos(i + 1)); qc.copy(modelPos(i + 2));
      if (Math.max(qa.y, qb.y, qc.y) < B.y - 14) continue;
      hoodTris.push(qa.x, qa.y, qa.z, qb.x, qb.y, qb.z, qc.x, qc.y, qc.z);
    }
    const ray = (o, d) => {   // nearest hit distance along d (both directions ignored behind)
      let best = Infinity;
      for (let k = 0; k < hoodTris.length; k += 9) {
        const e1x = hoodTris[k + 3] - hoodTris[k], e1y = hoodTris[k + 4] - hoodTris[k + 1], e1z = hoodTris[k + 5] - hoodTris[k + 2];
        const e2x = hoodTris[k + 6] - hoodTris[k], e2y = hoodTris[k + 7] - hoodTris[k + 1], e2z = hoodTris[k + 8] - hoodTris[k + 2];
        const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x;
        const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
        const inv = 1 / det, tx = o.x - hoodTris[k], ty = o.y - hoodTris[k + 1], tz = o.z - hoodTris[k + 2];
        const u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue;
        const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
        const v = (d.x * qx + d.y * qy + d.z * qz) * inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (t > 0 && t < best) best = t;
      }
      return best;
    };
    hoodD = new Map(); hoodL = new Map();
    const gap = new Map(), covered = [];
    const vset = new Set(); for (const t of tris) for (let k = 0; k < 3; k++) vset.add(t + k);
    const od = new THREE.Vector3();
    for (const i of vset) {
      const q = modelPos(i).clone(); const nn = modelNrm(i).clone();
      if (q.y < B.y - 12 || q.z < B.z - 16) continue;
      od.copy(q).sub(C).normalize();
      if (nn.dot(od) < 0.2) continue;                            // eye sockets / mouth
      const gp = ray(q.clone().addScaledVector(nn, -0.05), nn);
      gap.set(i, gp);
      if (gp < 4) covered.push(q);
    }
    const lenCm = cfg.len * unitPerM;
    for (const [i, gp] of gap) {
      const q = modelPos(i).clone();
      if (gp < 4) {                                                // under the hood: as long as the gap allows
        hoodD.set(i, 1); hoodL.set(i, Math.max(0, Math.min(1, (gp - 0.25) / lenCm)));
        continue;
      }
      // uncovered: fringe band below the hood edge (wider at the temples), never over the brows / eyes
      let dmin = Infinity;
      for (const c of covered) { const d = c.distanceToSquared(q); if (d < dmin) dmin = d; }
      dmin = Math.sqrt(dmin);
      const dy = q.y - B.y, side = Math.abs(q.x);
      const band = side > 5.5 ? 2.6 : 1.4;                         // sideburns run further down
      const w = (1 - sstep(band * 0.5, band, dmin)) * sstep(side > 5.5 ? -4.5 : 2.4, side > 5.5 ? -1.5 : 3.6, dy);
      if (w > 0.02) { hoodD.set(i, w); hoodL.set(i, 1); }
    }
  }

  // --- pick triangles
  const sel = [];  // { t, kind }
  const samp = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]];
  const vp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let hairSum = new THREE.Vector3(), hairW = 0, beardSum = new THREE.Vector3(), beardW = 0;
  for (const t of tris) {
    let out = 0;
    for (let k = 0; k < 3; k++) { vp[k].copy(modelPos(t + k)); out += outward(vp[k], modelNrm(t + k)); }
    if (out / 3 < 0.15) continue;                               // mouth interior, eye sockets
    let sS = 0, sB = 0;
    for (const w of samp) {
      const u = UV.getX(t) * w[0] + UV.getX(t + 1) * w[1] + UV.getX(t + 2) * w[2];
      const v = UV.getY(t) * w[0] + UV.getY(t + 1) * w[1] + UV.getY(t + 2) * w[2];
      const q = _t.set(0, 0, 0).addScaledVector(vp[0], w[0]).addScaledVector(vp[1], w[1]).addScaledVector(vp[2], w[2]);
      sS = Math.max(sS, geoScalp(q) * maskAt(u, v, 0));
      if (cfg.beard) sB = Math.max(sB, geoBeard(q) * maskAt(u, v, 1));
    }
    if (hoodD) sS = Math.max(hoodD.get(t) ?? 0, hoodD.get(t + 1) ?? 0, hoodD.get(t + 2) ?? 0);
    if (cfg.beard && sB > 0.12 && sB >= sS) sel.push({ t, kind: 1 });
    else if (sS > 0.12) sel.push({ t, kind: 0 });
    else continue;
    const kind = sel[sel.length - 1].kind;
    for (let k = 0; k < 3; k++) {
      const c = texel(UV.getX(t + k), UV.getY(t + k));
      const m = kind ? beardC(...c) : hairC(...c);
      if (m > 0.8) { if (kind) { beardSum.add(_t.fromArray(c)); beardW++; } else { hairSum.add(_t.fromArray(c)); hairW++; } }
    }
  }
  if (!sel.length) return;
  const srgbToLin = c => new THREE.Color().setRGB(c.x, c.y, c.z, THREE.SRGBColorSpace);
  const hairCol = cfg.hood ? srgbToLin(new THREE.Vector3(0.075, 0.06, 0.055))
    : srgbToLin(hairW ? hairSum.divideScalar(hairW) : new THREE.Vector3(0.12, 0.09, 0.07));
  const beardCol = srgbToLin(beardW ? beardSum.divideScalar(beardW) : new THREE.Vector3(0.3, 0.25, 0.2));

  // --- flow direction (combing), per vertex in mesh space
  const crown = new THREE.Vector3(0, B.y + 8.5, B.z - 13);
  const tie = new THREE.Vector3(0, B.y + 1.5, B.z - 22);
  const flowOf = (q, nn, kind) => {
    const f = new THREE.Vector3();
    if (kind === 1) f.set(0, -1, 0.35);
    else if (cfg.flow === 'back') f.copy(tie).sub(q).normalize().addScaledVector(_dn, 0.25);
    else if (cfg.flow === 'fringe') f.set(Math.sign(q.x || 1) * 0.25, -1, 0.45);   // falls forward / down out of the hood
    else {
      f.copy(q).sub(crown); f.y *= 0.3; f.normalize();
      f.addScaledVector(_dn, 0.55);
      // front hair swept up/sideways a little rather than over the eyes
      const fr = sstep(-6, -1, q.z - B.z);
      f.addScaledVector(_t.set(Math.sign(q.x || 1) * 0.35, 0.3, 0.3), fr);
    }
    f.addScaledVector(nn, -f.dot(nn));
    if (f.lengthSq() < 1e-6) f.set(0, -1, 0).addScaledVector(nn, -nn.y);
    return f.normalize().applyMatrix3(toMeshDir).normalize();
  };

  // --- build the shell geometry
  const shellsOf = k => (k ? cfg.beard.shells : cfg.shells);
  let vcount = 0;
  for (const s of sel) vcount += 3 * shellsOf(s.kind);
  const aPos = new Float32Array(vcount * 3), aNrm = new Float32Array(vcount * 3), aUv = new Float32Array(vcount * 2);
  const aSI = new Float32Array(vcount * 4), aSW = new Float32Array(vcount * 4), aFlow = new Float32Array(vcount * 3);
  const aHLen = new Float32Array(vcount);
  const aHair = new Float32Array(vcount * 3), aUvFlow = new Float32Array(vcount * 2);  // shell (0..1], kind, geometric density
  // per-vertex data cached once per source triangle
  const pre = sel.map(({ t, kind }) => {
    const out = [];
    for (let k = 0; k < 3; k++) {
      const i = t + k;
      const q = modelPos(i).clone(), nn = modelNrm(i).clone();
      out.push({ i, f: flowOf(q, nn, kind), geo: kind ? geoBeard(q) : hoodD ? (hoodD.get(i) ?? 0) : geoScalp(q), len: !kind && hoodL ? (hoodL.get(i) ?? 0) : 1 });
    }
    return out;
  });
  // flow direction in UV space (doubled-angle vector, so mirrored UV islands / sign flips blend fine),
  // averaged over vertices sharing a UV so the strand orientation varies smoothly
  const uvKey = i => Math.round(UV.getX(i) * 4096) + ',' + Math.round(UV.getY(i) * 4096);
  const uvAcc = new Map();
  const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), p0 = new THREE.Vector3();
  for (const tri of pre) {
    const [A, Bv, Cv] = tri.map(x => x.i);
    p0.fromBufferAttribute(P, A);
    e1.fromBufferAttribute(P, Bv).sub(p0); e2.fromBufferAttribute(P, Cv).sub(p0);
    const g11 = e1.dot(e1), g12 = e1.dot(e2), g22 = e2.dot(e2), det = g11 * g22 - g12 * g12;
    if (Math.abs(det) < 1e-12) continue;
    const du1 = UV.getX(Bv) - UV.getX(A), dv1 = UV.getY(Bv) - UV.getY(A);
    const du2 = UV.getX(Cv) - UV.getX(A), dv2 = UV.getY(Cv) - UV.getY(A);
    for (const x of tri) {
      const r1 = e1.dot(x.f), r2 = e2.dot(x.f);
      const a = (g22 * r1 - g12 * r2) / det, b = (g11 * r2 - g12 * r1) / det;
      const fu = a * du1 + b * du2, fv = a * dv1 + b * dv2;
      const l2 = fu * fu + fv * fv;
      if (l2 < 1e-14) continue;
      const k = uvKey(x.i), c = (fu * fu - fv * fv) / l2, sn = 2 * fu * fv / l2;
      const acc = uvAcc.get(k) ?? [0, 0];
      acc[0] += c; acc[1] += sn; uvAcc.set(k, acc);
    }
  }
  for (const tri of pre) for (const x of tri) {
    const acc = uvAcc.get(uvKey(x.i)) ?? [1, 0];
    const l = Math.hypot(acc[0], acc[1]) || 1;
    x.uf = [acc[0] / l, acc[1] / l];
  }
  let o = 0;
  const shellMax = Math.max(cfg.shells, cfg.beard?.shells ?? 0);
  for (let s = 0; s < shellMax; s++) {          // inner shells first (better early-z)
    for (let j = 0; j < sel.length; j++) {
      const kind = sel[j].kind, ns = shellsOf(kind);
      if (s >= ns) continue;
      const h = (s + 1) / ns;
      for (const { i, f, geo, uf, len } of pre[j]) {
        aHLen[o] = len;
        aPos[o * 3] = P.getX(i); aPos[o * 3 + 1] = P.getY(i); aPos[o * 3 + 2] = P.getZ(i);
        aNrm[o * 3] = N.getX(i); aNrm[o * 3 + 1] = N.getY(i); aNrm[o * 3 + 2] = N.getZ(i);
        aUv[o * 2] = UV.getX(i); aUv[o * 2 + 1] = UV.getY(i);
        for (let c = 0; c < 4; c++) { aSI[o * 4 + c] = SI.getComponent(i, c); aSW[o * 4 + c] = SW.getComponent(i, c); }
        aFlow[o * 3] = f.x; aFlow[o * 3 + 1] = f.y; aFlow[o * 3 + 2] = f.z;
        aUvFlow[o * 2] = uf[0]; aUvFlow[o * 2 + 1] = uf[1];
        aHair[o * 3] = h; aHair[o * 3 + 1] = kind; aHair[o * 3 + 2] = geo;
        o++;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(aPos.subarray(0, o * 3), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(aNrm.subarray(0, o * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(aUv.subarray(0, o * 2), 2));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(aSI.subarray(0, o * 4), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(aSW.subarray(0, o * 4), 4));
  geo.setAttribute('aFlow', new THREE.BufferAttribute(aFlow.subarray(0, o * 3), 3));
  geo.setAttribute('aHair', new THREE.BufferAttribute(aHair.subarray(0, o * 3), 3));
  geo.setAttribute('aUvFlow', new THREE.BufferAttribute(aUvFlow.subarray(0, o * 2), 2));
  geo.setAttribute('aHLen', new THREE.BufferAttribute(aHLen.subarray(0, o), 1));

  // --- material
  const head = skin.partMats.head;
  const mat = new THREE.MeshPhysicalMaterial({
    map: head.map, roughness: 0.6, metalness: 0, envMapIntensity: 0.55,
    specularIntensity: 0.25, specularColor: hairCol.clone().multiplyScalar(1 / Math.max(0.02, Math.max(hairCol.r, hairCol.g, hairCol.b))),
    sheen: 0.15, sheenRoughness: 0.5, sheenColor: hairCol.clone().multiplyScalar(2.5),
    alphaTest: 0.5, side: THREE.FrontSide,
  });
  if (cfg.hood) Object.assign(mat, { specularIntensity: 0.06, sheen: 0.04, envMapIntensity: 0.2, roughness: 0.75 });
  const uniforms = {
    uMask: { value: maskTex },
    uLen: { value: cfg.len * unitPerM }, uBeardLen: { value: (cfg.beard?.len ?? 0.002) * unitPerM },
    uLean: { value: cfg.lean }, uFreq: { value: cfg.freq }, uBeardFreq: { value: cfg.beard?.freq ?? 900 },
    uRadius: { value: cfg.radius }, uStretch: { value: new THREE.Vector2(1 / (cfg.stretch ?? 1), 1) }, uSpec: { value: cfg.spec }, uAO: { value: cfg.ao ?? 0.38 },
    uHairCol: { value: hairCol }, uBeardCol: { value: beardCol }, uTime: { value: 0 },
  };
  const inf = skin.inflate, NB = skin.boneCount;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    if (inf) sh.uniforms.uInf = { value: Array.from(inf) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec3 aFlow;
        attribute vec3 aHair;
        attribute vec2 aUvFlow;
        attribute float aHLen;
        varying vec2 vUvFlow;
        uniform float uLen, uBeardLen, uLean;
        ${inf ? `uniform float uInf[${NB}];` : ''}
        varying vec3 vHair;
        varying vec3 vStrandT;`)
      .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
        vec3 hFlow = aFlow;
        #ifdef USE_SKINNING
          hFlow = (skinMatrix * vec4(aFlow, 0.0)).xyz;
        #endif
        hFlow = normalize(hFlow);`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vec3 hN = normalize(objectNormal);
        ${inf ? `#ifdef USE_SKINNING
          transformed += hN * (uInf[int(skinIndex.x)] * skinWeight.x + uInf[int(skinIndex.y)] * skinWeight.y
                             + uInf[int(skinIndex.z)] * skinWeight.z + uInf[int(skinIndex.w)] * skinWeight.w);
        #endif` : ''}
        float hS = aHair.x;
        float hL = (aHair.y > 0.5 ? uBeardLen : uLen) * aHLen;
        float hLean = aHair.y > 0.5 ? 0.9 : uLean;
        // strands rise from the scalp then bend over along the combing direction
        transformed += hN * hL * hS * (1.0 - 0.35 * hS * min(hLean, 1.0)) + hFlow * hL * hLean * hS * hS;
        vHair = aHair;
        vUvFlow = aUvFlow;
        vStrandT = normalize(normalMatrix * (hFlow * hLean + hN * (1.0 - 0.6 * hS)));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uMask;
        uniform float uFreq, uBeardFreq, uRadius, uSpec, uAO;
        uniform vec2 uStretch;
        uniform vec3 uHairCol, uBeardCol;
        varying vec3 vHair;
        varying vec3 vStrandT;
        varying vec2 vUvFlow;
        vec3 hhash(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
          q += dot(q, q.yxz + 33.33);
          return fract((q.xxy + q.yzz) * q.zyx);
        }
        // one jittered grid of strand cross-sections; returns (coverage, strand random)
        vec2 strandGrid(vec2 p, float shell, float dens, float radius) {
          p.y += hhash(vec2(floor(p.x), 3.7)).x + 0.35 * sin(p.x * 0.9 + p.y * 0.05);   // stagger columns
          vec2 ci = floor(p), f = fract(p);
          vec3 r = hhash(ci);
          vec2 c = 0.5 + (r.xy - 0.5) * 0.45;
          float exists = step(r.z, dens * 1.15);
          float lenR = fract(r.z * 7.31 + r.x * 3.1);
          float L = mix(0.45, 1.0, lenR) * mix(0.2, 1.0, dens);
          float taper = clamp(1.0 - shell / L, 0.0, 1.0);
          float rad = radius * pow(taper, 0.6);
          float d = length(f - c);
          float aa = clamp(length(fwidth(p)), 0.02, 0.5);
          return vec2(exists * smoothstep(rad + aa * 0.5, rad - aa * 0.5, d), lenR);
        }
        vec2 strandsDir(vec2 uv, float freq, float shell, float dens, float radius, float ang) {
          // frame rotated to a fixed (quantised) angle: x along the flow, stretched
          float c = cos(ang), s = sin(ang);
          vec2 r = vec2(c * uv.x + s * uv.y, -s * uv.x + c * uv.y) * freq;
          vec2 a = strandGrid(r * uStretch, shell, dens, radius);
          vec2 b = strandGrid(r * 1.13 * uStretch + vec2(17.3, 5.1), shell, dens, radius * 0.9);
          return a.x >= b.x ? a : b;
        }
        vec2 strands(vec2 uv, float freq, float shell, float dens, float radius) {
          #ifdef HAIR_FLOW
            // blend the two nearest of 8 fixed orientations -> no swirl distortion
            float th = atan(vUvFlow.y, vUvFlow.x) * 0.5;
            float k = (th + PI) / (PI / 8.0);
            float k0 = floor(k), t = k - k0;
            vec2 a = strandsDir(uv, freq, shell, dens, radius, k0 * PI / 8.0);
            vec2 b = strandsDir(uv, freq, shell, dens, radius, (k0 + 1.0) * PI / 8.0);
            a.x *= min(1.0, 2.0 - 2.0 * t); b.x *= min(1.0, 2.0 * t);
            return a.x >= b.x ? a : b;
          #else
            return strandsDir(uv, freq, shell, dens, radius, 0.0);
          #endif
        }`)
      .replace('#include <map_fragment>', `
        float hShell = vHair.x;
        bool beard = vHair.y > 0.5;
        vec4 mk = texture2D(uMask, vMapUv);
        float mval = beard ? mk.g : mk.r;
        float inner = smoothstep(0.25, 0.8, beard ? mk.a : mk.b);
        float dens = clamp(mval * vHair.z * mix(0.25, 1.0, inner), 0.0, 1.0);
        float freq = beard ? uBeardFreq : uFreq;
        float rad = (beard ? 0.24 : uRadius) * mix(0.6, 1.0, dens);
        // level of detail: never let strand cells get below ~2 px (no shimmering at range)
        float fp = length(fwidth(vMapUv * freq));
        float lod = max(0.0, log2(fp / 0.45));
        float l0 = floor(lod);
        vec2 s0 = strands(vMapUv, freq * exp2(-l0), hShell, dens, rad);
        vec2 s1 = strands(vMapUv, freq * exp2(-l0 - 1.0), hShell, dens, rad);
        vec2 st = mix(s0, s1, smoothstep(0.0, 1.0, lod - l0));
        vec4 texelColor = texture2D(map, vMapUv);
        vec3 base = beard ? uBeardCol : uHairCol;
        #ifdef HAIR_NOTEX
          vec3 hc = beard ? mix(base, texelColor.rgb, smoothstep(0.45, 0.9, mval) * 0.85) : base;
        #else
          vec3 hc = mix(base, texelColor.rgb, smoothstep(0.45, 0.9, mval) * 0.85);
        #endif
        hc *= mix(0.78, 1.18, st.y);                          // per-strand tone variation
        // self-shadowing towards the roots (weaker where hair is sparse: hairline, stubble)
        float occl = beard ? 0.7 : mix(0.75, uAO, smoothstep(0.3, 0.9, dens));
        hc *= mix(occl, 1.0, pow(hShell, 0.75));
        hc = mix(hc, hc * vec3(1.12, 1.06, 1.0), hShell * hShell * 0.5);  // lighter tips
        diffuseColor.rgb *= hc;
        diffuseColor.a = st.x;
        float hairAO = mix(occl, 1.0, hShell);`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 T = normalize(vStrandT);
          vec3 Vv = normalize(vViewPosition);
          vec3 hl = vec3(0.0);
          #if NUM_DIR_LIGHTS > 0
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 Ld = directionalLights[i].direction;
              float nl = saturate(dot(normal, Ld) * 0.5 + 0.5);
              vec3 Hh = normalize(Ld + Vv);
              float th = dot(T, Hh);
              float sth = sqrt(max(0.0, 1.0 - th * th));
              // primary (white, sharp) + secondary (tinted, shifted, broad) Kajiya-Kay lobes
              float th2 = dot(normalize(T + normal * 0.25), Hh);
              float s2 = sqrt(max(0.0, 1.0 - th2 * th2));
              hl += directionalLights[i].color * nl * (pow(sth, 90.0) * 0.6 + pow(s2, 18.0) * 0.5 * diffuseColor.rgb * 4.0);
            }
          #endif
          outgoingLight += hl * uSpec * hairAO;
          outgoingLight *= mix(1.0, hairAO, 0.25);
        }
        #include <opaque_fragment>`);
  };
  mat.defines = {};
  if ((cfg.stretch ?? 1) > 1) mat.defines.HAIR_FLOW = '';
  if (cfg.hood) mat.defines.HAIR_NOTEX = '';
  mat.customProgramCacheKey = () => 'shellhair' + (inf ? NB : 0) + ((cfg.stretch ?? 1) > 1 ? 'f' : '') + (cfg.hood ? 'h' : '');
  skin.mats.push(mat);

  const hm = new THREE.SkinnedMesh(geo, mat);
  hm.name = 'shellHair';
  hm.position.copy(mesh.position); hm.quaternion.copy(mesh.quaternion); hm.scale.copy(mesh.scale);
  hm.bindMode = mesh.bindMode;
  hm.bind(mesh.skeleton, mesh.bindMatrix);
  hm.frustumCulled = false;
  hm.castShadow = false; hm.receiveShadow = true;
  mesh.parent.add(hm);
  skin.hair = { mesh: hm, uniforms, mat };
}
const _t = new THREE.Vector3(), _dn = new THREE.Vector3(0, -1, 0);
