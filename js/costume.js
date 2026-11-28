import * as THREE from 'three';
import { applyGarments } from './garments.js';

// Fighting costumes for the photo-scanned Rocketbox avatars.
// The avatars ship in everyday clothes; here the body texture is repainted at runtime (same UVs):
// garment regions are found from colour + UV-island position, recoloured with a luminance-preserving
// tint (folds / weave / shading of the original photo texture survive), trims and prints are laid
// along automatically found region boundaries (distance transforms / per-column hem scans), and
// matching roughness / clearcoat / metalness / normal maps are generated (fabric vs leather vs tape
// vs wet skin). Results are cached per avatar, so mirror matches share the work and the textures.

// ------------------------------------------------------------------ colour helpers
const S2L = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const L2S = new Uint8ClampedArray(4096).map((_, i) => { const c = i / 4095; return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) + 0.5; });
const toS = v => L2S[v <= 0 ? 0 : v >= 1 ? 4095 : (v * 4095) | 0];
const lin = h => [S2L[(h >> 16) & 255], S2L[(h >> 8) & 255], S2L[h & 255]];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tick = () => new Promise(r => setTimeout(r, 0));
const hx = s => (typeof s === 'number' ? s : parseInt(String(s).replace('#', ''), 16) || 0);
const scale3 = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const toHex = c => (toS(c[0]) << 16) | (toS(c[1]) << 8) | toS(c[2]);

// ------------------------------------------------------------------ outfit specs
// spec = { variant: 'A'|'B'|'C', top, bottom, accent, shoes: '#rrggbb', tattoo, tape: bool, hairTint?: '#rrggbb'|null }
// Variant A of every avatar reproduces the original costume. The variant picks the garment
// pattern / fixed extras (piping, belts, under-layers); the four colour slots are free.
export const OUTFITS = {
  Sports_Male_01: {   // VEER
    labels: { top: 'Waistband', bottom: 'Trunks', accent: 'Print / Trim', shoes: 'Hand Tape' },
    flags: ['tattoo', 'tape'], hair: true,
    variants: {
      A: { name: 'Agni Flame', top: '#ff7a16', bottom: '#163584', accent: '#ff6a12', shoes: '#eeebe3', tattoo: true, tape: true },
      B: { name: 'Bagh Stripe', top: '#141414', bottom: '#e07a12', accent: '#100c0a', shoes: '#eeebe3', tattoo: true, tape: true },
      C: { name: 'Kala Swarna', top: '#d9a93a', bottom: '#111114', accent: '#d9a93a', shoes: '#26262a', tattoo: false, tape: true },
    },
  },
  Male_Adult_18: {    // KAAL
    labels: { top: 'Hoodie', bottom: 'Pants', accent: 'Panels', shoes: 'Shoes' },
    flags: [], hair: true,
    variants: {
      A: { name: 'Violet Tactical', top: '#121216', bottom: '#18171b', accent: '#3a2363', shoes: '#1b1a1e', tattoo: false, tape: false },
      B: { name: 'Crimson Ninja', top: '#0d0d0f', bottom: '#111113', accent: '#8a0f18', shoes: '#141416', tattoo: false, tape: false },
      C: { name: 'Grey Urban', top: '#6a6e75', bottom: '#33363c', accent: '#2a2c31', shoes: '#e4e4e0', tattoo: false, tape: false },
    },
  },
  Sports_Female_02: { // BIJLI
    labels: { top: 'Top', bottom: 'Leggings', accent: 'Bolt / Trim', shoes: 'Shoes' },
    flags: [], hair: true,
    variants: {
      A: { name: 'Teal Bolt', top: '#007f78', bottom: '#142140', accent: '#5fe6ff', shoes: '#009fc0', tattoo: false, tape: false },
      B: { name: 'White Gold', top: '#ece8de', bottom: '#e2ddd0', accent: '#d4a33a', shoes: '#c9962e', tattoo: false, tape: false },
      C: { name: 'Black Neon', top: '#111114', bottom: '#0c0c10', accent: '#5dff2a', shoes: '#3be01a', tattoo: false, tape: false },
    },
  },
  Male_Adult_05: {    // GAJRAJ
    labels: { top: 'Vest', bottom: 'Trousers', accent: 'Trim', shoes: 'Boots' },
    flags: ['tape'], hair: true,
    variants: {
      A: { name: 'Saffron Vest', top: '#9e6820', bottom: '#4a1216', accent: '#d9a93a', shoes: '#3b2416', tattoo: false, tape: true },
      B: { name: 'Royal Blue', top: '#1d3486', bottom: '#1b1b2c', accent: '#d9a93a', shoes: '#2a1a10', tattoo: false, tape: true },
      C: { name: 'Bare Iron', top: '#1a1816', bottom: '#2b2926', accent: '#b0683a', shoes: '#1c1612', tattoo: false, tape: false },
    },
  },
};
// fixed extras per variant (not exposed as pickers)
const EXTRA = {
  Male_Adult_18: { A: { pipe: 0xb0141e, belt: 0x4a0b10 }, B: { pipe: 0xc9a040, belt: 0x5a0a10 }, C: { pipe: 0xff6a00, belt: 0x16161a } },
  Male_Adult_05: { A: { under: 0x5e1712, wraps: 0xa48b66 }, B: { under: 0xd8ccb0, wraps: 0xe0d6c0 }, C: { under: 'skin', wraps: 0x3a3430 } },
};
const isHex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
export function defaultOutfit(id, variant = 'A') {
  const o = OUTFITS[id]; if (!o) return null;
  const v = o.variants[variant] ?? o.variants.A;
  return { variant: o.variants[variant] ? variant : 'A', top: v.top, bottom: v.bottom, accent: v.accent, shoes: v.shoes, tattoo: v.tattoo, tape: v.tape, hairTint: null };
}
// fill gaps / reject junk (localStorage may hold anything)
export function normalizeOutfit(id, spec) {
  const d = defaultOutfit(id, spec?.variant);
  if (!d) return null;
  if (!spec || typeof spec !== 'object') return d;
  for (const k of ['top', 'bottom', 'accent', 'shoes']) if (isHex(spec[k])) d[k] = spec[k].toLowerCase();
  for (const k of ['tattoo', 'tape']) if (typeof spec[k] === 'boolean') d[k] = spec[k];
  if (isHex(spec.hairTint)) d.hairTint = spec.hairTint.toLowerCase();
  return d;
}
const specKey = (id, s) => [id, s.variant, s.top, s.bottom, s.accent, s.shoes, s.tattoo ? 1 : 0, s.tape ? 1 : 0].join('|');

function loadImage(url) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
}
function imageData(img, w = img.width, h = img.height) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  return g.getImageData(0, 0, w, h);
}
function toCanvas(data, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').putImageData(new ImageData(data, w, h), 0, 0);
  return c;
}

// ------------------------------------------------------------------ paint context
// colour work at full res (2048), material maps (roughness / clearcoat / metalness) at half res
class Ctx {
  constructor(col, nrm, rough) {
    const W = this.W = col.width, H = this.H = col.height, N = W * H;
    this.src = col.data;                    // original sRGB
    this.out = new Uint8ClampedArray(col.data);
    this.L = new Float32Array(N);           // original linear luminance
    this.sat = new Float32Array(N);
    const s = this.src;
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      const r = s[p], g = s[p + 1], b = s[p + 2];
      this.L[i] = 0.2126 * S2L[r] + 0.7152 * S2L[g] + 0.0722 * S2L[b];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      this.sat[i] = mx > 0 ? (mx - mn) / mx : 0;
    }
    this.nrm = nrm;                         // ImageData, modified in place
    this.hgt = new Float32Array(N);         // extra relief (px units) -> normal perturbation
    this.flat = new Float32Array(N);        // 0..1 flatten original normal
    this.MW = rough.width; this.MH = rough.height;
    const M = this.MW * this.MH;
    this.rough = new Float32Array(M);
    for (let i = 0; i < M; i++) this.rough[i] = rough.data[i * 4 + 1] / 255;
    this.roughOv = new Float32Array(M).fill(-1);
    this.cc = new Float32Array(M).fill(1);  // clearcoat weight (skin = wet sheen)
    this.met = new Float32Array(M);
    this.noise = fbmField(256, 7);
  }
  // half-res material cell of a full-res pixel
  mi(i) { const x = i % this.W, y = (i / this.W) | 0; return ((y * this.MH / this.H) | 0) * this.MW + ((x * this.MW / this.W) | 0); }
  nz(x, y, f = 1) { // tiling fbm 0..1, f = frequency multiplier
    const n = this.noise, S = 256, u = (x / this.W) * S * f, v = (y / this.H) * S * f;
    const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0;
    const a = n[((y0 & 255) << 8) | (x0 & 255)], b = n[((y0 & 255) << 8) | ((x0 + 1) & 255)];
    const c = n[(((y0 + 1) & 255) << 8) | (x0 & 255)], d = n[(((y0 + 1) & 255) << 8) | ((x0 + 1) & 255)];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }
  rgb(i) { const p = i * 4; return [this.src[p], this.src[p + 1], this.src[p + 2]]; }
  // write linear colour with blend weight
  put(i, c, w = 1) {
    const p = i * 4, o = this.out;
    if (w >= 1) { o[p] = toS(c[0]); o[p + 1] = toS(c[1]); o[p + 2] = toS(c[2]); return; }
    o[p] += (toS(c[0]) - o[p]) * w; o[p + 1] += (toS(c[1]) - o[p + 1]) * w; o[p + 2] += (toS(c[2]) - o[p + 2]) * w;
  }
  mat(i, rough, cc, met = 0) { const m = this.mi(i); this.roughOv[m] = rough; this.cc[m] = cc; this.met[m] = met; }
}

function fbmField(S, seed) {
  const rnd = (x, y, o) => { let h = (x * 374761393 + y * 668265263 + o * 1442695041 + seed * 97) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const out = new Float32Array(S * S);
  for (let o = 0, amp = 0.5, cell = 32; o < 4; o++, amp *= 0.5, cell /= 2) {
    const n = S / cell;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / cell, v = y / cell, x0 = Math.floor(u), y0 = Math.floor(v);
      let fx = u - x0, fy = v - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const g = (a, b) => rnd(((a % n) + n) % n, ((b % n) + n) % n, o);
      const a = g(x0, y0), b = g(x0 + 1, y0), c = g(x0, y0 + 1), d = g(x0 + 1, y0 + 1);
      out[y * S + x] += amp * (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy);
    }
  }
  return out.map(v => v / 0.9375);
}

// ------------------------------------------------------------------ mask tools
const inBox = (x, y, b) => x >= b[0] && x < b[2] && y >= b[1] && y < b[3];
function mask(C, boxes, pred) {
  const m = new Uint8Array(C.W * C.H), s = C.src;
  for (const b of boxes) for (let y = b[1]; y < b[3]; y++) for (let x = b[0]; x < b[2]; x++) {
    const i = y * C.W + x, p = i * 4;
    if (pred(s[p], s[p + 1], s[p + 2], i, x, y)) m[i] = 1;
  }
  return m;
}
const and = (a, b) => a.map((v, i) => v & b[i]);
const not = (a, b) => a.map((v, i) => v & (1 - b[i]));
// separable box blur (run twice ~ gaussian)
function blur(C, a, r, passes = 2) {
  const W = C.W, H = C.H; let src = Float32Array.from(a); const tmp = new Float32Array(W * H);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) {
      const o = y * W; let acc = 0;
      for (let x = -r; x <= r; x++) acc += src[o + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) {
        tmp[o + x] = acc / (2 * r + 1);
        acc += src[o + Math.min(W - 1, x + r + 1)] - src[o + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = -r; y <= r; y++) acc += tmp[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) {
        src[y * W + x] = acc / (2 * r + 1);
        acc += tmp[Math.min(H - 1, y + r + 1) * W + x] - tmp[Math.max(0, y - r) * W + x];
      }
    }
  }
  return src;
}
// close small holes / remove specks
function clean(C, m, r = 2) { const b = blur(C, m, r, 1); return m.map((_, i) => (b[i] > 0.5 ? 1 : 0)); }
// chamfer distance (px) to the nearest pixel where src == 1
function dist(C, src) {
  const W = C.W, H = C.H, D = new Float32Array(W * H), INF = 1e9, S2 = Math.SQRT2;
  for (let i = 0; i < W * H; i++) D[i] = src[i] ? 0 : INF;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; let d = D[i]; if (!d) continue;
    if (x > 0) d = Math.min(d, D[i - 1] + 1);
    if (y > 0) { d = Math.min(d, D[i - W] + 1); if (x > 0) d = Math.min(d, D[i - W - 1] + S2); if (x < W - 1) d = Math.min(d, D[i - W + 1] + S2); }
    D[i] = d;
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x; let d = D[i]; if (!d) continue;
    if (x < W - 1) d = Math.min(d, D[i + 1] + 1);
    if (y < H - 1) { d = Math.min(d, D[i + W] + 1); if (x < W - 1) d = Math.min(d, D[i + W + 1] + S2); if (x > 0) d = Math.min(d, D[i + W - 1] + S2); }
    D[i] = d;
  }
  return D;
}
// per-column first / last masked row inside a box (-1 if none)
function colScan(C, m, box) {
  const top = new Int32Array(C.W).fill(-1), bot = new Int32Array(C.W).fill(-1);
  for (let x = box[0]; x < box[2]; x++) for (let y = box[1]; y < box[3]; y++) if (m[y * C.W + x]) { if (top[x] < 0) top[x] = y; bot[x] = y; }
  return { top, bot };
}
// shading source: luminance with unwanted print / logos filled from surrounding fabric
function fillLum(C, region, keep, r = 18) {
  const k = new Float32Array(C.W * C.H), v = new Float32Array(C.W * C.H);
  for (let i = 0; i < k.length; i++) if (region[i] && keep[i]) { k[i] = 1; v[i] = C.L[i]; }
  const bk = blur(C, k, r), bv = blur(C, v, r);
  const out = Float32Array.from(C.L), g = meanOf(k, v) / Math.max(1e-6, meanOf(k, k));
  for (let i = 0; i < k.length; i++) if (region[i] && !keep[i]) { const a = sstep(0, 0.02, bk[i]); out[i] = a * (bv[i] / Math.max(1e-6, bk[i])) + (1 - a) * g; }
  return out;
}
// connected components of m containing any of the seed points
function flood(C, m, seeds) {
  const W = C.W, H = C.H, out = new Uint8Array(W * H), st = [];
  for (const [x, y] of seeds) { const i = y * W + x; if (m[i] && !out[i]) { out[i] = 1; st.push(i); } }
  while (st.length) {
    const i = st.pop(), x = i % W;
    const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W];
    for (const j of nb) if (j >= 0 && j < W * H && m[j] && !out[j]) { out[j] = 1; st.push(j); }
  }
  return out;
}
// island pixels inside boxes: everything except near-black texels connected to the box border
// (dark fabric folds / button holes inside an island stay part of it)
function solid(C, boxes, thr = 10) {
  const W = C.W, dark = new Uint8Array(W * C.H), inb = new Uint8Array(W * C.H), seeds = [];
  for (const b of boxes) for (let y = b[1]; y < b[3]; y++) for (let x = b[0]; x < b[2]; x++) {
    const i = y * W + x, p = i * 4; inb[i] = 1;
    if (Math.max(C.src[p], C.src[p + 1], C.src[p + 2]) <= thr) { dark[i] = 1; if (x === b[0] || y === b[1] || x === b[2] - 1 || y === b[3] - 1) seeds.push([x, y]); }
  }
  const bg = flood(C, dark, seeds);
  return inb.map((v, i) => v & (1 - bg[i]));
}
function median(m, src) { const a = []; for (let i = 0; i < m.length; i += 7) if (m[i]) a.push(src[i]); a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0.05; }
function meanOf(m, src) { let s = 0, n = 0; for (let i = 0; i < m.length; i++) if (m[i]) { s += src[i]; n++; } return n ? s / n : 0.1; }

// ------------------------------------------------------------------ painters
// luminance-preserving recolour of a garment region (+ wet blotches, material params, fabric relief)
function garment(C, m, o) {
  const src = o.src ?? C.L, mean = o.mean ?? median(m, src), col = lin(o.col), k = o.contrast ?? 1;
  const W = C.W, wetAmt = o.wet ?? 0.7, nAmp = o.fabric ?? 0.35;
  for (let i = 0; i < m.length; i++) {
    const w = m[i]; if (!w) continue;
    const x = i % W, y = (i / W) | 0;
    let sh = Math.pow(Math.max(1e-5, src[i]) / mean, k);
    sh = sh > 2.2 ? 2.2 : sh < 0.12 ? 0.12 : sh;
    const wet = wetAmt * sstep(0.42, 0.68, C.nz(x, y, 1.6) * 0.75 + C.nz(x, y, 6) * 0.25);
    const g = (o.gain ?? 1) * sh * (1 - 0.32 * wet);
    let c = [col[0] * g, col[1] * g, col[2] * g];
    if (o.colFn) c = o.colFn(c, i, x, y, sh);
    C.put(i, c, w);
    C.mat(i, (o.rough ?? 0.88) * (1 - 0.38 * wet), (o.cc ?? 0.06) + 0.45 * wet, o.met ?? 0);
    if (o.flat) C.flat[i] = Math.max(C.flat[i], o.flat * w);
    if (nAmp) C.hgt[i] += nAmp * (C.nz(x, y, 40) - 0.5);
  }
}
// solid-ish accent (trims, prints): weight array or function, low contrast to underlying shading
function accent(C, w, o) {
  const src = o.src ?? C.L, mean = o.mean, col = lin(o.col), k = o.contrast ?? 0.5, W = C.W;
  for (let i = 0; i < w.length; i++) {
    const a = w[i]; if (a <= 0) continue;
    const x = i % W, y = (i / W) | 0;
    let sh = Math.pow(Math.max(1e-5, src[i]) / mean, k); sh = sh > 1.8 ? 1.8 : sh < 0.25 ? 0.25 : sh;
    const wet = (o.wet ?? 0.6) * sstep(0.42, 0.68, C.nz(x, y, 1.6) * 0.75 + C.nz(x, y, 6) * 0.25);
    const g = sh * (1 - 0.25 * wet) * (o.gain ?? 1);
    let c = o.colFn ? o.colFn(i, x, y) : col;
    C.put(i, [c[0] * g, c[1] * g, c[2] * g], Math.min(1, a));
    if (a > 0.5) C.mat(i, (o.rough ?? 0.6) * (1 - 0.3 * wet), (o.cc ?? 0.15) + 0.3 * wet, o.met ?? 0);
    if (o.h) C.hgt[i] += o.h * Math.min(1, a);
  }
}
// band weight from a distance field: 1 inside [d0, d1], soft edges
function band(dArr, region, d0, d1, soft = 1.2) {
  const w = new Float32Array(dArr.length);
  for (let i = 0; i < w.length; i++) if (region[i]) { const d = dArr[i]; w[i] = sstep(d0 - soft, d0 + soft, d) * (1 - sstep(d1 - soft, d1 + soft, d)); }
  return w;
}

// isSkin: warm, saturated-ish pixels
const isSkin = (r, g, b) => r > 60 && r - b > 22 && r >= g && r - g > 6;
const isBg = (r, g, b) => Math.max(r, g, b) < 9;

// ------------------------------------------------------------------ designs (per avatar)
const DESIGNS = {
  // VEER "Agni Yoddha": shirtless; satin fight trunks deep blue with flame hem, orange waistband,
  // side stripes; white athletic tape on hands / wrists
  async Sports_Male_01(C, S) {
    const V = S.variant;
    const legs = [[0, 0, 660, 940], [1388, 0, 2048, 940]];
    // trunks = everything between the waist skin and the thigh skin, column by column (the
    // fabric has pure-black patches, so colour alone can't separate it from the UV background)
    const skinM = clean(C, mask(C, legs, (r, g, b, i) => isSkin(r, g, b) && C.sat[i] < 0.6 && g > r * 0.5), 5);
    let cloth = new Uint8Array(C.W * C.H);
    for (const b of legs) for (let x = b[0]; x < b[2]; x++) {
      let t = 190, u = 190;
      while (t > b[1] && !skinM[t * C.W + x]) t--;
      while (u < b[3] - 1 && !skinM[u * C.W + x]) u++;
      const inside = skinM[t * C.W + x] && skinM[u * C.W + x];
      for (let y = t + 1; y < u; y++) { const i = y * C.W + x; if (inside || Math.max(C.src[i * 4], C.src[i * 4 + 1], C.src[i * 4 + 2]) > 3) cloth[i] = 1; }
    }
    cloth = clean(C, cloth, 2);
    // plain black fabric = shading reference; logo / text / stripes (and a margin round them) get filled
    let keep = and(cloth, mask(C, legs, (r, g, b, i) => C.sat[i] < 0.3 && Math.max(r, g, b) < 90));
    const med = median(keep, C.L);
    keep = and(keep, C.L.map(v => (v > med * 0.3 && v < med * 2.2 ? 1 : 0)));
    { const d = dist(C, not(cloth, keep)); keep = keep.map((v, i) => (v && d[i] > 6 ? 1 : 0)); }
    const src = fillLum(C, cloth, keep, 26);
    await tick();
    const mean = meanOf(and(cloth, keep), C.L);
    // satin shorts: deeper colour at seams, sheen picks up the folds
    garment(C, cloth, { src, mean, col: hx(S.bottom), contrast: 1.05, gain: V === 'A' ? 0.8 : 0.9, rough: 0.5, cc: 0.25, fabric: 0.25 });
    await tick();
    const bg = not(mask(C, legs, (r, g, b) => Math.max(r, g, b) < 4), cloth);
    const dBg = dist(C, bg);
    await tick();
    const W = C.W;
    // waistband pinstripes: a lifted shade of the trunks colour
    const pin = V === 'A' && hx(S.bottom) === 0x163584 ? lin(0x1b3f9e) : scale3(lin(hx(S.bottom)), 1.25);
    // flame gradient from the accent: hot tips, accent body, deep rim
    const isDef = V === 'A' && hx(S.accent) === 0xff6a12;
    const o1 = lin(hx(S.accent)), y1 = isDef ? lin(0xffc04a) : mix3(scale3(o1, 2.4).map(v => Math.min(1, v)), [1, 1, 1], 0.12), r1 = isDef ? lin(0xb8290a) : scale3(o1, 0.33);
    const gold = V === 'C';
    for (const box of legs) {
      const { top, bot } = colScan(C, cloth, box);
      const wb = new Float32Array(C.W * C.H), fl = new Float32Array(C.W * C.H), st = new Float32Array(C.W * C.H);
      for (let x = box[0]; x < box[2]; x++) {
        if (top[x] < 0) continue;
        for (let y = top[x]; y <= bot[x]; y++) {
          const i = y * W + x; if (!cloth[i]) continue;
          const dt = y - top[x], dh = bot[x] - y;
          // waistband (elastic with two pinstripes)
          if (dt < 50) wb[i] = 1 - sstep(47, 50, dt);
          if (V === 'A') {
            // flame print rising from the hem: tongues lean & waver
            const xx = x + dh * 0.45 + 9 * Math.sin(dh / 13 + x * 0.02);
            const t1 = Math.max(0, Math.sin(xx * 2 * Math.PI / 96)), t2 = Math.max(0, Math.sin(xx * 2 * Math.PI / 61 + 1.7));
            const F = 20 + 92 * Math.pow(t1, 2.4) * (0.55 + 0.45 * C.nz(xx, 0, 8)) + 48 * Math.pow(t2, 3);
            const a = sstep(-1.5, 1.5, F - dh);
            if (a > 0 && dt > 55) fl[i] = a;
            if (dBg[i] < 15 && dt > 50 && dh > F + 6) st[i] = 1 - sstep(12, 15, dBg[i]);
          } else if (V === 'B') {
            // tiger stripes: wavy bands round the leg that taper and break up
            if (dt > 54) {
              const v = (y + 16 * Math.sin(x / 41 + y / 97) + 46 * (C.nz(x, y, 3) - 0.5)) / 58;
              const f = Math.abs(v - Math.floor(v) - 0.5) * 2;
              const th = 0.42 * sstep(0.32, 0.62, C.nz(x * 0.5, y * 1.7, 2.2));
              fl[i] = (1 - sstep(th - 0.05, th + 0.05, f)) * (th > 0.03 ? 1 : 0);
            }
          } else {
            // plain trunks, metallic side stripes + hem band
            if (dBg[i] < 12 && dt > 50) st[i] = 1 - sstep(9, 12, dBg[i]);
            if (dh > 6 && dh < 20 && dt > 50) st[i] = Math.max(st[i], sstep(6, 8, dh) * (1 - sstep(18, 20, dh)));
          }
        }
      }
      accent(C, wb, { src, mean, col: hx(S.top), contrast: 0.55, rough: gold ? 0.45 : 0.7, cc: 0.12, h: 0.6, met: gold ? 0.6 : 0,
        colFn: (i, x, y) => { const dt = y - top[x]; return (Math.abs(dt - 12) < 2.2 || Math.abs(dt - 37) < 2.2) ? pin : lin(hx(S.top)); } });
      if (V === 'A') accent(C, fl, { src, mean, contrast: 0.7, rough: 0.5, cc: 0.25,
        colFn: (i, x, y) => {
          const dh = bot[x] - y; const xx = x + dh * 0.45 + 9 * Math.sin(dh / 13 + x * 0.02);
          const t1 = Math.max(0, Math.sin(xx * 2 * Math.PI / 96)), t2 = Math.max(0, Math.sin(xx * 2 * Math.PI / 61 + 1.7));
          const F = 20 + 92 * Math.pow(t1, 2.4) * (0.55 + 0.45 * C.nz(xx, 0, 8)) + 48 * Math.pow(t2, 3);
          const t = dh / F, e = F - dh;
          if (e < 4) return r1;                               // dark-rim on each tongue
          return t < 0.45 ? mix3(y1, o1, t / 0.45) : mix3(o1, r1, (t - 0.45) / 0.55);
        } });
      if (V === 'B') accent(C, fl, { src, mean, col: hx(S.accent), contrast: 0.8, rough: 0.5, cc: 0.25 });
      accent(C, st, gold ? { src, mean, col: hx(S.accent), contrast: 0.6, rough: 0.35, cc: 0.2, met: 0.85, h: 0.8 }
        : { src, mean, col: V === 'A' ? hx(S.top) : hx(S.accent), contrast: 0.6, rough: 0.5, cc: 0.25 });
      await tick();
    }
    if (S.tattoo) { tattoo(C, 1784, 1330); await tick(); }
    // hand / wrist tape
    if (S.tape) {
      const hands = [[0, 1560, 555, 2048], [1493, 1560, 2048, 2048]];   // (toes sit just inside of these)
      const tape = flood(C, clean(C, mask(C, hands, (r, g, b, i, x, y) => y > 1655 && y < 1838 && isSkin(r, g, b)), 2), [[200, 1750], [1848, 1750]]);
      wrap(C, tape, { col: hx(S.shoes), period: 24, slope: 0.55 });
      await tick();
    }
  },

  // KAAL "Chhaya Shikari": black tactical hooded top with dark-violet panels and red piping,
  // black combat pants, dark red belt, blacked-out shoes
  async Male_Adult_18(C, S) {
    const W = C.W, V = S.variant, X = EXTRA.Male_Adult_18[V];
    const pants = [[0, 0, 640, 900], [1408, 0, 2048, 900]];
    const torso = [[650, 0, 1400, 1345]], sleeves = [[0, 880, 650, 1700], [1398, 880, 2048, 1700]], hood = [[520, 1345, 1540, 1800]];
    const shoes = [[430, 1430, 705, 2048], [1345, 1430, 1625, 2048]];
    const greyish = (r, g, b, i) => C.sat[i] < 0.2 && Math.max(r, g, b) > 28;
    const shoeCol = (r, g, b, i) => !isBg(r, g, b) && (C.sat[i] > 0.16 || Math.max(r, g, b) < 75 || Math.max(r, g, b) > 182);
    // (grey hoodie texels at the outer edge of the shoe boxes belong to the hood's back seam, not the shoes)
    const shoe = clean(C, mask(C, shoes, (r, g, b, i, x, y) => shoeCol(r, g, b, i) && !((inBox(x, y, hood[0]) || (y < 1600 && (x < 522 || x > 1526))) && greyish(r, g, b, i) && Math.max(r, g, b) < 182)), 1);
    let top = and(solid(C, [...torso, ...sleeves, ...hood], 6), mask(C, [...torso, ...sleeves, ...hood], (r, g, b) => !isSkin(r, g, b)));
    top = not(clean(C, top, 2), shoe);
    const pant = mask(C, pants, (r, g, b, i, x, y) => Math.max(r, g, b) > 8);
    const meanTop = median(top, C.L);
    // violet panels: shoulder yokes on sleeves, side panels on torso, centre stripe over the hood
    const panel = new Float32Array(W * C.H), pipe = new Float32Array(W * C.H);
    for (let i = 0; i < top.length; i++) {
      if (!top[i]) continue;
      const x = i % W, y = (i / W) | 0; let e = 1e3;
      if (inBox(x, y, sleeves[0]) || inBox(x, y, sleeves[1])) e = (1125 + 28 * Math.sin(x / 70)) - y;
      else if (inBox(x, y, hood[0])) e = 46 - Math.abs(x - 1024);
      else if (inBox(x, y, torso[0])) e = V === 'B'
        // ninja: wrap-over lapel (diagonal sash across front and back) + shoulder yoke
        ? Math.max(55 - Math.abs((x - 1024) - (150 - 0.7 * Math.abs(y - 772))),
          (120 + 18 * Math.cos((x - 1024) / 75)) - Math.abs(y - 772))
        : Math.max(Math.abs(x - 1024) - (232 + 18 * Math.sin(y / 95)),
          (150 + 22 * Math.cos((x - 1024) / 75)) - Math.abs(y - 772));   // side panels + shoulder yoke (front & back meet at y~772)
      if (e > 0) panel[i] = sstep(0, 1.5, e);
      if (Math.abs(e) < 4.5) pipe[i] = 1 - sstep(2.5, 4.5, Math.abs(e));
    }
    const topHex = hx(S.top), vio = lin(hx(S.accent)), blk = lin(topHex), blkY = 0.2126 * blk[0] + 0.7152 * blk[1] + 0.0722 * blk[2] || 1e-4;
    garment(C, top, { col: topHex, contrast: 1.1, gain: 1.35, mean: meanTop, rough: 0.82, cc: 0.04, fabric: 0.3,
      colFn: (c, i, x, y, sh) => { const t = panel[i]; const g = (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / blkY; return t ? mix3(c, [vio[0] * g, vio[1] * g, vio[2] * g], t) : c; } });
    accent(C, pipe, { col: X.pipe, mean: meanTop, contrast: 0.5, rough: 0.45, cc: 0.3, h: 0.9, met: V === 'B' ? 0.7 : 0 });
    await tick();
    // trousers: black combat pants (keep the cargo folds), belt -> dark red webbing
    // belt row: webbing stripes / leather tag / loops -> one dark-red tactical webbing belt
    const belt = and(pant, mask(C, pants, (r, g, b, i, x, y) => y >= 46 && y <= 86));
    const legs = not(pant, belt);
    garment(C, legs, { col: hx(S.bottom), contrast: 1.15, gain: 1.15, rough: 0.86, cc: 0.05 });
    await tick();
    const bl = blur(C, C.L, 5);
    await tick();
    garment(C, belt, { src: bl, col: X.belt, contrast: 0.5, rough: 0.55, cc: 0.15, fabric: 0.1,
      colFn: (c, i, x, y) => { const e = Math.min(y - 46, 86 - y); return e < 3 ? [c[0] * 0.35, c[1] * 0.35, c[2] * 0.35] : c; } });
    garment(C, shoe, { col: hx(S.shoes), contrast: 0.85, rough: 0.5, cc: 0.3, fabric: 0.1 });
    await tick();
  },
  async Male_Adult_18_head(C, S) { // hoodie collar ring under the chin
    const ring = clean(C, mask(C, [[0, 1150, 2048, 1700]], (r, g, b, i) => C.sat[i] < 0.14 && Math.max(r, g, b) > 70), 2);
    garment(C, ring, { col: hx(S.top), contrast: 0.9, gain: 1.3, rough: 0.82, cc: 0.04 });
    await tick();
  },

  // BIJLI "Toofani Rani": teal athletic top with lightning zig-zag + cyan piping, navy fight
  // leggings with cyan side stripe, white/cyan shoes
  async Sports_Female_02(C, S) {
    const W = C.W, V = S.variant, acc = lin(hx(S.accent)), gold = V === 'B';
    const isDef = V === 'A' && hx(S.accent) === 0x5fe6ff;
    const torso = [[600, 0, 1450, 1650]], legsB = [[0, 1040, 665, 2048], [1385, 1040, 2048, 2048]];
    const shoesB = [[290, 0, 665, 640], [1385, 0, 1760, 640]];
    let topm = and(solid(C, torso), mask(C, torso, (r, g, b, i, x, y) => !isSkin(r, g, b) && C.sat[i] < 0.25));
    topm = clean(C, topm, 2);
    const skin = mask(C, torso, (r, g, b) => isSkin(r, g, b));
    const dSkin = dist(C, skin);
    await tick();
    const meanTop = median(topm, C.L);
    garment(C, topm, { col: hx(S.top), contrast: 1.0, gain: 1.05, mean: meanTop, rough: 0.62, cc: 0.12, fabric: 0.2 });
    await tick();
    accent(C, band(dSkin, topm, 0, gold ? 12 : 9), { col: hx(S.accent), mean: meanTop, contrast: 0.45, rough: gold ? 0.32 : 0.4, cc: 0.3, h: 0.8, met: gold ? 0.85 : 0 });
    await tick();
    // lightning bolt print: front (diagonal) and back (down the spine)
    const bolt = (pts, wHalf) => {
      const w = new Float32Array(W * C.H);
      for (let s = 0; s < pts.length - 1; s++) {
        const [ax, ay] = pts[s], [bx, by] = pts[s + 1], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
        const x0 = Math.min(ax, bx) - 40, x1 = Math.max(ax, bx) + 40, y0 = Math.min(ay, by) - 40, y1 = Math.max(ay, by) + 40;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const i = y * W + x; if (!topm[i]) continue;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
          const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
          const hw = wHalf * (1 - 0.55 * Math.abs((s + t) / (pts.length - 1) - 0.4));
          w[i] = Math.max(w[i], 1 - sstep(hw - 1.5, hw + 1.5, d));
        }
      }
      return w;
    };
    if (V !== 'B') {
    const front = [[720, 1110], [905, 1250], [850, 1290], [1080, 1420], [1020, 1455], [1300, 1590]];
    const back = [[1024, 30], [985, 190], [1060, 230], [990, 420], [1050, 450], [1010, 620]];
    const fw = bolt(front, 17), bw = bolt(back, 15);
    const glowF = blur(C, fw, 6), glowB = blur(C, bw, 6);
    await tick();
    const halo = glowF.map((v, i) => Math.min(1, (v + glowB[i]) * 1.4) * (1 - Math.min(1, fw[i] + bw[i])) * topm[i]);
    accent(C, halo.map(v => v * 0.85), { col: isDef ? 0x23b6d6 : toHex(scale3(acc, 0.55)), mean: meanTop, contrast: 0.7, rough: 0.55, cc: 0.15 });
    await tick();
    const core = fw.map((v, i) => Math.min(1, v + bw[i]));
    const cIn = isDef ? lin(0xd8fbff) : mix3(acc, [1, 1, 1], 0.8), cOut = isDef ? lin(0x1fd3ff) : acc;
    const coreD = blur(C, core, 3, 1);
    await tick();
    accent(C, core, { mean: meanTop, contrast: 0.35, rough: 0.3, cc: 0.4, h: 0.5,
      colFn: i => mix3(cOut, cIn, sstep(0.9, 1.0, coreD[i])) });   // reflective print: white-hot core, accent edge
    }
    // leggings: navy, cargo pockets suppressed (low-pass shading + flattened normals), cyan side stripe
    const leg = clean(C, and(solid(C, legsB), mask(C, legsB, (r, g, b) => !isSkin(r, g, b))), 2);
    const lp = blur(C, C.L, 16);
    await tick();
    const lsrc = C.L.map((v, i) => (leg[i] ? lp[i] * 0.85 + v * 0.15 : v));
    garment(C, leg, { src: lsrc, col: hx(S.bottom), contrast: 1.3, gain: 1.1, rough: 0.5, cc: 0.18, flat: 0.8, fabric: 0.2 });
    await tick();
    // outer side seam runs down the middle of each leg island (found with a colour-band UV probe)
    const stripe = new Float32Array(W * C.H);
    for (let i = 0; i < leg.length; i++) if (leg[i]) {
      const x = i % W, d = x < 1024 ? x - 348 : x - 1700, a = Math.abs(d);
      stripe[i] = (1 - sstep(9, 10.5, a)) + (1 - sstep(1.6, 2.8, Math.abs(a - 17))) * 0.9;
    }
    accent(C, stripe, { col: isDef ? 0x3fd8ff : hx(S.accent), src: lsrc, mean: median(leg, lsrc), contrast: 0.5, rough: 0.35, cc: 0.3, h: 0.6, met: gold ? 0.85 : 0 });
    await tick();
    // shoes: dark parts -> cyan, white leather stays white (cooler), brown soles -> white rubber
    const shoe = mask(C, shoesB, (r, g, b) => Math.max(r, g, b) > 10 && !isSkin(r, g, b) || (r > 70 && r - b > 20 && r - g < 40 && g > 40 && r < 200 && false));
    const sole = mask(C, [[480, 0, 665, 470], [1385, 0, 1570, 470]], (r, g, b) => r > 50 && r - b > 25 && r - g > 15 && g < 130);
    const meanShoe = meanOf(shoe, C.L);
    for (let i = 0; i < shoe.length; i++) {
      if (!shoe[i] || sole[i]) continue;
      const l = C.L[i]; const x = i % W, y = (i / W) | 0;
      const t = sstep(0.05, 0.35, l); // dark -> cyan, light -> white
      const c = mix3(lin(hx(S.shoes)).map(v => v * (0.5 + 4 * l)), [0.86 * (0.4 + l), 0.9 * (0.4 + l), 0.93 * (0.4 + l)], t);
      C.put(i, c); C.mat(i, 0.5, 0.25);
    }
    garment(C, sole, { col: 0xe9eef0, contrast: 0.8, gain: 1.0, rough: 0.6, cc: 0.1 });
    await tick();
    // wrist watch strap -> cyan sports band
    const strap = mask(C, [[704, 1776, 1216, 2048]], (r, g, b, i) => Math.max(r, g, b) > 10 && C.sat[i] < 0.3 && Math.max(r, g, b) < 90);
    garment(C, strap, { col: isDef ? 0x00838f : toHex(scale3(acc, 0.35)), contrast: 0.9, gain: 1.0, rough: 0.4, cc: 0.4 });
    await tick();
  },

  // GAJRAJ "Parvat Pehalwan": earthy saffron wrestler's vest with gold trim, deep-red under-top,
  // forearm / upper arm cloth wraps, dark maroon trousers, oiled leather boots
  async Male_Adult_05(C, S) {
    const W = C.W, V = S.variant, X = EXTRA.Male_Adult_05[V];
    const torso = [[560, 0, 1490, 1900]], sleeves = [[0, 860, 650, 1660], [1398, 860, 2048, 1660]];
    const pants = [[0, 0, 640, 870], [1408, 0, 2048, 870]];
    const boots = [[440, 1560, 735, 2048], [1320, 1560, 1610, 2048], [440, 1420, 590, 1560], [1460, 1420, 1610, 1560]];   // vest hem overlaps the boot shafts' boxes
    const green = (r, g, b) => g >= r - 4 && g > b && Math.max(r, g, b) > 14;
    const notBoot = mask(C, [[0, 0, W, C.H]], (r, g, b, i, x, y) => !boots.some(b => inBox(x, y, b)));
    const isl = and(solid(C, [...torso, ...sleeves]), notBoot);
    const shirt = and(isl, clean(C, mask(C, [...torso, ...sleeves], (r, g, b, i, x, y) => green(r, g, b) || (y >= 1640 && x >= 700 && x <= 1330 && inBox(x, y, torso[0]))), 2));
    const vest = and(not(isl, shirt), mask(C, torso, () => true));
    const vestOnly = not(vest, shirt);
    const sleeve = and(shirt, mask(C, sleeves, () => true));
    const under = not(shirt, sleeve);
    // vest: saffron, pockets softened
    const lp = blur(C, C.L, 6);
    await tick();
    const vsrc = C.L.map((v, i) => (vestOnly[i] ? lp[i] * 0.45 + v * 0.55 : v));
    const meanV = median(vestOnly, vsrc);
    garment(C, vestOnly, { src: vsrc, mean: meanV, col: hx(S.top), contrast: 1.25, gain: 1.0, rough: 0.8, cc: 0.05, flat: 0.25 });
    await tick();
    // under-top: cloth, or (Bare Iron) the avatar's own skin tone, so the open vest reads as bare-chested
    let underCol = X.under, skinLook = false;
    if (underCol === 'skin') {
      skinLook = true;
      const sk = mask(C, [[0, 1720, 520, 2048], [1530, 1720, 2048, 2048]], (r, g, b, i) => isSkin(r, g, b) && C.sat[i] < 0.7 && Math.max(r, g, b) > 90);
      const acc3 = [0, 0, 0]; let n = 0;
      for (let i = 0; i < sk.length; i += 3) if (sk[i]) { const p = i * 4; acc3[0] += S2L[C.src[p]]; acc3[1] += S2L[C.src[p + 1]]; acc3[2] += S2L[C.src[p + 2]]; n++; }
      underCol = n ? toHex(scale3(acc3, 1 / n)) : 0x8a5a40;
    }
    const usrc = skinLook ? blur(C, C.L, 10).map((v, i) => (shirt[i] ? v * 0.7 + C.L[i] * 0.3 : v)) : C.L;
    if (skinLook) await tick();
    const underM = S.tape ? under : shirt;   // no arm wraps -> sleeves keep the under-layer
    garment(C, underM, skinLook
      ? { src: usrc, col: underCol, contrast: 0.7, gain: 1.0, rough: 0.5, cc: 0.6, fabric: 0, flat: 0.6, wet: 0.9 }
      : { col: underCol, contrast: 1.0, gain: 1.0, rough: 0.8, cc: 0.05 });
    await tick();
    // gold trim where the vest meets the under-top (front opening, armholes) and along the hems
    const dShirt = dist(C, shirt);
    await tick();
    const trim = band(dShirt, vestOnly, 0, 20), tcoord = dShirt.map((v, i) => (vestOnly[i] ? Math.min(v, 24) : 99));
    for (const [box, useBot] of [[[560, 760, 1490, 1650], true], [[560, 0, 1490, 760], false]]) {
      const { top, bot } = colScan(C, vestOnly, box);
      for (let x = box[0]; x < box[2]; x++) {
        if (top[x] < 0) continue;
        const e = useBot ? bot[x] : top[x];
        for (let k = 0; k < 24; k++) {
          const y = useBot ? e - k : e + k, i = y * W + x;
          if (vestOnly[i]) { trim[i] = Math.max(trim[i], 1 - sstep(20, 23, k)); tcoord[i] = Math.min(tcoord[i], k); }
        }
      }
    }
    const gold = lin(hx(S.accent)), goldD = hx(S.accent) === 0xd9a93a ? lin(0x8a5a12) : scale3(gold, 0.27);
    accent(C, trim, { col: hx(S.accent), src: vsrc, mean: meanV, contrast: 0.6, rough: 0.38, cc: 0.2, met: 0.85, h: 1.1,
      colFn: (i, x, y) => {   // zari border: two engraved rules with a diamond chain between them
        const d = tcoord[i];
        if (Math.abs(d - 3.5) < 1.3 || Math.abs(d - 16.5) < 1.3) return goldD;
        const dm = Math.abs(Math.sin((x + y) * 0.16)) + Math.abs(Math.sin((x - y) * 0.16));
        return d > 6 && d < 14 && dm < 0.55 ? mix3(gold, goldD, 0.6) : gold;
      } });
    // sleeves -> cream cloth wraps
    if (S.tape) { wrap(C, sleeve, { col: X.wraps, period: 30, slope: 0.35, contrast: 0.9, edge: 0.4 }); await tick(); }
    // trousers -> dark maroon
    const pant = mask(C, pants, (r, g, b) => Math.max(r, g, b) > 10);
    garment(C, pant, { col: hx(S.bottom), contrast: 1.1, gain: 1.0, rough: 0.85, cc: 0.05 });
    await tick();
    // boots -> dark oiled leather
    const boot = and(solid(C, boots), mask(C, boots, () => true));
    garment(C, boot, { col: hx(S.shoes), contrast: 1.3, gain: 1.0, rough: 0.42, cc: 0.35, fabric: 0.05 });
    await tick();
  },
};

// original tribal flame tattoo (upper arm, flames rising toward the shoulder); ink is multiplied
// into the skin so pores / hair / shading stay visible
function tattoo(C, cx, by) {
  const W = C.W, a = new Float32Array(W * C.H);
  const stamp = (x, y, r, v) => {
    for (let yy = Math.floor(y - r - 2); yy <= y + r + 2; yy++) for (let xx = Math.floor(x - r - 2); xx <= x + r + 2; xx++) {
      const d = Math.hypot(xx - x, yy - y), i = yy * W + xx, k = 1 - sstep(r - 1.2, r + 1.2, d);
      if (k > 0) a[i] = v > 0 ? Math.max(a[i], k) : Math.min(a[i], 1 - k);
    }
  };
  const flame = (x0, len, w0, bend, v) => {
    for (let t = 0; t <= 1; t += 0.004) {
      const x = cx + x0 + bend * Math.sin(t * Math.PI * 0.95) - bend * 0.6 * t * t, y = by - t * len;
      stamp(x, y, Math.max(1.5, w0 * Math.pow(1 - t, 0.85)), v);
    }
  };
  // armband arc the flames grow out of
  for (let u = -1; u <= 1; u += 0.004) stamp(cx + u * 150, by + 28 - 26 * Math.cos(u * 1.4), 15 - 6 * Math.abs(u), 1);
  flame(0, 365, 50, 28, 1); flame(-68, 275, 36, -34, 1); flame(68, 285, 36, 34, 1);
  flame(-122, 185, 24, -26, 1); flame(122, 195, 24, 28, 1);
  flame(4, 220, 20, 18, -1); flame(-62, 150, 12, -20, -1); flame(64, 155, 12, 20, -1);   // negative-space cores
  const ink = blur(C, a, 1, 1), inkC = [0.035, 0.045, 0.07];
  for (let i = 0; i < a.length; i++) {
    const k = ink[i] * 0.88; if (k < 0.01) continue;
    const p = i * 4, o = C.out;
    for (let c = 0; c < 3; c++) o[p + c] = toS(S2L[o[p + c]] * (1 - k + k * inkC[c] / 0.2));
  }
}

// athletic tape / cloth wraps: overlapping diagonal layers with relief at the layer edges
function wrap(C, m, o) {
  const W = C.W, col = lin(o.col), mean = meanOf(m, C.L), P = o.period ?? 24, sl = o.slope ?? 0.5;
  for (let i = 0; i < m.length; i++) {
    if (!m[i]) continue;
    const x = i % W, y = (i / W) | 0;
    const u = (y + x * sl) / P, f = u - Math.floor(u);
    const edge = (1 - sstep(0.0, 0.12, f)) * (o.edge ?? 0.22) / 0.22;   // darker overlap line
    let sh = Math.pow(C.L[i] / mean, o.contrast ?? 0.55); sh = Math.min(1.5, Math.max(0.3, sh));
    const grime = 0.9 + 0.1 * C.nz(x, y, 12);
    const wet = 0.6 * sstep(0.45, 0.7, C.nz(x, y, 1.6));
    const g = sh * grime * (1 - 0.22 * edge) * (1 - 0.2 * wet);
    C.put(i, [col[0] * g, col[1] * g, col[2] * g]);
    C.mat(i, 0.85 - 0.3 * wet, 0.05 + 0.35 * wet);
    C.hgt[i] += 1.4 * f + 0.25 * (C.nz(x, y, 50) - 0.5);
    C.flat[i] = Math.max(C.flat[i], 0.35);
  }
}

// ------------------------------------------------------------------ build + cache
function finishNormal(C) {
  const W = C.W, H = C.H, n = C.nrm.data, h = C.hgt, f = C.flat, k = 0.35;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, p = i * 4;
    const gx = (h[i + 1] - h[i - 1]) * 0.5, gy = (h[i + W] - h[i - W]) * 0.5;
    if (!gx && !gy && !f[i]) continue;
    let nx = (n[p] / 255) * 2 - 1, ny = (n[p + 1] / 255) * 2 - 1, nzv = (n[p + 2] / 255) * 2 - 1;
    const fl = f[i]; nx *= 1 - fl; ny *= 1 - fl; nzv = nzv * (1 - fl) + fl;
    nx -= gx * k; ny -= gy * k;                         // stored y is DirectX-style (material normalScale.y = -1)
    const l = Math.hypot(nx, ny, nzv) || 1;
    n[p] = (nx / l * 0.5 + 0.5) * 255; n[p + 1] = (ny / l * 0.5 + 0.5) * 255; n[p + 2] = (nzv / l * 0.5 + 0.5) * 255;
  }
}
function finishMaps(C, skinRough) {
  const M = C.MW * C.MH, rgh = new Uint8ClampedArray(M * 4), cc = new Uint8ClampedArray(M * 4);
  for (let i = 0; i < M; i++) {
    const r = C.roughOv[i] >= 0 ? C.roughOv[i] : C.rough[i] * skinRough;
    const p = i * 4;
    rgh[p] = rgh[p + 1] = rgh[p + 2] = r * 255; rgh[p + 3] = 255;
    rgh[p + 2] = C.met[i] * 255;                        // metalness lives in B (three.js metalnessMap)
    cc[p] = cc[p + 1] = cc[p + 2] = C.cc[i] * 255; cc[p + 3] = 255;
  }
  return { rm: toCanvas(rgh, C.MW, C.MH), cc: toCanvas(cc, C.MW, C.MH) };
}

// decoded source photos, shared by every rebuild of an avatar
const imgCache = new Map();
const srcImage = url => { if (!imgCache.has(url)) { const p = loadImage(url); p.catch(() => imgCache.delete(url)); imgCache.set(url, p); } return imgCache.get(url); };

// results cached per (avatar + outfit spec); a small LRU keeps colour-picker experiments from
// piling up 2k canvases. Builds run one at a time (each is a few hundred ms of yielding work).
const cache = new Map();
const CACHE_MAX = 10;
let queue = Promise.resolve();
const disposePack = t => { if (t) for (const k in t) t[k]?.dispose?.(); };
export function buildCostume(id, base, spec, isStale) {
  if (!DESIGNS[id]) return null;
  const S = normalizeOutfit(id, spec);
  const key = specKey(id, S);
  if (cache.has(key)) { const p = cache.get(key); cache.delete(key); cache.set(key, p); return p; }
  const run = async () => {
    if (isStale?.()) throw new Error('stale');
    const [ci, ni, ri] = await Promise.all(['body_color.jpg', 'body_normal.jpg', 'body_rough.jpg'].map(f => srcImage(base + f)));
    await tick();
    const C = new Ctx(imageData(ci), imageData(ni), imageData(ri));
    await tick();
    await DESIGNS[id](C, S);
    await tick();
    finishNormal(C);
    const maps = finishMaps(C, 0.86);
    const out = { key, color: toCanvas(C.out, C.W, C.H), normal: toCanvas(C.nrm.data, C.W, C.H), ...maps };
    if (DESIGNS[id + '_head']) {
      const [hc, hn, hr] = await Promise.all(['head_color.jpg', 'head_normal.jpg', 'head_rough.jpg'].map(f => srcImage(base + f)));
      await tick();
      const H = new Ctx(imageData(hc), imageData(hn), imageData(hr));
      await DESIGNS[id + '_head'](H, S);
      finishNormal(H);
      const hm = finishMaps(H, 0.85);
      out.head = { color: toCanvas(H.out, H.W, H.H), normal: toCanvas(H.nrm.data, H.W, H.H), ...hm };
    }
    // GPU textures shared by every fighter wearing this outfit
    const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; t.userData.costume = true; return t; };
    const pack = o => ({ map: tex(o.color, true), normalMap: tex(o.normal), roughnessMap: tex(o.rm), clearcoatMap: tex(o.cc) });
    out.tex = pack(out);
    if (out.head) out.head.tex = pack(out.head);
    return out;
  };
  const p = queue.then(run, run);
  queue = p.catch(() => {});
  p.catch(e => { if (cache.get(key) === p) cache.delete(key); if (e?.message !== 'stale') console.warn('costume build failed', id, e); });
  cache.set(key, p);
  // evict the oldest entries (disposing GPU copies is safe: three.js re-uploads if still in use)
  while (cache.size > CACHE_MAX) {
    const [k, old] = cache.entries().next().value; cache.delete(k);
    old.then(o => { disposePack(o.tex); disposePack(o.head?.tex); }, () => {});
  }
  return p;
}

// placeholders so every shader variant (clearcoat / metalness maps) exists from the first compile;
// swapping one texture for another later needs no recompile
let PH = null;
function placeholders() {
  if (PH) return PH;
  const one = v => { const t = new THREE.DataTexture(new Uint8Array([v, v, v, 255]), 1, 1); t.needsUpdate = true; return t; };
  PH = { white: one(255), black: one(0) };
  return PH;
}

// after the first costume, quietly prepare the rest (in each character's saved outfit) so later
// fighter picks swap in instantly
const preferred = {};
export function setPreferredOutfit(id, spec) { preferred[id] = spec; }
let prebuilt = false;
function prebuildOthers(base) {
  if (prebuilt) return; prebuilt = true;
  const root = base.replace(/[^/]+\/$/, '');
  const ids = Object.keys(DESIGNS).filter(k => !k.endsWith('_head'));
  const idle = cb => (window.requestIdleCallback ? requestIdleCallback(cb, { timeout: 4000 }) : setTimeout(cb, 1500));
  const next = () => { const id = ids.shift(); if (!id) return; const p = buildCostume(id, root + id + '/', preferred[id]); (p ?? Promise.resolve()).catch(() => {}).finally(() => idle(next)); };
  idle(next);
}

// hair colour: the shell hair's strand colour uniform (hair.js builds it asynchronously once the
// head texture is decoded, so wait for it). null restores the colour sampled from the photo.
function applyHair(skin, tint, tries = 0) {
  const h = skin.hair;
  if (!h) { if (tries < 60 && (tint || skin._hairTinted)) setTimeout(() => skin.outfitSpec?.hairTint === tint && applyHair(skin, tint, tries + 1), 250); return; }
  const u = h.uniforms;
  if (!h._orig) h._orig = { hair: u.uHairCol.value.clone(), beard: u.uBeardCol.value.clone() };
  if (!tint) { u.uHairCol.value.copy(h._orig.hair); u.uBeardCol.value.copy(h._orig.beard); skin._hairTinted = false; return; }
  // keep some of the photo's darkness so the tint reads as dyed hair, not paint
  const c = new THREE.Color(tint);   // sRGB hex -> linear working colour
  u.uHairCol.value.copy(c).multiplyScalar(0.75);
  u.uBeardCol.value.copy(h._orig.beard).lerp(c.multiplyScalar(0.7), 0.7);
  skin._hairTinted = true;
}

function swapInto(skin, res) {
  const body = skin.partMats?.body, head = skin.partMats?.head;
  const swap = (m, t, withMetal) => {
    for (const k of ['map', 'normalMap', 'roughnessMap']) { const old = m[k]; m[k] = t[k]; if (old && old !== t[k] && !old.userData?.costume) old.dispose(); }
    m.clearcoatMap = t.clearcoatMap;
    if (withMetal) m.metalnessMap = t.roughnessMap;
  };
  swap(body, res.tex, true);
  if (head && res.head) { swap(head, res.head.tex, false); head.roughness = 1; }
  skin.outfitKey = res.key;
}

// (re)dress an existing fighter's skin; resolves true once this spec is showing (false if a newer
// request superseded it). Safe to call rapidly: only the latest request per skin is built.
export async function setOutfit(skin, id, spec) {
  const body = skin?.partMats?.body;
  if (!body || !DESIGNS[id]) return false;
  const S = normalizeOutfit(id, spec);
  skin.outfitSpec = S;
  const tok = skin._outfitTok = (skin._outfitTok ?? 0) + 1;
  applyHair(skin, S.hairTint);
  // garment geometry (silhouette + extra pieces); deferred a microtask so a fighter being
  // constructed has its muscle inflation set up first
  Promise.resolve().then(() => {
    if (skin._outfitTok !== tok) return;
    try { applyGarments(skin, id, S); } catch (e) { console.warn('garments failed', e); }
  });
  if (skin.outfitKey === specKey(id, S)) return true;
  try {
    const res = await buildCostume(id, skin.avatarBase, S, () => skin._outfitTok !== tok);
    if (skin._outfitTok !== tok) return false;
    swapInto(skin, res);
    return true;
  } catch (e) {
    // someone else's superseded build shared our cache key: retry if we're still the latest
    if (e?.message === 'stale') return skin._outfitTok === tok ? setOutfit(skin, id, S) : false;
    throw e;
  }
}

export function applyCostume(skin, id, look) {
  const body = skin.partMats?.body, head = skin.partMats?.head;
  if (!body || !DESIGNS[id]) return;
  const ph = placeholders();
  // wet-in-the-storm skin: glossier coat on skin (clearcoat map keeps dry cloth matte)
  const coat = Math.min(1, (look?.sweat ?? 0.2) + 0.15);
  body.clearcoat = coat; body.clearcoatRoughness = 0.32; body.clearcoatMap = ph.white;
  body.metalness = 1; body.metalnessMap = ph.black;
  if (head) { head.clearcoat = Math.min(1, coat * 0.85); head.clearcoatRoughness = 0.3; head.roughness = 0.85; head.clearcoatMap = ph.white; }
  setOutfit(skin, id, look?.outfitSpec ?? preferred[id])
    .catch(() => { if (!skin.outfitKey) body.metalness = 0; })
    .finally(() => prebuildOthers(skin.avatarBase));
}
