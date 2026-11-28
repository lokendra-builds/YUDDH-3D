// Procedural dusk temple-courtyard arena. No external assets: every texture is
// painted on a canvas at startup.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const RING_RADIUS = 6.8;
const STAGE_RADIUS = 9;
const GROUND_Y = -0.9;

// Small deterministic PRNG so the arena looks the same every load.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function canvasTexture(canvas, { srgb = true, repeat = null, aniso = 4 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.anisotropy = aniso;
  return tex;
}

function speckle(ctx, w, h, count, rand, light = 255, alpha = 0.06) {
  for (let i = 0; i < count; i++) {
    const v = rand() < 0.5 ? 0 : light;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    const s = 1 + rand() * 3;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
}

// ---------------------------------------------------------------- sky ----
// Equirectangular canvas: dusk gradient, sun glow, stars, layered mountains.
function makeSkyTexture(sunU) {
  const W = 2048, H = 1024;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = mulberry32(7);
  const horizon = H / 2;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0.0, '#070a1f');
  g.addColorStop(0.22, '#141a3f');
  g.addColorStop(0.36, '#33295a');
  g.addColorStop(0.44, '#7a4268');
  g.addColorStop(0.485, '#d8745a');
  g.addColorStop(0.5, '#f3a463');
  g.addColorStop(0.5001, '#3b2a3e');
  g.addColorStop(1.0, '#1b1424');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // stars (upper sky only, fading toward horizon)
  for (let i = 0; i < 900; i++) {
    const y = Math.pow(rand(), 1.6) * horizon * 0.8;
    const x = rand() * W;
    const a = (1 - y / (horizon * 0.8)) * (0.3 + rand() * 0.7);
    ctx.fillStyle = `rgba(255,${230 + rand() * 25 | 0},${210 + rand() * 45 | 0},${a})`;
    const s = rand() < 0.04 ? 2 : 1;
    ctx.fillRect(x, y, s, s);
  }

  // sun glow near the horizon (drawn at sunU and wrapped copies)
  for (const off of [-W, 0, W]) {
    const sx = sunU * W + off;
    const glow = ctx.createRadialGradient(sx, horizon - 10, 0, sx, horizon - 10, 520);
    glow.addColorStop(0, 'rgba(255,214,150,0.95)');
    glow.addColorStop(0.08, 'rgba(255,170,100,0.6)');
    glow.addColorStop(0.35, 'rgba(240,110,90,0.18)');
    glow.addColorStop(1, 'rgba(240,110,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 520, 0, 1040, horizon);
  }

  // thin cloud streaks
  for (let i = 0; i < 26; i++) {
    const y = horizon - 40 - rand() * 190;
    const x = rand() * W;
    const len = 120 + rand() * 380;
    const a = 0.03 + rand() * 0.06;
    ctx.fillStyle = `rgba(255,150,140,${a})`;
    for (const off of [-W, 0, W]) {
      ctx.beginPath();
      ctx.ellipse(x + off, y, len, 3 + rand() * 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // moon opposite the sun
  const mu = ((sunU + 0.5) % 1) * W;
  const my = horizon * 0.42;
  const mg = ctx.createRadialGradient(mu, my, 0, mu, my, 90);
  mg.addColorStop(0, 'rgba(220,225,255,0.35)');
  mg.addColorStop(1, 'rgba(220,225,255,0)');
  ctx.fillStyle = mg;
  ctx.fillRect(mu - 90, my - 90, 180, 180);
  ctx.fillStyle = '#e9e6f5';
  ctx.beginPath();
  ctx.arc(mu, my, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2048';
  ctx.beginPath();
  ctx.arc(mu + 7, my - 4, 14, 0, Math.PI * 2);
  ctx.fill();

  // mountain layers (periodic so the panorama wraps seamlessly)
  const layers = [
    { amp: 95, base: 30, col: '#5a3b63', fade: '#7c4a66', k: [2, 3, 7, 13], seed: 1 },
    { amp: 70, base: 12, col: '#3a2747', fade: '#4d3150', k: [3, 5, 11, 19], seed: 2 },
    { amp: 42, base: -2, col: '#231a2e', fade: '#2e2134', k: [4, 9, 17, 29], seed: 3 },
  ];
  for (const L of layers) {
    const r = mulberry32(L.seed * 101);
    const ph = L.k.map(() => r() * Math.PI * 2);
    const wt = L.k.map((_, i) => 1 / (i + 1) + r() * 0.3);
    const sum = wt.reduce((a, b) => a + b, 0);
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const u = x / W;
      let h = 0;
      for (let i = 0; i < L.k.length; i++) h += wt[i] * Math.sin(u * Math.PI * 2 * L.k[i] + ph[i]);
      h = (h / sum) * 0.5 + 0.5; // 0..1
      h = Math.pow(h, 1.4);
      ctx.lineTo(x, horizon - L.base - h * L.amp);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    const mgr = ctx.createLinearGradient(0, horizon - L.base - L.amp, 0, horizon + 10);
    mgr.addColorStop(0, L.col);
    mgr.addColorStop(1, L.fade);
    ctx.fillStyle = mgr;
    ctx.fill();
  }

  // haze band at the horizon so fogged ground blends in
  const haze = ctx.createLinearGradient(0, horizon - 30, 0, horizon + 40);
  haze.addColorStop(0, 'rgba(74,52,80,0)');
  haze.addColorStop(0.55, 'rgba(74,52,80,0.85)');
  haze.addColorStop(1, 'rgba(74,52,80,1)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, horizon - 30, W, 70);
  ctx.fillStyle = '#4a3450';
  ctx.fillRect(0, horizon + 40, W, H);

  const tex = canvasTexture(c, { aniso: 1 });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

// -------------------------------------------------------------- floor ----
// Polar flagstones + bronze inlay emblem + inlaid boundary band.
function makeFloorTextures() {
  const S = 2048;
  const cx = S / 2;
  const k = (S / 2) / STAGE_RADIUS; // px per world unit
  const col = makeCanvas(S, S);
  const bmp = makeCanvas(S, S);
  const c = col.getContext('2d');
  const b = bmp.getContext('2d');
  const rand = mulberry32(42);

  c.fillStyle = '#2a2524';
  c.fillRect(0, 0, S, S);
  b.fillStyle = '#000';
  b.fillRect(0, 0, S, S);

  const tile = (r0, r1, a0, a1, shade, warm) => {
    const path = (ctx) => {
      ctx.beginPath();
      ctx.arc(cx, cx, r1 * k, a0, a1);
      ctx.arc(cx, cx, r0 * k, a1, a0, true);
      ctx.closePath();
    };
    path(c);
    const base = 92 + shade;
    c.fillStyle = `rgb(${base + warm},${base - 4},${base - 8 - warm * 0.5})`;
    c.fill();
    c.lineWidth = 5;
    c.strokeStyle = 'rgba(20,16,16,0.9)';
    c.stroke();
    path(b);
    const bv = 150 + shade * 2;
    b.fillStyle = `rgb(${bv},${bv},${bv})`;
    b.fill();
    b.lineWidth = 7;
    b.strokeStyle = '#000';
    b.stroke();
  };

  // ring layout: [innerR, outerR, darker?]
  const rings = [];
  let r = 2.3;
  while (r < STAGE_RADIUS) {
    const w = r < RING_RADIUS ? 0.9 : 0.75;
    let r1 = Math.min(r + w, STAGE_RADIUS + 0.05);
    if (r < RING_RADIUS && r1 > RING_RADIUS - 0.12) r1 = RING_RADIUS - 0.12;
    rings.push([r, r1]);
    r = r1 < RING_RADIUS && r1 >= RING_RADIUS - 0.12 ? RING_RADIUS + 0.12 : r1;
  }
  for (const [r0, r1] of rings) {
    const outer = r0 > RING_RADIUS;
    const n = Math.max(8, Math.round((Math.PI * 2 * (r0 + r1) * 0.5) / (outer ? 0.95 : 1.25)));
    const off = rand() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a0 = off + (i / n) * Math.PI * 2;
      const a1 = off + ((i + 1) / n) * Math.PI * 2;
      const shade = (rand() - 0.5) * 26 - (outer ? 24 : 0);
      tile(r0, r1, a0, a1, shade, rand() * 10);
    }
  }

  // central slab
  c.beginPath();
  c.arc(cx, cx, 2.3 * k, 0, Math.PI * 2);
  c.fillStyle = '#4b4241';
  c.fill();
  b.beginPath();
  b.arc(cx, cx, 2.3 * k - 3, 0, Math.PI * 2);
  b.fillStyle = '#a0a0a0';
  b.fill();

  // stone grain
  speckle(c, S, S, 60000, rand, 255, 0.08);
  for (let i = 0; i < 260; i++) {
    // faint cracks
    c.strokeStyle = `rgba(15,12,12,${0.15 + rand() * 0.25})`;
    c.lineWidth = 1 + rand();
    let x = rand() * S, y = rand() * S;
    c.beginPath();
    c.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += (rand() - 0.5) * 40;
      y += (rand() - 0.5) * 40;
      c.lineTo(x, y);
    }
    c.stroke();
  }

  // ---- emblem: "Ember Compass" — eight-point star, crescent blades, rings
  const gold = '#c79a4a';
  const goldDark = '#6e4f22';
  const inlay = (ctx, isBump, drawFn) => {
    ctx.save();
    ctx.translate(cx, cx);
    drawFn(ctx, isBump);
    ctx.restore();
  };
  const emblem = (ctx, bump) => {
    const fillC = bump ? '#e0e0e0' : gold;
    const lineC = bump ? '#e0e0e0' : gold;
    const dark = bump ? '#606060' : goldDark;
    ctx.lineJoin = 'round';
    // outer double ring + ticks
    ctx.strokeStyle = lineC;
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(0, 0, 2.2 * k, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 1.95 * k, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r0 = 1.97 * k, r1 = (i % 6 === 0 ? 2.18 : 2.08) * k;
      ctx.lineWidth = i % 6 === 0 ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.stroke();
    }
    // eight-point star
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const rr = (i % 2 === 0 ? (i % 4 === 0 ? 1.85 : 1.35) : 0.62) * k;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = dark;
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = lineC;
    ctx.stroke();
    // inner disc
    ctx.beginPath(); ctx.arc(0, 0, 0.78 * k, 0, Math.PI * 2);
    ctx.fillStyle = bump ? '#909090' : '#3a2f2b'; ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = lineC; ctx.stroke();
    // three swirling crescent blades
    ctx.fillStyle = fillC;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.rotate((i / 3) * Math.PI * 2);
      ctx.beginPath();
      ctx.arc(0, -0.3 * k, 0.38 * k, -Math.PI * 0.5, Math.PI * 0.6, false);
      ctx.arc(0.1 * k, -0.36 * k, 0.26 * k, Math.PI * 0.55, -Math.PI * 0.45, true);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, 0.1 * k, 0, Math.PI * 2); ctx.fill();
  };
  inlay(c, false, emblem);
  inlay(b, true, emblem);

  // boundary band inlay (metal strip at the ring radius)
  for (const [ctx, colr, w] of [[c, '#8a6a3c', 0.2], [b, '#d0d0d0', 0.2]]) {
    ctx.beginPath();
    ctx.arc(cx, cx, RING_RADIUS * k, 0, Math.PI * 2);
    ctx.lineWidth = w * k;
    ctx.strokeStyle = colr;
    ctx.stroke();
  }
  c.beginPath();
  c.arc(cx, cx, RING_RADIUS * k, 0, Math.PI * 2);
  c.lineWidth = 0.08 * k;
  c.strokeStyle = '#e8c27a';
  c.stroke();

  // subtle wear: darker toward the rim, lighter where fighters stand
  const wear = c.createRadialGradient(cx, cx, 0, cx, cx, STAGE_RADIUS * k);
  wear.addColorStop(0, 'rgba(255,240,220,0.05)');
  wear.addColorStop(0.7, 'rgba(0,0,0,0)');
  wear.addColorStop(1, 'rgba(0,0,0,0.35)');
  c.fillStyle = wear;
  c.fillRect(0, 0, S, S);

  return { map: col, bump: bmp };
}

function makeBrickTexture(w, h, rows, cols, seed, base = [86, 76, 72]) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  ctx.fillStyle = '#1e1a19';
  ctx.fillRect(0, 0, w, h);
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const cw = w / cols;
    const off = (r % 2) * cw * 0.5;
    for (let i = -1; i <= cols; i++) {
      const v = (rand() - 0.5) * 22;
      ctx.fillStyle = `rgb(${base[0] + v | 0},${base[1] + v | 0},${base[2] + v | 0})`;
      ctx.fillRect(i * cw + off + 2, r * rh + 2, cw - 4, rh - 4);
    }
  }
  speckle(ctx, w, h, (w * h) / 40, rand, 255, 0.1);
  return c;
}

function makeGroundTexture() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const rand = mulberry32(99);
  ctx.fillStyle = '#191516';
  ctx.fillRect(0, 0, S, S);
  const n = 4;
  const cs = S / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 46 + (rand() - 0.5) * 16;
      ctx.fillStyle = `rgb(${v + 4 | 0},${v | 0},${v - 2 | 0})`;
      ctx.fillRect(x * cs + 3, y * cs + 3, cs - 6, cs - 6);
    }
  }
  speckle(ctx, S, S, 9000, rand, 255, 0.08);
  return c;
}

function makeBannerTexture() {
  const W = 128, H = 320;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#5e1418');
  g.addColorStop(1, '#3a0c14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#c99a4c';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, W - 16, H - 40);
  // swallowtail end
  ctx.fillStyle = '#c99a4c';
  ctx.fillRect(8, H - 52, W - 16, 4);
  // simplified emblem
  ctx.save();
  ctx.translate(W / 2, 110);
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? (i % 4 === 0 ? 44 : 32) : 15;
    i === 0 ? ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a1016';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // three bars
  ctx.fillStyle = '#c99a4c';
  for (let i = 0; i < 3; i++) ctx.fillRect(W / 2 - 22, 190 + i * 18, 44, 6);
  // cut the swallowtail notch
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(W / 2, H - 30); ctx.lineTo(W, H);
  ctx.fill();
  return c;
}

function makeGlowTexture(inner = 'rgba(255,220,160,1)', mid = 'rgba(255,140,50,0.5)') {
  const S = 128;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, mid);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return c;
}

// Soft radial gradient band used for the glowing boundary ring.
function makeRingGlowTexture() {
  const W = 8, H = 64;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.35)');
  g.addColorStop(0.5, 'rgba(255,255,255,1)');
  g.addColorStop(0.58, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  return c;
}

// ===================================================================== //
function buildTemple(scene, renderer) {
  // --- renderer setup
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const root = new THREE.Group();
  root.name = 'arena';
  scene.add(root);

  // --- key light direction (also positions the sun glow in the sky)
  const sunDir = new THREE.Vector3(-0.62, 0.5, 0.6).normalize();
  const sunU = Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5;

  // --- background & fog
  scene.background = makeSkyTexture(sunU);
  scene.backgroundIntensity = 1.0;
  scene.fog = new THREE.Fog(0x4a3450, 20, 75);

  // --- lights
  const hemi = new THREE.HemisphereLight(0x9a8cc8, 0x3a2620, 1.5);
  root.add(hemi);

  const key = new THREE.DirectionalLight(0xffc89a, 2.6);
  key.position.copy(sunDir).multiplyScalar(16);
  key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  // ±9.5 so the [-8,8] x/z square is covered regardless of light azimuth
  sc.left = -9.5; sc.right = 9.5; sc.top = 9.5; sc.bottom = -9.5;
  sc.near = 2; sc.far = 34;
  sc.updateProjectionMatrix();
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 3;
  root.add(key);
  root.add(key.target);

  // cool rim/fill from the opposite side (no shadows)
  const rim = new THREE.DirectionalLight(0x7f8cff, 0.6);
  rim.position.set(6, 5, -8);
  root.add(rim);

  // --- stage floor
  const floorCanvases = makeFloorTextures();
  const floorMap = canvasTexture(floorCanvases.map, { aniso: maxAniso });
  const floorBump = canvasTexture(floorCanvases.bump, { srgb: false, aniso: maxAniso });
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorMap,
    bumpMap: floorBump,
    bumpScale: 1.2,
    roughness: 0.82,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(STAGE_RADIUS, 96), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'stageFloor';
  root.add(floor);

  // glowing boundary ring (core line + soft halo)
  const ringGlowTex = canvasTexture(makeRingGlowTexture(), { srgb: false, aniso: 1 });
  const ringCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffc070, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const ringCore = new THREE.Mesh(new THREE.RingGeometry(RING_RADIUS - 0.035, RING_RADIUS + 0.035, 160, 1), ringCoreMat);
  ringCore.rotation.x = -Math.PI / 2;
  ringCore.position.y = 0.012;
  root.add(ringCore);

  // halo: ring geometry whose UV.v runs inner->outer, sampling the band texture
  const haloGeo = new THREE.RingGeometry(RING_RADIUS - 0.35, RING_RADIUS + 0.35, 160, 1);
  {
    const pos = haloGeo.attributes.position;
    const uv = haloGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const rr = Math.hypot(pos.getX(i), pos.getY(i));
      uv.setXY(i, 0.5, (rr - (RING_RADIUS - 0.35)) / 0.7);
    }
  }
  const ringHaloMat = new THREE.MeshBasicMaterial({
    color: 0xff9a3c, map: ringGlowTex, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const ringHalo = new THREE.Mesh(haloGeo, ringHaloMat);
  ringHalo.rotation.x = -Math.PI / 2;
  ringHalo.position.y = 0.01;
  root.add(ringHalo);

  // emblem glow pulse (additive disc over the centre)
  const glowTexWarm = canvasTexture(makeGlowTexture(), { aniso: 1 });
  const emblemGlowMat = new THREE.MeshBasicMaterial({
    map: glowTexWarm, color: 0xffa050, transparent: true, opacity: 0.18,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const emblemGlow = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), emblemGlowMat);
  emblemGlow.rotation.x = -Math.PI / 2;
  emblemGlow.position.y = 0.008;
  root.add(emblemGlow);

  // --- plinth & steps
  const sideTex = canvasTexture(makeBrickTexture(512, 64, 2, 6, 5), { repeat: [14, 1], aniso: maxAniso });
  const stoneMat = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.9, color: 0xd8ccc4 });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(STAGE_RADIUS, STAGE_RADIUS + 0.05, 0.45, 96, 1, true), stoneMat);
  plinth.position.y = -0.225;
  plinth.receiveShadow = true;
  root.add(plinth);

  const lipMat = new THREE.MeshStandardMaterial({ color: 0x8c7a62, roughness: 0.6, metalness: 0.3 });
  const lip = new THREE.Mesh(new THREE.TorusGeometry(STAGE_RADIUS, 0.06, 6, 96), lipMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.0;
  root.add(lip);

  const stepTopTex = canvasTexture(makeBrickTexture(256, 256, 4, 4, 8, [64, 56, 54]), { repeat: [10, 10], aniso: maxAniso });
  const stepTopMat = new THREE.MeshStandardMaterial({ map: stepTopTex, roughness: 0.92 });
  const stepTop = new THREE.Mesh(new THREE.RingGeometry(STAGE_RADIUS, STAGE_RADIUS + 0.8, 96, 1), stepTopMat);
  stepTop.rotation.x = -Math.PI / 2;
  stepTop.position.y = -0.45;
  root.add(stepTop);
  const stepSide = new THREE.Mesh(new THREE.CylinderGeometry(STAGE_RADIUS + 0.8, STAGE_RADIUS + 0.85, 0.45, 96, 1, true), stoneMat);
  stepSide.position.y = -0.675;
  root.add(stepSide);

  // --- courtyard ground
  const groundTex = canvasTexture(makeGroundTexture(), { repeat: [40, 40], aniso: maxAniso });
  const groundMat = new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 48), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = GROUND_Y;
  root.add(ground);

  // --- low perimeter wall (instanced) with four openings on the diagonals
  const wallTex = canvasTexture(makeBrickTexture(256, 128, 3, 3, 11, [78, 68, 66]), { aniso: maxAniso });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 });
  const WALL_R = 14.5;
  const segCount = 44;
  const segLen = (Math.PI * 2 * WALL_R) / segCount;
  const wallGeo = new THREE.BoxGeometry(segLen * 0.98, 1.1, 0.6);
  const wallIdx = [];
  for (let i = 0; i < segCount; i++) {
    const a = (i / segCount) * Math.PI * 2;
    // leave gaps facing the braziers (diagonals)
    const d = Math.abs(((a - Math.PI / 4) % (Math.PI / 2) + Math.PI / 2) % (Math.PI / 2));
    if (d < 0.07 || d > Math.PI / 2 - 0.07) continue;
    wallIdx.push(a);
  }
  const wall = new THREE.InstancedMesh(wallGeo, wallMat, wallIdx.length);
  const capGeo = new THREE.BoxGeometry(segLen * 1.0, 0.12, 0.8);
  const capMat = new THREE.MeshStandardMaterial({ color: 0x6e625c, roughness: 0.85 });
  const wallCap = new THREE.InstancedMesh(capGeo, capMat, wallIdx.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const one = new THREE.Vector3(1, 1, 1);
  wallIdx.forEach((a, i) => {
    q.setFromAxisAngle(up, -a + Math.PI / 2);
    m.compose(new THREE.Vector3(Math.cos(a) * WALL_R, GROUND_Y + 0.55, Math.sin(a) * WALL_R), q, one);
    wall.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(Math.cos(a) * WALL_R, GROUND_Y + 1.16, Math.sin(a) * WALL_R), q, one);
    wallCap.setMatrixAt(i, m);
  });
  root.add(wall, wallCap);

  // --- gate pillars: four gates (pairs of pillars + lintel) at cardinal directions
  const PILLAR_R = 11.2;
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x7a2a22, roughness: 0.7 }); // lacquered red
  const pillarStoneMat = new THREE.MeshStandardMaterial({ color: 0x5c524d, roughness: 0.9 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x2a1c18, roughness: 0.75 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xb48a46, roughness: 0.4, metalness: 0.7 });

  const shaftGeo = new THREE.CylinderGeometry(0.28, 0.32, 5.2, 12);
  const baseGeo = new THREE.BoxGeometry(0.95, 0.5, 0.95);
  const lintelGeo = new THREE.BoxGeometry(6.4, 0.42, 0.5);
  const lintel2Geo = new THREE.BoxGeometry(5.2, 0.26, 0.36);
  const roofGeo = new THREE.BoxGeometry(7.2, 0.18, 1.3);
  const bandGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.12, 12);

  const gateAngles = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  const pillarSpots = [];
  const gateGroups = [];
  for (const ga of gateAngles) {
    const g = new THREE.Group();
    g.position.set(Math.cos(ga) * PILLAR_R, GROUND_Y, Math.sin(ga) * PILLAR_R);
    g.rotation.y = -ga + Math.PI / 2; // local x is tangent
    for (const s of [-1, 1]) {
      const x = s * 2.4;
      const base = new THREE.Mesh(baseGeo, pillarStoneMat);
      base.position.set(x, 0.25, 0);
      const shaft = new THREE.Mesh(shaftGeo, pillarMat);
      shaft.position.set(x, 0.5 + 2.6, 0);
      const band1 = new THREE.Mesh(bandGeo, goldMat);
      band1.position.set(x, 0.75, 0);
      const band2 = new THREE.Mesh(bandGeo, goldMat);
      band2.position.set(x, 5.2, 0);
      g.add(base, shaft, band1, band2);
      pillarSpots.push(g);
    }
    const l1 = new THREE.Mesh(lintel2Geo, pillarMat);
    l1.position.y = 4.6;
    const l2 = new THREE.Mesh(lintelGeo, darkWoodMat);
    l2.position.y = 5.85;
    const roof = new THREE.Mesh(roofGeo, darkWoodMat);
    roof.position.y = 6.15;
    // upturned roof ends
    for (const s of [-1, 1]) {
      const tip = new THREE.Mesh(roofGeo, darkWoodMat);
      tip.scale.set(0.16, 1, 1);
      tip.position.set(s * 3.75, 6.3, 0);
      tip.rotation.z = s * 0.45;
      g.add(tip);
    }
    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.1), goldMat);
    plaque.position.set(0, 5.22, 0.2);
    g.add(l1, l2, roof, plaque);
    root.add(g);
    gateGroups.push(g);
  }

  // banners hanging inside each gate, facing the stage
  const bannerTex = canvasTexture(makeBannerTexture(), { aniso: maxAniso });
  const bannerMat = new THREE.MeshStandardMaterial({
    map: bannerTex, side: THREE.DoubleSide, roughness: 0.85, alphaTest: 0.5,
  });
  const bannerGeo = new THREE.PlaneGeometry(1.0, 2.5, 1, 6);
  bannerGeo.translate(0, -1.25, 0); // pivot at top edge
  const banners = [];
  for (const g of gateGroups) {
    const pivot = new THREE.Group();
    pivot.position.set(0, 4.45, 0);
    const bm = new THREE.Mesh(bannerGeo, bannerMat);
    pivot.add(bm);
    g.add(pivot);
    banners.push(pivot);
  }

  // --- braziers on the diagonals, with flickering flames
  const BRAZIER_R = 10.4;
  const bowlGeo = new THREE.CylinderGeometry(0.55, 0.3, 0.45, 10, 1, true);
  const bowlInnerGeo = new THREE.CircleGeometry(0.5, 10);
  const standGeo = new THREE.CylinderGeometry(0.1, 0.22, 1.3, 8);
  const footGeo = new THREE.CylinderGeometry(0.45, 0.55, 0.2, 10);
  const bronzeMat = new THREE.MeshStandardMaterial({ color: 0x5a3e24, roughness: 0.45, metalness: 0.75, side: THREE.DoubleSide });
  const coalMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a });
  const flameGeo = new THREE.ConeGeometry(0.32, 1.0, 8, 1, true);
  flameGeo.translate(0, 0.5, 0);
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xff6a1a, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const flameInnerMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const flameGlowMat = new THREE.SpriteMaterial({
    map: glowTexWarm, color: 0xff9040, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });

  const braziers = [];
  const brazierAngles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  brazierAngles.forEach((a, i) => {
    const g = new THREE.Group();
    g.position.set(Math.cos(a) * BRAZIER_R, GROUND_Y, Math.sin(a) * BRAZIER_R);
    const foot = new THREE.Mesh(footGeo, bronzeMat); foot.position.y = 0.1;
    const stand = new THREE.Mesh(standGeo, bronzeMat); stand.position.y = 0.85;
    const bowl = new THREE.Mesh(bowlGeo, bronzeMat); bowl.position.y = 1.65;
    const coal = new THREE.Mesh(bowlInnerGeo, coalMat);
    coal.rotation.x = -Math.PI / 2; coal.position.y = 1.78;
    const flames = new THREE.Group();
    flames.position.y = 1.75;
    const outer = new THREE.Mesh(flameGeo, flameOuterMat);
    const inner = new THREE.Mesh(flameGeo, flameInnerMat);
    inner.scale.set(0.55, 0.65, 0.55);
    const outer2 = new THREE.Mesh(flameGeo, flameOuterMat);
    outer2.scale.set(0.6, 0.8, 0.6);
    outer2.position.set(0.15, 0, 0.05);
    flames.add(outer, outer2, inner);
    const glow = new THREE.Sprite(flameGlowMat);
    glow.scale.set(2.6, 2.6, 1);
    glow.position.y = 2.2;
    g.add(foot, stand, bowl, coal, flames, glow);
    root.add(g);
    braziers.push({ group: g, flames, outer, outer2, inner, glow, phase: i * 1.7 + 0.3 });
  });

  // two cheap point lights on opposite braziers
  const fireLights = [];
  for (const idx of [0, 2]) {
    const pl = new THREE.PointLight(0xff7a2a, 30, 22, 1.6);
    pl.position.copy(braziers[idx].group.position).add(new THREE.Vector3(0, 2.3, 0));
    root.add(pl);
    fireLights.push({ light: pl, base: 30, phase: braziers[idx].phase });
  }

  // --- trees beyond the wall (instanced dark cones), silhouette against the sky
  const treeGeo = new THREE.ConeGeometry(1.4, 5.5, 7);
  treeGeo.translate(0, 2.75, 0);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.2, 1.2, 5);
  trunkGeo.translate(0, 0.6, 0);
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x1c2a24, roughness: 1, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x2a1d18, roughness: 1 });
  const TREE_N = 46;
  const trees = new THREE.InstancedMesh(treeGeo, treeMat, TREE_N);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, TREE_N);
  const trand = mulberry32(1234);
  for (let i = 0; i < TREE_N; i++) {
    const a = (i / TREE_N) * Math.PI * 2 + trand() * 0.12;
    const rr = 17 + trand() * 10;
    const s = 0.7 + trand() * 0.9;
    const p = new THREE.Vector3(Math.cos(a) * rr, GROUND_Y, Math.sin(a) * rr);
    q.setFromAxisAngle(up, trand() * Math.PI);
    m.compose(new THREE.Vector3(p.x, p.y + 1.0 * s, p.z), q, new THREE.Vector3(s, s, s));
    trees.setMatrixAt(i, m);
    m.compose(p, q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m);
  }
  root.add(trees, trunks);

  // --- rising embers (one Points draw call)
  const EMBER_N = 140;
  const emberPos = new Float32Array(EMBER_N * 3);
  const emberVel = new Float32Array(EMBER_N * 3);
  const emberLife = new Float32Array(EMBER_N);
  const erand = mulberry32(77);
  const respawnEmber = (i, initial) => {
    const b = braziers[(erand() * braziers.length) | 0].group.position;
    emberPos[i * 3] = b.x + (erand() - 0.5) * 0.5;
    emberPos[i * 3 + 1] = b.y + 2.0 + (initial ? erand() * 5 : 0);
    emberPos[i * 3 + 2] = b.z + (erand() - 0.5) * 0.5;
    emberVel[i * 3] = (erand() - 0.5) * 0.3;
    emberVel[i * 3 + 1] = 0.5 + erand() * 0.8;
    emberVel[i * 3 + 2] = (erand() - 0.5) * 0.3;
    emberLife[i] = 3 + erand() * 4;
  };
  for (let i = 0; i < EMBER_N; i++) respawnEmber(i, true);
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3).setUsage(THREE.DynamicDrawUsage));
  const emberMat = new THREE.PointsMaterial({
    map: glowTexWarm, color: 0xffa050, size: 0.12, sizeAttenuation: true,
    transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.frustumCulled = false;
  root.add(embers);

  // --- per-frame animation
  let lastT = null;
  function update(t) {
    const dt = lastT === null ? 0 : Math.min(0.1, Math.max(0, t - lastT));
    lastT = t;

    for (const b of braziers) {
      const p = t * 1.0 + b.phase;
      const f = 0.85 + 0.12 * Math.sin(p * 11.3) + 0.08 * Math.sin(p * 17.9 + 1.3) + 0.05 * Math.sin(p * 31.7);
      b.outer.scale.set(1 + 0.08 * Math.sin(p * 9.1), f * 1.1, 1 + 0.08 * Math.cos(p * 8.3));
      b.outer.rotation.y = p * 2.1;
      b.outer2.scale.set(0.6, 0.75 * (1.7 - f), 0.6);
      b.outer2.rotation.y = -p * 2.7;
      b.inner.scale.y = 0.6 * f;
      b.flames.rotation.z = 0.06 * Math.sin(p * 5.3);
      const gs = 2.4 + 0.35 * f;
      b.glow.scale.set(gs, gs, 1);
    }
    for (const fl of fireLights) {
      const p = t + fl.phase;
      fl.light.intensity = fl.base * (0.82 + 0.12 * Math.sin(p * 13.1) + 0.06 * Math.sin(p * 23.7));
    }

    const pulse = 0.5 + 0.5 * Math.sin(t * 2.0);
    ringCoreMat.opacity = 0.75 + 0.25 * pulse;
    ringHaloMat.opacity = 0.35 + 0.3 * pulse;
    emblemGlowMat.opacity = 0.12 + 0.08 * Math.sin(t * 1.3);

    for (let i = 0; i < banners.length; i++) {
      banners[i].rotation.x = 0.05 * Math.sin(t * 1.1 + i * 1.9) + 0.03 * Math.sin(t * 2.3 + i);
    }

    if (dt > 0) {
      for (let i = 0; i < EMBER_N; i++) {
        emberLife[i] -= dt;
        if (emberLife[i] <= 0) { respawnEmber(i, false); continue; }
        const j = i * 3;
        emberVel[j] += Math.sin(t * 0.7 + i) * 0.15 * dt;
        emberVel[j + 2] += Math.cos(t * 0.6 + i * 1.3) * 0.15 * dt;
        emberPos[j] += emberVel[j] * dt;
        emberPos[j + 1] += emberVel[j + 1] * dt;
        emberPos[j + 2] += emberVel[j + 2] * dt;
      }
      emberGeo.attributes.position.needsUpdate = true;
    }
  }

  return { ringRadius: RING_RADIUS, update, lightningFlash: 0 };
}

// ======================================================================
// STORM THEME — volcanic wasteland under a thunderstorm.
// ======================================================================

// Tileable value noise (lattice wraps at px/py so textures/panoramas tile).
function makeNoise(seed) {
  const P = 256;
  const rand = mulberry32(seed);
  const vals = new Float32Array(P * P);
  for (let i = 0; i < vals.length; i++) vals[i] = rand();
  const noise = (x, y, px = P, py = P) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px;
    const y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
    const a = vals[y0 * P + x0], b = vals[y0 * P + x1];
    const c = vals[y1 * P + x0], d = vals[y1 * P + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (x, y, oct = 5, px = P, py = P) => {
    let s = 0, amp = 0.5, f = 1, norm = 0;
    for (let i = 0; i < oct; i++) {
      s += amp * noise(x * f, y * f, Math.min(P, px * f), Math.min(P, py * f));
      norm += amp;
      amp *= 0.5;
      f *= 2;
    }
    return s / norm;
  };
  return { noise, fbm };
}

function rasterize(w, h, fn) {
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const out = [0, 0, 0, 255];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      fn(x, y, out);
      const i = (y * w + x) * 4;
      d[i] = out[0]; d[i + 1] = out[1]; d[i + 2] = out[2]; d[i + 3] = out[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// equirect u for a world direction (matches three's equirect sampling)
const dirToU = (x, z) => Math.atan2(z, x) / (Math.PI * 2) + 0.5;

// Random-walk crack polyline with optional branches; returns array of paths.
function crackPaths(rand, x0, y0, angle, steps, stepLen, wander, branchChance, depth = 0) {
  const paths = [];
  const pts = [[x0, y0]];
  let x = x0, y = y0, a = angle;
  for (let i = 0; i < steps; i++) {
    a += (rand() - 0.5) * wander;
    const l = stepLen * (0.6 + rand() * 0.8);
    x += Math.cos(a) * l;
    y += Math.sin(a) * l;
    pts.push([x, y]);
    if (depth < 2 && rand() < branchChance) {
      const sub = crackPaths(rand, x, y, a + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.7),
        Math.max(2, (steps - i) * 0.5 | 0), stepLen * 0.8, wander, branchChance * 0.6, depth + 1);
      for (const s of sub) { s.depth = depth + 1; paths.push(s); }
    }
  }
  pts.depth = depth;
  paths.unshift(pts);
  return paths;
}

function strokePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

// Draw glowing lava cracks into emissive ctx, charred edges into albedo, rough into rough.
function drawLava(paths, em, alb, rough, scale) {
  for (const ctx of [em, alb, rough]) { ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
  for (const p of paths) {
    const w = (p.depth === 0 ? 1 : p.depth === 1 ? 0.6 : 0.4) * scale;
    // charred rim in albedo
    alb.strokeStyle = 'rgba(8,6,6,0.85)';
    alb.lineWidth = w * 4;
    strokePath(alb, p);
    alb.strokeStyle = 'rgba(60,18,6,1)';
    alb.lineWidth = w * 1.4;
    strokePath(alb, p);
    rough.strokeStyle = '#e6e6e6';
    rough.lineWidth = w * 2.2;
    strokePath(rough, p);
    // emissive: soft halo + hot core
    em.strokeStyle = 'rgba(150,25,4,0.35)';
    em.lineWidth = w * 7;
    strokePath(em, p);
    em.strokeStyle = 'rgba(230,70,12,0.9)';
    em.lineWidth = w * 2.4;
    strokePath(em, p);
    em.strokeStyle = 'rgba(255,165,60,1)';
    em.lineWidth = w * 0.9;
    strokePath(em, p);
  }
}

// --------------------------------------------------------- storm sky ----
const VOLC_H = 0.55; // volcano cone height factor (crater ≈ 10° above the horizon)
function makeStormSky(volcanoU, moonU) {
  const W = 2048, H = 1024;
  const LW = 512, LH = 256;
  const { fbm } = makeNoise(31);
  const horizonL = LH / 2;
  // low-res cloud field, upscaled smoothly
  const clouds = rasterize(LW, LH, (x, y, o) => {
    const u = x / LW;
    const v = y / LH; // 0 top .. 1 bottom
    if (y > horizonL + 4) { o[0] = 22; o[1] = 26; o[2] = 36; return; }
    // stretch clouds toward the horizon for perspective
    const elev = 1 - v * 2; // 1 zenith .. 0 horizon
    const sy = (1 - elev) * 6 + elev * 1.5;
    const n = fbm(u * 8, v * 8 * sy * 0.5 + 3, 6, 8, 256);
    const n2 = fbm(u * 16 + 5, v * 20, 4, 16, 256);
    let c = smooth(0.35, 0.75, n * 0.8 + n2 * 0.3);
    // base storm colour: near-black blue, lit cloud billows blue-grey
    let r = lerp(9, 58, c), g = lerp(12, 66, c), b = lerp(20, 86, c);
    // darker zenith
    const z = smooth(0.0, 0.5, v);
    r *= 0.55 + 0.45 * z; g *= 0.55 + 0.45 * z; b *= 0.6 + 0.4 * z;
    // volcano glow lighting the cloud undersides
    let du = Math.abs(u - volcanoU); du = Math.min(du, 1 - du);
    const vg = Math.exp(-du * du * 220) * smooth(0.25, 0.5, v);
    r += vg * (95 * (0.3 + c)); g += vg * (26 * (0.3 + c)); b += vg * 6;
    // general warm horizon haze
    const hz = smooth(0.38, 0.5, v);
    r = lerp(r, 34 + vg * 90, hz * 0.6); g = lerp(g, 34 + vg * 22, hz * 0.6); b = lerp(b, 44, hz * 0.6);
    // moon glow behind the clouds
    let mu = Math.abs(u - moonU); mu = Math.min(mu, 1 - mu);
    const mv = v - 0.2;
    const md = Math.sqrt(mu * mu * 4 + mv * mv);
    const mg = Math.exp(-md * md * 260) * (0.35 + 0.65 * (1 - c));
    r += mg * 120; g += mg * 135; b += mg * 160;
    o[0] = Math.min(255, r); o[1] = Math.min(255, g); o[2] = Math.min(255, b);
  });

  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(clouds, 0, 0, W, H);
  const horizon = H / 2;
  const rand = mulberry32(17);

  // moon disc (partly veiled)
  const mx = moonU * W, my = H * 0.2;
  ctx.fillStyle = 'rgba(220,230,255,0.55)';
  ctx.beginPath(); ctx.arc(mx, my, 13, 0, Math.PI * 2); ctx.fill();

  // distant ridge silhouettes (periodic)
  const ridge = (amp, base, col, seed, ks) => {
    const r = mulberry32(seed);
    const ph = ks.map(() => r() * Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 3) {
      const u = x / W;
      let h = 0;
      ks.forEach((k, i) => { h += Math.abs(Math.sin(u * Math.PI * k + ph[i])) / (i + 1); });
      h /= 1.8;
      // volcano cone
      let du = Math.abs(u - volcanoU); du = Math.min(du, 1 - du);
      const cone = Math.max(0, 1 - du * 16) * 1.7;
      const crater = Math.max(0, 1 - du * 120) * 0.25;
      ctx.lineTo(x, horizon - base - (Math.max(h * amp * (1 + (r() - 0.5) * 0.08), (cone - crater) * amp * VOLC_H)));
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  };
  ridge(70, 6, '#141820', 3, [4, 7, 13, 23]);
  // lava streams on the volcano flank + crater glow
  const vx = volcanoU * W;
  const vtop = horizon - 6 - 1.45 * 70 * VOLC_H + 4;
  const cg = ctx.createRadialGradient(vx, vtop, 0, vx, vtop, 70);
  cg.addColorStop(0, 'rgba(255,190,100,0.95)');
  cg.addColorStop(0.08, 'rgba(255,110,30,0.6)');
  cg.addColorStop(0.4, 'rgba(200,50,10,0.18)');
  cg.addColorStop(1, 'rgba(255,60,10,0)');
  ctx.fillStyle = cg;
  ctx.fillRect(vx - 70, vtop - 70, 140, 140);
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const pts = [[vx + (rand() - 0.5) * 14, vtop + 4]];
    let x = pts[0][0], y = pts[0][1];
    const dir = (rand() - 0.5) * 1.4;
    while (y < horizon - 4) {
      y += 8; x += dir * 6 + (rand() - 0.5) * 2;
      pts.push([x, y]);
    }
    ctx.strokeStyle = 'rgba(220,60,12,0.22)'; ctx.lineWidth = 5; strokePath(ctx, pts);
    ctx.strokeStyle = 'rgba(255,120,40,0.3)'; ctx.lineWidth = 2; strokePath(ctx, pts);
  }
  ridge(36, -2, '#0b0d12', 9, [6, 11, 19, 31]);

  // below-horizon band = fog colour
  const g = ctx.createLinearGradient(0, horizon - 10, 0, horizon + 30);
  g.addColorStop(0, 'rgba(22,27,38,0)');
  g.addColorStop(1, 'rgba(22,27,38,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, horizon - 10, W, 40);
  ctx.fillStyle = '#161b26';
  ctx.fillRect(0, horizon + 30, W, H);

  const tex = canvasTexture(c, { aniso: 1 });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

// Small bright equirect used only to build the PMREM environment (wet reflections).
function makeStormEnv(volcanoU, moonU) {
  const W = 256, H = 128;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#2a3346');
  g.addColorStop(0.45, '#4a5368');
  g.addColorStop(0.5, '#5a4a48');
  g.addColorStop(0.55, '#2a1a14');
  g.addColorStop(1, '#140c08');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  for (const off of [-W, 0, W]) {
    const vx = volcanoU * W + off;
    const vg = ctx.createRadialGradient(vx, H / 2, 0, vx, H / 2, 60);
    vg.addColorStop(0, 'rgba(255,120,40,0.9)');
    vg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = vg;
    ctx.fillRect(vx - 60, 0, 120, H);
    const mx = moonU * W + off;
    const mg = ctx.createRadialGradient(mx, H * 0.2, 0, mx, H * 0.2, 22);
    mg.addColorStop(0, 'rgba(230,240,255,1)');
    mg.addColorStop(1, 'rgba(180,200,255,0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 22, 0, 44, H * 0.5);
  }
  // lava glow from below
  ctx.fillStyle = 'rgba(255,80,20,0.25)';
  ctx.fillRect(0, H * 0.55, W, H * 0.45);
  const tex = canvasTexture(c, { aniso: 1 });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

// emissive crack map for the surrounding ground, planar over [-R, R]
function makeGroundLava(R) {
  const S = 2048;
  const k = S / (2 * R);
  const cx = S / 2;
  const em = makeCanvas(S, S);
  const dummy = makeCanvas(4, 4).getContext('2d');
  const e = em.getContext('2d');
  e.fillStyle = '#000';
  e.fillRect(0, 0, S, S);
  const rand = mulberry32(5150);
  const paths = [];
  for (let i = 0; i < 26; i++) {
    const ang = rand() * Math.PI * 2;
    const r0 = 9 + rand() * 3;
    paths.push(...crackPaths(rand, cx + Math.cos(ang) * r0 * k, cx + Math.sin(ang) * r0 * k,
      ang + (rand() - 0.5) * 0.6, 14 + (rand() * 20 | 0), 1.2 * k, 0.8, 0.22));
  }
  drawLava(paths, e, dummy, dummy, 0.22 * k);
  // a few lava pools
  for (let i = 0; i < 7; i++) {
    const ang = rand() * Math.PI * 2;
    const rr = 13 + rand() * 18;
    const x = cx + Math.cos(ang) * rr * k, y = cx + Math.sin(ang) * rr * k;
    const s = (1.2 + rand() * 2.2) * k;
    const g = e.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(255,210,110,1)');
    g.addColorStop(0.45, 'rgba(255,100,20,0.95)');
    g.addColorStop(0.8, 'rgba(160,30,5,0.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    e.fillStyle = g;
    e.beginPath();
    e.ellipse(x, y, s, s * (0.5 + rand() * 0.5), rand() * Math.PI, 0, Math.PI * 2);
    e.fill();
  }
  return em;
}

function makeBoltTexture(seed) {
  const W = 256, H = 768;
  const c = makeCanvas(W, H);
  const ctx = c.getContext('2d');
  const rand = mulberry32(seed);
  const branches = [];
  const walk = (x, y, ang, len, width, depth) => {
    const pts = [[x, y]];
    let a = ang;
    let travelled = 0;
    while (travelled < len && y < H - 4 && x > 4 && x < W - 4) {
      a = ang + (rand() - 0.5) * 1.3;
      const s = 10 + rand() * 26;
      x += Math.sin(a) * s;
      y += Math.cos(a) * s;
      travelled += s;
      pts.push([x, y]);
      if (depth < 2 && rand() < 0.16) {
        walk(x, y, ang + (rand() < 0.5 ? -1 : 1) * (0.5 + rand() * 0.6), len * (0.2 + rand() * 0.25), width * 0.5, depth + 1);
      }
    }
    branches.push({ pts, width });
  };
  walk(W / 2 + (rand() - 0.5) * 40, 0, (rand() - 0.5) * 0.3, H * 1.2, 4.5, 0);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const br of branches) {
    ctx.strokeStyle = 'rgba(120,150,255,0.18)'; ctx.lineWidth = br.width * 7; strokePath(ctx, br.pts);
    ctx.strokeStyle = 'rgba(170,195,255,0.5)'; ctx.lineWidth = br.width * 2.6; strokePath(ctx, br.pts);
    ctx.strokeStyle = 'rgba(255,255,255,1)'; ctx.lineWidth = br.width; strokePath(ctx, br.pts);
  }
  const t = canvasTexture(c, { aniso: 1 });
  return t;
}

const RAIN_VERT = /* glsl */`
  attribute vec4 aOff;
  uniform float uTime;
  varying float vA;
  varying vec2 vUv;
  const vec3 DIR = vec3(0.16, -0.985, 0.07);
  void main() {
    float H = 16.0;
    float y = mod(aOff.y - uTime * aOff.w, H) - 0.4;
    vec3 base = vec3(aOff.x - DIR.x * y * 0.0, y, aOff.z);
    vec3 toCam = normalize(cameraPosition - base);
    vec3 right = normalize(cross(DIR, toCam));
    vec3 p = base + right * position.x * 0.02 + DIR * (position.y * 0.7);
    vUv = uv;
    float d = distance(cameraPosition, base);
    vA = smoothstep(0.7, 2.2, d) * (1.0 - smoothstep(16.0, 26.0, d)) * smoothstep(-0.4, 0.2, y);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const RAIN_FRAG = /* glsl */`
  uniform float uFlash;
  varying float vA;
  varying vec2 vUv;
  void main() {
    float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
    float a = vA * vUv.y * across * (0.28 + 0.5 * uFlash);
    gl_FragColor = vec4(vec3(0.62, 0.7, 0.85) * (1.0 + 2.5 * uFlash), a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const PT_VERT = /* glsl */`
  attribute vec4 aData;   // x, z, phase, speed
  uniform float uTime;
  uniform float uViewH;
  uniform float uMode;    // 0 = embers, 1 = splashes
  varying float vA;
  varying float vMode;
  void main() {
    vec3 p;
    float size;
    float t = fract(uTime * aData.w + aData.z);
    if (uMode < 0.5) {
      float hmax = aData.w > 0.3 ? 1.6 : 7.0;
      p = vec3(aData.x + sin(uTime * 1.3 + aData.z * 40.0) * 0.5 * t, t * hmax, aData.y + cos(uTime * 1.1 + aData.z * 30.0) * 0.5 * t);
      vA = sin(3.14159 * t) * (0.6 + 0.4 * sin(uTime * 9.0 + aData.z * 70.0));
      size = 0.05;
      vA *= smoothstep(1.2, 3.5, distance(cameraPosition, p));
    } else {
      p = vec3(aData.x, 0.04, aData.y);
      float f = t / 0.18;
      vA = f < 1.0 ? (1.0 - f) : 0.0;
      size = 0.03 + 0.05 * min(f, 1.0);
    }
    vMode = uMode;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = vA <= 0.0 ? 0.0 : size * projectionMatrix[1][1] * 0.5 * uViewH / max(0.1, -mv.z);
  }
`;
const PT_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uFlash;
  varying float vA;
  varying float vMode;
  void main() {
    float r = length(gl_PointCoord - 0.5) * 2.0;
    if (r > 1.0) discard;
    float a = vMode < 0.5 ? pow(1.0 - r, 1.5) : (1.0 - r) * 0.6;
    gl_FragColor = vec4(uColor * (1.0 + uFlash * 2.0), a * vA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ------------------------------------------------ GPU texture baking ----
// Procedural maps are rendered once at startup into render targets (fast on
// any GPU, far higher quality than per-pixel JS canvas loops).
const NOISE_GLSL = /* glsl */`
  float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  vec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  float vnoise(vec2 p, vec2 per) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(mod(i, per)), b = hash12(mod(i + vec2(1.0, 0.0), per));
    float c = hash12(mod(i + vec2(0.0, 1.0), per)), d = hash12(mod(i + vec2(1.0, 1.0), per));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }
  float fbm(vec2 p, vec2 per, int oct) {
    float s = 0.0, a = 0.5, n = 0.0;
    for (int i = 0; i < 8; i++) {
      if (i >= oct) break;
      s += a * vnoise(p, per); n += a;
      p = p * 2.0 + vec2(1.7, 9.2); per *= 2.0; a *= 0.5;
    }
    return s / n;
  }
  // Worley/Voronoi: F1 distance, distance to the cell border, offset to the seed, cell id
  void voronoi(vec2 p, vec2 per, float jit, out float f1, out float edge, out vec2 toSeed, out vec2 id) {
    vec2 n = floor(p), f = fract(p), mg = vec2(0.0), mr = vec2(0.0);
    float md = 8.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = 0.5 + jit * (hash22(mod(n + g, per)) - 0.5);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) { md = d; mr = r; mg = g; }
    }
    f1 = sqrt(md);
    md = 8.0;
    for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
      vec2 g = mg + vec2(float(i), float(j));
      vec2 o = 0.5 + jit * (hash22(mod(n + g, per)) - 0.5);
      vec2 r = g + o - f;
      if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
    }
    edge = md; toSeed = mr; id = mod(n + mg, per);
  }
`;

const BAKE_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

function gpuBake(renderer, size, frag, uniforms, { half = false, mips = true, repeat = false, aniso = 1 } = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
    depthBuffer: false,
    generateMipmaps: mips,
    minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
    wrapT: repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping,
  });
  rt.texture.anisotropy = aniso;
  const mat = new THREE.ShaderMaterial({
    vertexShader: BAKE_VERT, fragmentShader: NOISE_GLSL + frag, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const geo = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(geo, mat);
  quad.frustumCulled = false;
  const sc = new THREE.Scene();
  sc.add(quad);
  const prev = renderer.getRenderTarget();
  const prevXr = renderer.xr.enabled;
  renderer.xr.enabled = false;
  renderer.setRenderTarget(rt);
  renderer.render(sc, BAKE_CAM);
  renderer.setRenderTarget(prev);
  renderer.xr.enabled = prevXr;
  mat.dispose();
  geo.dispose();
  BAKED.push(rt);
  return rt;
}
const BAKE_CAM = new THREE.Camera();
const BAKED = [];   // every render target baked by the arena being built (freed by disposeArena)

// Height pass -> derived map passes. heightFrag writes vec4 into gl_FragColor;
// mapFrag gets sampler tH + uTexel + uMode (0..n-1) and writes the selected map.
function bakeMaps(renderer, size, heightFrag, mapFrag, modes, { repeat = false, aniso = 1, extra = {} } = {}) {
  const hRT = gpuBake(renderer, size, heightFrag, { ...extra }, { half: true, mips: false, repeat });
  const out = [];
  for (let m = 0; m < modes; m++) {
    const rt = gpuBake(renderer, size, mapFrag, {
      ...extra, tH: { value: hRT.texture }, uTexel: { value: 1 / size }, uMode: { value: m },
    }, { repeat, aniso });
    out.push(rt.texture);
  }
  hRT.dispose();
  return out;
}

// Stage floor: wet basalt slabs (irregular columns seen from above), chipped
// joints, hairline cracks, pores, standing water, lava seams / rivers and the
// segmented boundary seam. Plane coordinates in metres.
const FLOOR_COMMON = /* glsl */`
  uniform float uR, uRing;
  varying vec2 vUv;
  const vec2 BIG = vec2(4096.0);
  float waterLevel(vec2 p) {
    float pn = fbm(p * 0.26 + 20.0, BIG, 4);
    return -0.034 + smoothstep(0.44, 0.74, pn) * 0.05;
  }
`;
const FLOOR_HEIGHT = FLOOR_COMMON + /* glsl */`
  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uR;
    float r = length(p);
    // slabs (domain-warped voronoi so joints wander)
    const float CELL = 0.8;
    vec2 q = p / CELL + (vec2(fbm(p * 0.8, BIG, 3), fbm(p * 0.8 + 7.1, BIG, 3)) - 0.5) * 0.45;
    float f1, edge; vec2 toSeed, id;
    voronoi(q, BIG, 0.9, f1, edge, toSeed, id);
    edge *= CELL;
    float cr = hash12(id), cr2 = hash12(id + 17.3);
    float chip = fbm(p * 9.0, BIG, 3);
    float jw = 0.012 + chip * chip * 0.05;               // chipped joint width
    float bevel = sqrt(smoothstep(0.0, jw, edge));
    float ang = cr * 6.2831;
    float tilt = (0.006 + 0.02 * cr2);
    float h = (cr2 - 0.5) * 0.014 + dot(-toSeed * CELL, vec2(cos(ang), sin(ang))) * tilt;
    h += (fbm(p * 4.0 + cr * 9.0, BIG, 4) - 0.5) * 0.007;   // undulation
    h += (fbm(p * 22.0, BIG, 3) - 0.5) * 0.0022;            // grain
    // pores / vesicles
    float pf, pe; vec2 pt, pid;
    voronoi(p * 38.0, BIG, 1.0, pf, pe, pt, pid);
    h -= 0.0016 * (1.0 - smoothstep(0.05, 0.22, pf)) * step(0.55, hash12(pid));
    // hairline cracks inside some slabs
    float rc = 1.0 - abs(2.0 * fbm(p * 1.7 + 3.0, BIG, 5) - 1.0);
    h -= smoothstep(0.972, 0.995, rc) * 0.008 * step(0.45, cr2);
    // joint groove (bottom slightly rough)
    float jointH = -0.03 + (chip - 0.5) * 0.006;
    h = mix(jointH, h, bevel);

    // lava: seams in some regions + a few meandering rivers, calmer at the centre
    float region = smoothstep(0.6, 0.72, fbm(p * 0.15 + 4.0, BIG, 4));
    region *= mix(0.15, 1.0, smoothstep(2.0, 5.0, r));
    float seam = 1.0 - smoothstep(0.0, jw * 1.3 + 0.01, edge);
    float seamHeat = seam * seam * seam * region;
    vec2 w = p * 0.2 + (vec2(fbm(p * 0.45 + 2.0, BIG, 4), fbm(p * 0.45 + 8.0, BIG, 4)) - 0.5) * 0.9;
    float rv = 1.0 - abs(2.0 * fbm(w, BIG, 5) - 1.0);
    float riverMask = smoothstep(0.5, 0.62, fbm(p * 0.11 + 11.0, BIG, 3)) * mix(0.0, 1.0, smoothstep(2.0, 4.0, r));
    float riverHeat = smoothstep(0.93, 0.994, rv) * riverMask;
    float heat = max(seamHeat * 0.95, riverHeat);
    // segmented boundary seam
    float a01 = (atan(p.y, p.x) / 6.2831853 + 0.5) * 48.0;
    float segOn = smoothstep(0.45, 0.6, vnoise(vec2(a01, 0.5), vec2(48.0, 4096.0)));
    float dr = abs(r - uRing + (vnoise(vec2(a01 * 4.0, 3.0), vec2(192.0, 4096.0)) - 0.5) * 0.03);
    heat = max(heat, (1.0 - smoothstep(0.0, 0.055, dr)) * mix(0.25, 0.95, segOn));
    // crust halo (charred rock around the hot zones)
    float crust = max(max(seam * region, (1.0 - smoothstep(0.0, jw * 6.0 + 0.06, edge)) * region * 0.6),
      smoothstep(0.8, 0.98, rv) * riverMask);
    crust = max(crust, (1.0 - smoothstep(0.0, 0.16, dr)) * 0.8);
    h -= smoothstep(0.2, 0.8, heat) * 0.018;
    gl_FragColor = vec4(h, crust, cr, heat);
  }
`;
const FLOOR_MAPS = FLOOR_COMMON + /* glsl */`
  uniform sampler2D tH;
  uniform float uTexel;
  uniform int uMode;
  float hEff(vec2 uv, float wl) { vec4 s = texture2D(tH, uv); return max(s.r, wl * (1.0 - step(0.15, s.g))); }
  void main() {
    vec2 p = (vUv - 0.5) * 2.0 * uR;
    vec4 c = texture2D(tH, vUv);
    float h = c.r, crust = c.g, cr = c.b, heat = c.a;
    float wl = waterLevel(p);
    float puddle = smoothstep(0.0, 0.0025, wl - h) * (1.0 - smoothstep(0.05, 0.2, crust));
    if (uMode == 0) {
      // normal (tangent space: +x = +u, +y = +v)
      float tm = uTexel * 2.0 * uR;
      float hl = hEff(vUv - vec2(uTexel, 0.0), wl), hr = hEff(vUv + vec2(uTexel, 0.0), wl);
      float hd = hEff(vUv - vec2(0.0, uTexel), wl), hu = hEff(vUv + vec2(0.0, uTexel), wl);
      vec3 n = normalize(vec3(-(hr - hl) / (2.0 * tm), -(hu - hd) / (2.0 * tm), 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      return;
    }
    // cavity: compare with a ring of neighbours
    float avg = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      avg += texture2D(tH, vUv + vec2(cos(a), sin(a)) * uTexel * 5.0).r;
    }
    avg /= 8.0;
    float cav = clamp(1.0 - (avg - h) * 28.0, 0.25, 1.0);
    if (uMode == 1) {
      // albedo (stored sqrt-encoded)
      float v = fbm(p * 2.6, BIG, 4);
      vec3 col = vec3(0.05, 0.05, 0.056) * mix(0.62, 1.3, cr) * mix(0.75, 1.2, v);
      col = mix(col, col * vec3(1.08, 1.0, 0.92), smoothstep(0.6, 0.9, fbm(p * 0.9 + 3.0, BIG, 3)));
      col += vec3(0.03) * smoothstep(0.78, 0.9, fbm(p * 70.0, BIG, 2));          // mineral flecks
      col *= mix(0.3, 1.0, smoothstep(-0.03, -0.006, h)) * cav;                    // joints / cavities
      float outer = smoothstep(0.0, 0.4, crust) * (1.0 - smoothstep(0.55, 0.95, crust));
      col += vec3(0.05, 0.012, 0.003) * outer;                                     // oxidised rim
      col = mix(col, vec3(0.012, 0.009, 0.008), smoothstep(0.45, 0.95, crust));    // charred crust
      col *= mix(1.0, 0.42, puddle);
      col = mix(col, vec3(0.03, 0.012, 0.006), smoothstep(0.3, 0.8, heat));
      gl_FragColor = vec4(sqrt(col), 1.0);
      return;
    }
    // surface: r = puddle, g = roughness, b = cavity, a = heat
    float rough = mix(0.34, 0.68, smoothstep(0.3, 0.75, fbm(p * 1.2 + 5.0, BIG, 4)));
    rough = mix(rough, 0.82, smoothstep(0.86, 0.95, fbm(p * 6.0, BIG, 3)) * 0.5);
    rough = mix(0.22, rough, smoothstep(-0.026, -0.008, h));     // water in the joints
    rough = mix(rough, 0.88, smoothstep(0.3, 0.9, crust));        // dry hot crust
    rough = mix(rough, 0.06, puddle);
    rough = mix(rough, 0.55, smoothstep(0.4, 0.9, heat));
    gl_FragColor = vec4(puddle, rough, cav, heat);
  }
`;

// Tileable volcanic rock detail (triplanar on rocks + terrain).
const ROCK_HEIGHT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vec2 p = vUv;
    float h = fbm(p * 6.0, vec2(6.0), 6) * 0.6;
    h += (fbm(p * 24.0, vec2(24.0), 3) - 0.5) * 0.12;
    float f1, e; vec2 ts, id;
    voronoi(p * 5.0 + (vec2(fbm(p * 8.0, vec2(8.0), 3), fbm(p * 8.0 + 3.0, vec2(8.0), 3)) - 0.5) * 0.6, vec2(5.0), 0.9, f1, e, ts, id);
    float crackMask = step(0.35, hash12(id));
    h -= (1.0 - smoothstep(0.0, 0.035, e)) * 0.32 * mix(0.35, 1.0, crackMask);
    // facet steps (columnar jointing)
    h += hash12(id) * 0.06;
    voronoi(p * 16.0, vec2(16.0), 1.0, f1, e, ts, id);
    h -= (1.0 - smoothstep(0.0, 0.05, e)) * 0.08 * step(0.5, hash12(id + 3.0));
    // vesicles
    voronoi(p * 52.0, vec2(52.0), 1.0, f1, e, ts, id);
    h -= (1.0 - smoothstep(0.08, 0.26, f1)) * 0.05 * step(0.5, hash12(id));
    gl_FragColor = vec4(h, 0.0, 0.0, 1.0);
  }
`;
const ROCK_MAPS = /* glsl */`
  uniform sampler2D tH;
  uniform float uTexel;
  uniform int uMode;
  varying vec2 vUv;
  void main() {
    float h = texture2D(tH, vUv).r;
    if (uMode == 0) {
      const float K = 0.03;  // slope scale (height units per uv -> tangent slope)
      float hl = texture2D(tH, vUv - vec2(uTexel, 0.0)).r, hr = texture2D(tH, vUv + vec2(uTexel, 0.0)).r;
      float hd = texture2D(tH, vUv - vec2(0.0, uTexel)).r, hu = texture2D(tH, vUv + vec2(0.0, uTexel)).r;
      vec3 n = normalize(vec3(-(hr - hl) / (2.0 * uTexel) * K, -(hu - hd) / (2.0 * uTexel) * K, 1.0));
      gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
      return;
    }
    float avg = 0.0;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      avg += texture2D(tH, vUv + vec2(cos(a), sin(a)) * uTexel * 6.0).r;
    }
    avg /= 8.0;
    float cav = clamp(1.0 - (avg - h) * 5.0, 0.2, 1.0);
    float v = fbm(vUv * 10.0, vec2(10.0), 4);
    float alb = clamp(0.35 + v * 0.55 + (h - 0.3) * 0.5, 0.0, 1.0);
    float rough = clamp(0.5 + (fbm(vUv * 7.0 + 4.0, vec2(7.0), 4) - 0.5) * 0.9 + (1.0 - cav) * 0.2, 0.15, 1.0);
    gl_FragColor = vec4(alb, rough, cav, 1.0);
  }
`;

// Shared tileable noise: r,g = fbm, b = ridged, a = soft cellular.
const NOISE_TILE = /* glsl */`
  varying vec2 vUv;
  void main() {
    vec2 p = vUv;
    float a = fbm(p * 4.0, vec2(4.0), 6);
    float b = fbm(p * 4.0 + 13.7, vec2(4.0), 6);
    float c = 1.0 - abs(2.0 * fbm(p * 3.0 + 5.1, vec2(3.0), 6) - 1.0);
    float f1, e; vec2 ts, id;
    voronoi(p * 6.0, vec2(6.0), 1.0, f1, e, ts, id);
    gl_FragColor = vec4(a, b, c, 1.0 - clamp(f1, 0.0, 1.0));
  }
`;

// Soft billowy puff for smoke columns (a = density, r = self-shadow light).
const PUFF_TILE = /* glsl */`
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float n = fbm(vUv * 5.0, vec2(5.0), 5);
    float n2 = fbm(vUv * 11.0 + 3.0, vec2(11.0), 4);
    float r = length(p) + (n - 0.5) * 0.55 + (n2 - 0.5) * 0.2;
    float d = 1.0 - smoothstep(0.3, 0.95, r);
    float lit = clamp(0.5 - p.y * 0.4 + (n2 - 0.5) * 0.6, 0.0, 1.0);
    gl_FragColor = vec4(lit, n, 0.0, d * d);
  }
`;

// --------------------------------------------- material shader patches ----
const rep = (src, find, add) => {
  if (!src.includes(find)) throw new Error('arena shader patch: missing ' + find);
  return src.replace(find, () => add);
};

// Scale the *directional* light specular (camera-following rim/fill and the
// moon would otherwise paint big white glare patches on wet ground) while
// keeping point-light (lava) specular untouched.
function patchDirSpec(shader) {
  let f = shader.fragmentShader;
  f = rep(f, '#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directSpecular += irradiance * BRDF_GGX(', () => 'reflectedLight.directSpecular += gSpec * irradiance * BRDF_GGX('));
  f = rep(f, '#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin
    .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', () => 'getPointLightInfo( pointLight, geometryPosition, directLight ); gSpec = uPointSpec;')
    .replace('getDirectionalLightInfo( directionalLight, directLight );', () => `getDirectionalLightInfo( directionalLight, directLight );
      #if UNROLLED_LOOP_INDEX > 0
        directLight.color *= uHelperDiff; gSpec = uDirSpec * 0.5;
      #else
        gSpec = uDirSpec;
      #endif`));
  // clamp glossy fireflies (tiny wet facets x sharp GGX) before bloom picks them up
  f = rep(f, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(2.5));');
  shader.fragmentShader = 'uniform float uDirSpec, uHelperDiff, uPointSpec;\nfloat gSpec = 1.0;\n' + f;
}

const WPOS_VERT = /* glsl */`
  vec4 wp4 = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp4 = instanceMatrix * wp4;
  #endif
  vWPos = (modelMatrix * wp4).xyz;
  vWN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
`;

const RIPPLE_GLSL = /* glsl */`
  vec2 rh22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
  // Expanding raindrop rings: two staggered cell layers, one ring per cell.
  vec2 rippleGrad(vec2 p, float t) {
    vec2 g = vec2(0.0);
    for (int L = 0; L < 3; L++) {
      float fl = float(L);
      vec2 pp = p * (3.1 + fl * 1.3) + fl * vec2(0.37, 0.71);
      vec2 id = floor(pp);
      vec2 f = fract(pp) - 0.5;
      vec2 h = rh22(id + fl * 13.1);
      vec2 d = f - (h - 0.5) * 0.4;
      float ph = fract(t * (1.1 + 0.5 * h.x) + h.y);
      float dist = length(d);
      float x = dist - ph * 0.42;
      float env = exp(-x * x * 1400.0) * (1.0 - ph) * (1.0 - ph);
      g += d / max(dist, 1e-3) * env * sin(x * 140.0) * smoothstep(0.0, 0.05, dist);
    }
    return g;
  }
`;

const TRI_GLSL = /* glsl */`
  uniform sampler2D tRockN, tRockS, uNoise;
  uniform float uTriScale, uTopWet, uNStr, uTime;
  varying vec3 vWPos, vWN;
  vec4 triS(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }
  vec3 triN(sampler2D t, vec3 p, vec3 n, vec3 w) {
    vec3 tx = texture2D(t, p.zy).xyz * 2.0 - 1.0;
    vec3 ty = texture2D(t, p.xz).xyz * 2.0 - 1.0;
    vec3 tz = texture2D(t, p.xy).xyz * 2.0 - 1.0;
    tx = vec3(tx.xy * uNStr + n.zy, abs(tx.z) * n.x);
    ty = vec3(ty.xy * uNStr + n.xz, abs(ty.z) * n.y);
    tz = vec3(tz.xy * uNStr + n.xy, abs(tz.z) * n.z);
    return normalize(tx.zyx * w.x + ty.xzy * w.y + tz.xyz * w.z);
  }
`;

// Basalt for boulders / spires / cliffs / ruins and (with ground=true) the
// surrounding terrain: triplanar normal + roughness detail, vertex-colour AO,
// wet sheen on up-facing surfaces, optional puddles + lava emissive.
function makeRockMaterial(tex, opts) {
  const { color = 0x3a3a42, triScale = 0.33, topWet = 1, nStr = 1, dirSpec = 0.15, ground = false,
    vertexColors = true, env = null, envI = 0.6 } = opts;
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 1, metalness: 0, vertexColors, envMap: env, envMapIntensity: envI,
    emissive: ground ? 0xffffff : 0x000000,
  });
  const uniforms = {
    tRockN: { value: tex.rockN }, tRockS: { value: tex.rockS }, uNoise: { value: tex.noise },
    uTriScale: { value: triScale }, uTopWet: { value: topWet }, uNStr: { value: nStr },
    uDirSpec: { value: dirSpec }, uHelperDiff: { value: opts.helperDiff ?? 0.45 }, uPointSpec: { value: 0.5 }, uTime: tex.time,
    tLava: { value: opts.lavaMap || null }, uLavaR: { value: opts.lavaR || 1 }, uLavaGain: { value: 1 },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let v = shader.vertexShader;
    v = rep(v, '#include <common>', '#include <common>\nvarying vec3 vWPos, vWN;');
    v = rep(v, '#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + WPOS_VERT);
    shader.vertexShader = v;
    let f = shader.fragmentShader;
    f = rep(f, '#include <common>', '#include <common>\n' + TRI_GLSL + RIPPLE_GLSL + 'uniform sampler2D tLava; uniform float uLavaR, uLavaGain;');
    f = rep(f, '#include <map_fragment>', /* glsl */`
      vec3 rwn = normalize(vWN);
      vec3 rbw = pow(abs(rwn), vec3(4.0)); rbw /= dot(rbw, vec3(1.0));
      vec3 rp = vWPos * uTriScale;
      vec4 rs = triS(tRockS, rp, rbw);
      float macro = triS(uNoise, vWPos * 0.045, rbw).r;
      float up = smoothstep(0.5, 0.92, rwn.y) * uTopWet;
      float puddle = 0.0;
      #ifdef ROCK_GROUND
        float pn = texture2D(uNoise, vWPos.xz * 0.028 + 0.3).g;
        puddle = smoothstep(0.6, 0.66, pn) * smoothstep(0.93, 0.985, rwn.y);
      #endif
      diffuseColor.rgb *= mix(0.42, 1.4, rs.r) * mix(0.6, 1.3, macro) * mix(0.3, 1.0, rs.b) * mix(1.0, 0.62, up);
      diffuseColor.rgb *= mix(1.0, 0.4, puddle);
    `);
    f = rep(f, '#include <roughnessmap_fragment>', /* glsl */`
      float roughnessFactor = mix(0.45 + rs.g * 0.5, 0.14 + 0.2 * rs.g, up);
      roughnessFactor = mix(roughnessFactor, 0.04, puddle);
    `);
    f = rep(f, '#include <normal_fragment_maps>', /* glsl */`
      vec3 rnw = triN(tRockN, rp, rwn, rbw);
      #ifdef ROCK_GROUND
        rnw = normalize(mix(rnw, rwn, puddle * 0.95));
        vec2 rgr = rippleGrad(vWPos.xz, uTime) * puddle * 0.9;
        rnw = normalize(rnw + vec3(-rgr.x, 0.0, -rgr.y));
      #endif
      normal = normalize(mat3(viewMatrix) * rnw);
    `);
    f = rep(f, '#include <emissivemap_fragment>', /* glsl */`
      #ifdef ROCK_GROUND
      {
        vec2 luv = vec2(vWPos.x, -vWPos.z) / (2.0 * uLavaR) + 0.5;
        vec3 lc = texture2D(tLava, luv).rgb;
        float sh = texture2D(uNoise, vWPos.xz * 0.05 + vec2(uTime * 0.012, -uTime * 0.008)).r;
        float hot = dot(lc, vec3(0.3, 0.6, 0.1));
        totalEmissiveRadiance = lc * (0.55 + 0.9 * sh) * uLavaGain * (1.0 + hot * 1.5);
      }
      #else
        totalEmissiveRadiance = vec3(0.0);
      #endif
    `);
    shader.fragmentShader = (ground ? '#define ROCK_GROUND\n' : '') + f;
    patchDirSpec(shader);
  };
  mat.customProgramCacheKey = () => `storm-rock-${ground ? 'g' : 'r'}-${vertexColors ? 'vc' : ''}`;
  return mat;
}

// Wet basalt stage floor with lava heat ramp + rain ripple normals.
function makeFloorMaterial(maps, tex, env) {
  const [fN, fAlb, fS] = maps;
  const mat = new THREE.MeshStandardMaterial({
    map: fAlb, normalMap: fN, roughnessMap: fS, roughness: 1, metalness: 0,
    envMap: env, envMapIntensity: 1.0, emissive: 0xffffff,
  });
  const uniforms = {
    uNoise: { value: tex.noise }, uTime: tex.time, uLavaGain: { value: 1 }, uDirSpec: { value: 0.1 }, uHelperDiff: { value: 0.55 }, uPointSpec: { value: 0.3 },
    uRipple: { value: 1 }, uFlash: { value: 0 },
  };
  mat.userData.uniforms = uniforms;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let v = shader.vertexShader;
    v = rep(v, '#include <common>', '#include <common>\nvarying vec3 vWPos, vWN;');
    v = rep(v, '#include <worldpos_vertex>', '#include <worldpos_vertex>\n' + WPOS_VERT);
    shader.vertexShader = v;
    let f = shader.fragmentShader;
    f = rep(f, '#include <common>', '#include <common>\nvarying vec3 vWPos, vWN;\nuniform sampler2D uNoise; uniform float uTime, uLavaGain, uRipple, uFlash;\n' + RIPPLE_GLSL);
    f = rep(f, '#include <map_fragment>', /* glsl */`
      vec4 sampledDiffuseColor = texture2D(map, vMapUv);
      sampledDiffuseColor.rgb *= sampledDiffuseColor.rgb;
      diffuseColor *= sampledDiffuseColor;
    `);
    f = rep(f, '#include <normal_fragment_maps>', /* glsl */`
      #include <normal_fragment_maps>
      {
        float wet = texelRoughness.r;
        vec2 rg = rippleGrad(vWPos.xz, uTime) * (0.1 + 0.9 * wet) * uRipple;
        normal = normalize(normal + mat3(viewMatrix) * vec3(-rg.x, 0.0, -rg.y));
      }
    `);
    f = rep(f, '#include <emissivemap_fragment>', /* glsl */`
      {
        float heat = texelRoughness.a;
        float sh = texture2D(uNoise, vWPos.xz * 0.09 + vec2(uTime * 0.018, uTime * 0.011)).r;
        float sh2 = texture2D(uNoise, vWPos.xz * 0.37 + vec2(-uTime * 0.03, uTime * 0.045)).g;
        float hh = heat * (0.55 + 0.85 * sh) * (0.85 + 0.3 * sh2);
        vec3 lava = vec3(0.5, 0.03, 0.004) * smoothstep(0.03, 0.4, hh)
                  + vec3(2.3, 0.46, 0.035) * smoothstep(0.32, 0.78, hh)
                  + vec3(3.0, 1.9, 0.55) * smoothstep(0.75, 1.2, hh);
        totalEmissiveRadiance = lava * uLavaGain;
      }
    `);
    shader.fragmentShader = f;
    patchDirSpec(shader);
  };
  mat.customProgramCacheKey = () => 'storm-floor';
  return mat;
}

// ----------------------------------------------------- rock geometry ----
function hash3(seed) {
  return (x, y, z) => {
    let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(seed, 144665)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
}
function makeNoise3(seed) {
  const h = hash3(seed);
  const n3 = (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v), w);
  };
  return (x, y, z, oct = 4) => {
    let s = 0, a = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += a * n3(x * f, y * f, z * f); n += a; a *= 0.5; f *= 2.03; }
    return s / n;
  };
}

// Displaced, chisel-cut icosphere with AO vertex colours (darker at the base
// and in hollows). Smooth normals; detail comes from the triplanar maps.
function rockGeometry(seed, { detail = 3, rough = 0.28, cuts = 6, cutDepth = [0.55, 0.85], bottom = -0.3, freq = 1.4 } = {}) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const rand = mulberry32(seed);
  const fbm3 = makeNoise3(seed);
  const planes = [];
  for (let i = 0; i < cuts; i++) {
    const n = new THREE.Vector3(rand() - 0.5, (rand() - 0.3) * 1.2, rand() - 0.5).normalize();
    planes.push([n, cutDepth[0] + rand() * (cutDepth[1] - cutDepth[0])]);
  }
  const pos = g.attributes.position;
  const p = new THREE.Vector3();
  const radial = new Float32Array(pos.count);
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const o = seed * 3.1;
    let r = 1 + (fbm3(p.x * freq + o, p.y * freq, p.z * freq, 4) - 0.5) * rough * 2.2;
    r += (fbm3(p.x * 5 + o, p.y * 5, p.z * 5, 3) - 0.5) * rough * 0.35;
    p.multiplyScalar(r);
    for (const [n, d] of planes) {
      const k = p.dot(n) - d;
      if (k > 0) p.addScaledVector(n, -k * 0.92);
    }
    if (p.y < bottom) p.y = bottom + (p.y - bottom) * 0.2;
    radial[i] = r;
    pos.setXYZ(i, p.x, p.y, p.z);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  g.computeVertexNormals();
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const hy = (pos.getY(i) - minY) / (maxY - minY);
    const hollow = clamp01(0.75 + (radial[i] - 1) / (rough * 1.2));
    const ao = (0.28 + 0.72 * smooth(0.0, 0.55, hy)) * (0.6 + 0.4 * hollow);
    col[i * 3] = ao; col[i * 3 + 1] = ao; col[i * 3 + 2] = ao * 1.02;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Tapering jagged spire (unit height, base radius 1) with strata and lean.
function spireGeometry(seed) {
  let g = new THREE.CylinderGeometry(0.12, 1, 1, 11, 16, false);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  g.translate(0, 0.5, 0);
  const fbm3 = makeNoise3(seed);
  const rand = mulberry32(seed);
  const lean = [(rand() - 0.5) * 0.35, (rand() - 0.5) * 0.35];
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const n = fbm3(Math.cos(a) * 1.6 + seed, y * 3.2, Math.sin(a) * 1.6, 4);
    const strata = 0.06 * Math.sin(y * 26 + n * 6);
    const k = 1 + (n - 0.5) * 0.9 + strata;
    x *= k; z *= k;
    if (y > 0.98) y += (fbm3(x * 4, 7, z * 4, 2) - 0.5) * 0.25;
    x += lean[0] * y * y; z += lean[1] * y * y;
    pos.setXYZ(i, x, y, z);
    const ao = 0.3 + 0.7 * smooth(0, 0.35, y);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao * (0.75 + 0.5 * n);
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Broken lintel: segmented box with eroded edges and a snapped right end.
function lintelGeometry(seed) {
  let g = new THREE.BoxGeometry(4.2, 0.8, 1.1, 24, 5, 6);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  const fbm3 = makeNoise3(seed);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = fbm3(x * 2.2 + 3, y * 2.2, z * 2.2, 4);
    const edgeness = (Math.abs(y) / 0.4) * (Math.abs(z) / 0.55);
    const k = 1 - Math.max(0, n - 0.42) * 0.5 * (0.4 + edgeness);
    y *= k; z *= k;
    if (x > 1.6) x += (fbm3(7, y * 3, z * 3, 3) - 0.5) * 1.1;   // snapped end
    pos.setXYZ(i, x, y, z);
    const ao = 0.55 + 0.45 * smooth(-0.4, 0.4, y);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao * (1.1 - Math.max(0, n - 0.5));
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Weathered column drum: chipped rim, AO toward the base.
function drumGeometry(seed) {
  let g = new THREE.CylinderGeometry(0.42, 0.46, 1, 18, 6, false);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  g = mergeVertices(g);
  g.translate(0, 0.5, 0);
  const fbm3 = makeNoise3(seed);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = fbm3(x * 3 + 5, y * 3, z * 3, 4);
    const fl = 1 + 0.035 * Math.cos(Math.atan2(z, x) * 9); // fluting
    const k = fl * (1 - Math.max(0, n - 0.55) * 0.6);
    x *= k; z *= k;
    if (y > 0.99) y -= Math.max(0, n - 0.4) * 0.35;
    pos.setXYZ(i, x, y, z);
    const ao = (0.35 + 0.65 * smooth(0, 0.3, y)) * (1 - Math.max(0, n - 0.55));
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
  }
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// ------------------------------------------------- atmosphere shaders ----
const TONE_OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;

// Terrain-hugging mist sheets (copies of the terrain mesh lifted up).
const MIST_VERT = /* glsl */`
  uniform float uLift;
  varying vec3 vWPos;
  void main() {
    vec4 wp = modelMatrix * vec4(position + vec3(0.0, uLift, 0.0), 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const MIST_FRAG = /* glsl */`
  uniform sampler2D uNoise, uLava;
  uniform float uTime, uFlash, uLavaR, uDensity, uInner, uScale;
  uniform vec3 uColor;
  varying vec3 vWPos;
  void main() {
    vec2 xz = vWPos.xz;
    float n1 = texture2D(uNoise, xz * 0.03 * uScale + vec2(uTime * 0.010, uTime * 0.004)).r;
    float n2 = texture2D(uNoise, xz * 0.085 * uScale - vec2(uTime * 0.017, -uTime * 0.009)).g;
    float d = smoothstep(0.38, 0.8, n1 * 0.7 + n2 * 0.45);
    float r = length(xz);
    float fade = smoothstep(uInner, uInner + 4.0, r) * (1.0 - smoothstep(34.0, 52.0, r));
    float camd = distance(cameraPosition, vWPos);
    fade *= smoothstep(0.8, 3.5, camd);
    vec3 lava = texture2D(uLava, vec2(xz.x, -xz.y) / (2.0 * uLavaR) + 0.5, 4.0).rgb;
    vec3 col = uColor + lava * 0.3 + vec3(0.45, 0.5, 0.62) * uFlash * 0.18;
    gl_FragColor = vec4(col, d * fade * uDensity);
    ${TONE_OUT}
  }
`;

// Faint steam over the stage, rising from the lava seams in the rain.
const STEAM_FRAG = /* glsl */`
  uniform sampler2D uNoise, uHeat;
  uniform float uTime, uR;
  varying vec3 vWPos;
  void main() {
    vec2 xz = vWPos.xz;
    vec2 uv = vec2(xz.x, -xz.y) / (2.0 * uR) + 0.5;
    float heat = texture2D(uHeat, uv, 5.0).a;
    float n = texture2D(uNoise, xz * 0.22 + vec2(uTime * 0.03, uTime * 0.05)).r;
    float n2 = texture2D(uNoise, xz * 0.5 - vec2(0.0, uTime * 0.09)).b;
    float d = smoothstep(0.45, 0.85, n * 0.7 + n2 * 0.4) * smoothstep(0.02, 0.35, heat);
    float edge = 1.0 - smoothstep(uR - 1.0, uR, length(xz));
    float camd = distance(cameraPosition, vWPos);
    d *= edge * smoothstep(1.0, 3.0, camd);
    gl_FragColor = vec4(vec3(0.42, 0.33, 0.3) + vec3(0.5, 0.15, 0.02) * heat, d * 0.16);
    ${TONE_OUT}
  }
`;

// Cloud banks: open cylinder around the arena, drifting noise, lit from the
// volcano and by local lightning (main strike + sheet-lightning flickers).
const CLOUD_VERT = /* glsl */`
  varying vec2 vUv;
  varying vec3 vWPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;
const CLOUD_FRAG = /* glsl */`
  uniform sampler2D uNoise;
  uniform float uTime, uVolcA, uSpeed, uDens, uRep;
  uniform vec4 uStrike;   // azimuth, intensity, elevation(0..1), width
  uniform vec4 uSheet;
  varying vec2 vUv;
  varying vec3 vWPos;
  float adiff(float a, float b) { float d = abs(a - b); return min(d, 6.2831853 - d); }
  void main() {
    float az = atan(vWPos.z, vWPos.x);
    vec2 uv = vec2(vUv.x * uRep + uTime * uSpeed, vUv.y * 1.3);
    float n = texture2D(uNoise, uv).r * 0.65 + texture2D(uNoise, uv * vec2(2.7, 2.2) + vec2(uTime * uSpeed * 1.7, 0.3)).g * 0.45;
    float y = vUv.y;
    float dens = smoothstep(0.42, 0.78, n) * smoothstep(0.0, 0.3, y) * (1.0 - smoothstep(0.62, 1.0, y));
    float dv = adiff(az, uVolcA);
    dens *= mix(0.45, 1.0, smoothstep(0.08, 0.3, dv) + smoothstep(0.55, 0.8, y));
    // lit underside: darker top, warm glow near the volcano
    float billow = texture2D(uNoise, uv * 3.1 + 0.7).b;
    vec3 col = mix(vec3(0.022, 0.026, 0.038), vec3(0.06, 0.068, 0.09), billow * (1.0 - y));
    col += vec3(0.42, 0.09, 0.015) * exp(-dv * dv * 22.0) * (1.0 - y) * (1.0 - y) * (0.5 + 0.8 * billow);
    float ls = exp(-pow(adiff(az, uStrike.x) / uStrike.w, 2.0)) * exp(-pow((y - uStrike.z) * 2.2, 2.0));
    float lsh = exp(-pow(adiff(az, uSheet.x) / uSheet.w, 2.0)) * exp(-pow((y - uSheet.z) * 2.5, 2.0));
    vec3 flashCol = vec3(0.75, 0.82, 1.1);
    col += flashCol * (ls * uStrike.y * 1.3 + lsh * uSheet.y * 1.1) * (0.35 + billow);
    dens = max(dens, (ls * uStrike.y + lsh * uSheet.y) * 0.25 * smoothstep(0.0, 0.2, y) * (1.0 - smoothstep(0.7, 1.0, y)));
    gl_FragColor = vec4(col, dens * uDens);
    ${TONE_OUT}
  }
`;

// Distant rain curtains (camera-facing around the vertical axis).
const SHEET_VERT = /* glsl */`
  attribute vec4 aSheet;   // x, z, width, seed
  uniform float uH;
  varying vec2 vUv;
  varying float vSeed, vDist;
  void main() {
    vec3 c = vec3(aSheet.x, -1.0, aSheet.y);
    vec3 tc = cameraPosition - c; tc.y = 0.0; tc = normalize(tc);
    vec3 right = vec3(-tc.z, 0.0, tc.x);
    vec3 p = c + right * position.x * aSheet.z + vec3(0.0, (position.y + 0.5) * uH, 0.0);
    p.xz -= (position.y + 0.5) * uH * vec2(0.16, 0.07);   // same slant as the near rain
    vUv = uv; vSeed = aSheet.w; vDist = distance(cameraPosition, c);
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const SHEET_FRAG = /* glsl */`
  uniform sampler2D uNoise;
  uniform float uTime, uFlash, uOpacity;
  varying vec2 vUv;
  varying float vSeed, vDist;
  void main() {
    float streak = texture2D(uNoise, vec2(vUv.x * 5.0 + vSeed, vUv.y * 0.35 + uTime * 0.9 + vSeed)).b;
    streak = smoothstep(0.55, 0.95, streak);
    float curtain = smoothstep(0.3, 0.75, texture2D(uNoise, vec2(vUv.x * 0.7 + uTime * 0.02 + vSeed, 0.37 + vSeed * 0.5)).r);
    float edge = sin(vUv.x * 3.14159); edge *= edge;
    float vert = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
    float a = (0.35 + 0.65 * streak) * curtain * edge * vert * uOpacity * smoothstep(8.0, 16.0, vDist);
    gl_FragColor = vec4(vec3(0.36, 0.4, 0.5) * (1.0 + 1.5 * uFlash), a * (1.0 + 0.6 * uFlash));
    ${TONE_OUT}
  }
`;

// Moonlight shafts: quads along the moon direction, billboarded about their axis.
const SHAFT_VERT = /* glsl */`
  attribute vec4 aShaft;   // ground x, z, width, seed
  uniform vec3 uDir;
  uniform float uLen;
  varying vec2 vUv;
  varying float vSeed, vCam;
  void main() {
    vec3 base = vec3(aShaft.x, -0.5, aShaft.y);
    float t = position.y + 0.5;
    vec3 c = base + uDir * t * uLen;
    vec3 side = normalize(cross(uDir, cameraPosition - c));
    vec3 p = c + side * position.x * aShaft.z * (0.55 + 0.9 * t);
    vUv = uv; vSeed = aShaft.w;
    vCam = length(cross(cameraPosition - base, uDir));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const SHAFT_FRAG = /* glsl */`
  uniform sampler2D uNoise;
  uniform float uTime, uI, uFlash;
  varying vec2 vUv;
  varying float vSeed, vCam;
  void main() {
    float across = 1.0 - abs(vUv.x * 2.0 - 1.0);
    across = across * across * (3.0 - 2.0 * across);
    float along = smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.7, 1.0, vUv.y));
    float n = texture2D(uNoise, vec2(vUv.x * 1.3 + vSeed, vUv.y * 0.15 + uTime * 0.006)).r;
    float gate = 0.55 + 0.45 * sin(uTime * 0.21 + vSeed * 17.0);
    float a = across * along * (0.35 + 0.9 * n) * gate * uI * smoothstep(3.0, 10.0, vCam) * (1.0 + uFlash);
    gl_FragColor = vec4(vec3(0.42, 0.52, 0.8) * a, 1.0);
    ${TONE_OUT}
  }
`;

// Billowing smoke columns (instanced puffs looping up the column).
const SMOKE_VERT = /* glsl */`
  attribute vec4 aPuff;     // phase, rand, rand2, size mul
  attribute vec4 aCol;      // base x, y, z, column height
  attribute vec4 aCol2;     // size0, size1, speed, glow
  uniform float uTime;
  uniform vec2 uWind;
  varying vec2 vUv;
  varying float vS, vA, vLY, vGlow, vR;
  void main() {
    float s = fract(aPuff.x + uTime * aCol2.z);
    float H = aCol.w;
    vec3 c = aCol.xyz + vec3(uWind.x * s * s * H, s * H, uWind.y * s * s * H);
    c += vec3(sin(aPuff.y * 40.0 + uTime * 0.2), 0.0, cos(aPuff.z * 40.0 + uTime * 0.17)) * aCol2.x * 0.5 * (0.3 + s);
    float size = mix(aCol2.x, aCol2.y, sqrt(s)) * aPuff.w;
    vec3 toCam = normalize(cameraPosition - c);
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
    vec3 up = cross(toCam, right);
    float a = aPuff.y * 6.2831 + uTime * 0.04 * (aPuff.z - 0.5);
    vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy;
    vec3 p = c + (right * q.x + up * q.y) * size;
    vUv = uv; vS = s; vLY = q.y * 2.0; vGlow = aCol2.w; vR = aPuff.z;
    vA = smoothstep(0.0, 0.06, s) * (1.0 - smoothstep(0.55, 1.0, s));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;
const SMOKE_FRAG = /* glsl */`
  uniform sampler2D uPuff;
  uniform float uFlash;
  varying vec2 vUv;
  varying float vS, vA, vLY, vGlow, vR;
  void main() {
    vec4 tx = texture2D(uPuff, vUv);
    float dens = min(1.0, tx.a * vA * 1.25);
    if (dens < 0.004) discard;
    float under = clamp(0.5 - vLY * 0.5, 0.0, 1.0);
    float low = 1.0 - smoothstep(0.0, 0.5, vS);
    vec3 dark = vec3(0.045, 0.047, 0.056) * (0.3 + 1.4 * tx.r) * (0.75 + 0.5 * vR);
    vec3 glow = vec3(1.1, 0.26, 0.04) * vGlow * (0.15 + 0.85 * under * under) * (0.3 + 0.7 * tx.g);
    float low2 = pow(1.0 - smoothstep(0.0, 0.32, vS), 2.0);
    vec3 col = dark + glow * low2 + vec3(0.3, 0.33, 0.42) * uFlash * 0.6 * tx.r;
    gl_FragColor = vec4(col, dens);
    ${TONE_OUT}
  }
`;

function instancedQuads(attrs, count) {
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.setAttribute('uv', quad.attributes.uv);
  for (const [name, data, size] of attrs) geo.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
  geo.instanceCount = count;
  return geo;
}

function buildStorm(scene, renderer) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const root = new THREE.Group();
  root.name = 'arena';
  scene.add(root);

  const moonDir = new THREE.Vector3(0.45, 0.78, 0.43).normalize();
  const moonU = dirToU(moonDir.x, moonDir.z);
  const volcanoDir = new THREE.Vector2(-0.8, -0.6).normalize();
  const volcanoU = dirToU(volcanoDir.x, volcanoDir.y);
  const volcanoAz = Math.atan2(volcanoDir.y, volcanoDir.x);

  // ---- sky, fog, environment
  const skyTex = makeStormSky(volcanoU, moonU);
  scene.background = skyTex;
  scene.backgroundIntensity = 1;
  scene.fog = new THREE.Fog(0x141924, 16, 78);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = makeStormEnv(volcanoU, moonU);
  const envRT = pmrem.fromEquirectangular(envTex);
  scene.environment = envRT.texture;   // bright-ish: fighters
  scene.environmentIntensity = 0.45;
  const wetRT = pmrem.fromEquirectangular(skyTex);
  const wetEnv = wetRT.texture;           // true sky: wet ground
  BAKED.push(envRT, wetRT);   // render-target textures are only freed via the target
  envTex.dispose();
  pmrem.dispose();

  // ---- procedural textures (GPU baked)
  const time = { value: 0 };
  const noiseRT = gpuBake(renderer, 512, NOISE_TILE, {}, { repeat: true, aniso: maxAniso });
  const puffRT = gpuBake(renderer, 256, PUFF_TILE, {});
  const [rockN, rockS] = bakeMaps(renderer, 1024, ROCK_HEIGHT, ROCK_MAPS, 2, { repeat: true, aniso: maxAniso });
  const floorMaps = bakeMaps(renderer, 2048, FLOOR_HEIGHT, FLOOR_MAPS, 3, {
    aniso: maxAniso, extra: { uR: { value: STAGE_RADIUS }, uRing: { value: RING_RADIUS } },
  });
  const tex = { rockN, rockS, noise: noiseRT.texture, time };

  // ---- lights
  const hemi = new THREE.HemisphereLight(0x4a5f8a, 0x5a2a12, 0.6);
  root.add(hemi);

  const moon = new THREE.DirectionalLight(0xa9bfff, 1.9);
  moon.position.copy(moonDir).multiplyScalar(18);
  moon.castShadow = true;
  moon.shadow.mapSize.set(2048, 2048);
  const sc = moon.shadow.camera;
  sc.left = -9.5; sc.right = 9.5; sc.top = 9.5; sc.bottom = -9.5;
  sc.near = 2; sc.far = 40;
  sc.updateProjectionMatrix();
  moon.shadow.bias = -0.0004;
  moon.shadow.normalBias = 0.03;
  moon.shadow.radius = 3;
  root.add(moon, moon.target);

  // camera-relative rim (from behind the fighters) and soft front fill,
  // repositioned every frame so the fighters read from any orbit angle
  const rim = new THREE.DirectionalLight(0x9fc0ff, 2.6);
  const fill = new THREE.DirectionalLight(0xffc7a0, 0.8);
  root.add(rim, fill);
  let camRef = null;

  // warm lava under-lights (2 point lights, low)
  const lavaLights = [];
  for (const [x, z, ph] of [[-7.6, 3.8, 0.0], [6.8, -4.6, 2.1]]) {
    const pl = new THREE.PointLight(0xff5a1a, 18, 16, 1.5);
    pl.position.set(x, 1.0, z);
    root.add(pl);
    lavaLights.push({ light: pl, base: 18, ph });
  }

  // ---- stage floor (flat at y=0, radius 9)
  const floorMat = makeFloorMaterial(floorMaps, tex, wetEnv);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(STAGE_RADIUS, 128), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.name = 'stageFloor';
  root.add(floor);

  // ---- surrounding uneven ground with lava cracks
  const GR = 70;
  const groundGeo = new THREE.RingGeometry(STAGE_RADIUS - 0.05, GR, 128, 46);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const { fbm } = makeNoise(404);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const rr = Math.hypot(x, z);
      const ramp = smooth(STAGE_RADIUS + 0.3, 16, rr);
      const n = fbm(x * 0.12 + 50, z * 0.12 + 50, 4);
      pos.setY(i, -0.01 + ramp * ((n - 0.45) * 3.0 + smooth(20, 60, rr) * 2.5));
    }
    groundGeo.computeVertexNormals();
  }
  const lavaCanvasTex = canvasTexture(makeGroundLava(GR), { aniso: maxAniso });
  const groundMat = makeRockMaterial(tex, {
    color: 0x45454e, triScale: 0.22, ground: true, vertexColors: false, env: wetEnv, envI: 0.9,
    dirSpec: 0.1, helperDiff: 0.5, lavaMap: lavaCanvasTex, lavaR: GR, nStr: 0.8,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  root.add(ground);

  // ---- rocks
  const rockMat = makeRockMaterial(tex, { color: 0x50505a, env: wetEnv, envI: 0.7 });
  const rockDarkMat = makeRockMaterial(tex, { color: 0x34343c, env: wetEnv, envI: 0.6, triScale: 0.2 });
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const tint = new THREE.Color();
  const rand = mulberry32(2024);

  // edge boulders (outside r≈8.3, low so they never hide the fight)
  const boulderGeos = [
    rockGeometry(11, { detail: 3, rough: 0.3, cuts: 7 }),
    rockGeometry(12, { detail: 3, rough: 0.24, cuts: 5, cutDepth: [0.45, 0.7] }),
    rockGeometry(13, { detail: 3, rough: 0.34, cuts: 8, freq: 1.9 }),
  ];
  const BN = 36;
  const boulderLists = boulderGeos.map(() => []);
  for (let i = 0; i < BN; i++) {
    const a = (i / BN) * Math.PI * 2 + rand() * 0.15;
    const sz = 0.25 + rand() * 0.45;
    const rr = 8.6 + sz + rand() * 1.4;
    v.set(Math.cos(a) * rr, sz * 0.12, Math.sin(a) * rr);
    q.setFromEuler(e.set((rand() - 0.5) * 0.5, rand() * 6.3, (rand() - 0.5) * 0.5));
    s.set(sz * (1 + rand() * 0.6), sz * (0.6 + rand() * 0.5), sz * (1 + rand() * 0.5));
    boulderLists[i % 3].push(m.compose(v, q, s).clone());
  }
  boulderGeos.forEach((g, k) => {
    const im = new THREE.InstancedMesh(g, rockMat, boulderLists[k].length);
    boulderLists[k].forEach((mm, i) => {
      im.setMatrixAt(i, mm);
      im.setColorAt(i, tint.setScalar(0.75 + rand() * 0.45));
    });
    im.castShadow = true;
    im.receiveShadow = true;
    root.add(im);
  });

  // jagged spires
  const spireGeos = [spireGeometry(21), spireGeometry(22)];
  const SN = 32;
  const spireMeshes = spireGeos.map((g) => new THREE.InstancedMesh(g, rockDarkMat, SN / 2));
  for (let i = 0; i < SN; i++) {
    const a = rand() * Math.PI * 2;
    const rr = 13 + rand() * 24;
    const h = (rr < 22 ? 2 + rand() * 4.5 : 5 + rand() * 9);
    v.set(Math.cos(a) * rr, -0.5, Math.sin(a) * rr);
    q.setFromEuler(e.set((rand() - 0.5) * 0.3, rand() * 6, (rand() - 0.5) * 0.3));
    const w = 0.6 + rand() * 1.2 + h * 0.08;
    s.set(w, h, w * (0.7 + rand() * 0.5));
    const im = spireMeshes[i % 2];
    im.setMatrixAt(i >> 1, m.compose(v, q, s));
    im.setColorAt(i >> 1, tint.setScalar(0.8 + rand() * 0.4));
  }
  spireMeshes.forEach((im) => { im.receiveShadow = true; root.add(im); });

  // big cliff masses further out
  const cliffGeos = [
    rockGeometry(33, { detail: 4, rough: 0.36, cuts: 10, cutDepth: [0.5, 0.85], freq: 1.2 }),
    rockGeometry(34, { detail: 4, rough: 0.3, cuts: 7, cutDepth: [0.6, 0.9], freq: 1.6 }),
  ];
  const CN = 18;
  const cliffMeshes = cliffGeos.map((g) => new THREE.InstancedMesh(g, rockDarkMat, CN / 2));
  for (let i = 0; i < CN; i++) {
    const a = (i / CN) * Math.PI * 2 + rand() * 0.3;
    const rr = 34 + rand() * 14;
    const sz = 3 + rand() * 4;
    v.set(Math.cos(a) * rr, -sz * 0.1, Math.sin(a) * rr);
    q.setFromEuler(e.set((rand() - 0.5) * 0.4, rand() * 6, (rand() - 0.5) * 0.4));
    s.set(sz * 1.4, sz * (0.8 + rand() * 0.8), sz);
    const im = cliffMeshes[i % 2];
    im.setMatrixAt(i >> 1, m.compose(v, q, s));
    im.setColorAt(i >> 1, tint.setScalar(0.8 + rand() * 0.4));
  }
  cliffMeshes.forEach((im) => root.add(im));

  // ---- broken ruins (pillars, fallen drums, a shattered arch)
  const ruinMat = makeRockMaterial(tex, { color: 0x6a6670, env: wetEnv, envI: 0.7, triScale: 0.45, nStr: 0.7 });
  const drumGeo = drumGeometry(5);
  const ruinPlacements = [];
  const pillarAngles = [0.3, 1.15, 1.9, 2.75, 3.6, 4.35, 5.2, 5.85];
  for (const pa of pillarAngles) {
    const rr = 11.5 + rand() * 2;
    const h = 1.2 + rand() * 4.2;
    ruinPlacements.push({ p: [Math.cos(pa) * rr, -0.2, Math.sin(pa) * rr], r: [(rand() - 0.5) * 0.25, rand() * 6, (rand() - 0.5) * 0.25], s: [1, h, 1] });
    if (rand() < 0.6) {
      const fa = pa + (rand() - 0.5) * 0.15;
      const fr = rr + (rand() - 0.5) * 2;
      ruinPlacements.push({ p: [Math.cos(fa) * fr, 0.25, Math.sin(fa) * fr], r: [Math.PI / 2, 0, rand() * 6], s: [0.9, 1 + rand() * 1.5, 0.9] });
    }
  }
  const ruins = new THREE.InstancedMesh(drumGeo, ruinMat, ruinPlacements.length);
  ruinPlacements.forEach((rp, i) => {
    v.set(...rp.p);
    q.setFromEuler(e.set(...rp.r, 'YXZ'));
    s.set(...rp.s);
    ruins.setMatrixAt(i, m.compose(v, q, s));
  });
  ruins.castShadow = true;
  root.add(ruins);
  {
    const arch = new THREE.Group();
    const ang = volcanoAz + 0.35;
    arch.position.set(Math.cos(ang) * 15, -0.2, Math.sin(ang) * 15);
    arch.rotation.y = -ang + Math.PI / 2;
    const left = new THREE.Mesh(drumGeo, ruinMat); left.scale.set(1.3, 7, 1.3); left.position.x = -2.6;
    const right = new THREE.Mesh(drumGeo, ruinMat); right.scale.set(1.3, 4.6, 1.3); right.position.x = 2.6;
    const beam = new THREE.Mesh(lintelGeometry(77), ruinMat);
    beam.position.set(-1.0, 7.05, 0); beam.rotation.z = -0.18;
    arch.add(left, right, beam);
    root.add(arch);
  }

  // ---- lightning: pooled bolt sprites + soft cloud glow
  const boltTexs = [makeBoltTexture(1), makeBoltTexture(2), makeBoltTexture(3)];
  const boltMat = new THREE.SpriteMaterial({
    map: boltTexs[0], color: new THREE.Color(3, 3.2, 4), transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const bolt = new THREE.Sprite(boltMat);
  bolt.scale.set(16, 48, 1);
  bolt.frustumCulled = false;
  bolt.visible = false;
  bolt.renderOrder = -1;
  root.add(bolt);
  const cloudGlowMat = new THREE.SpriteMaterial({
    map: canvasTexture(makeGlowTexture('rgba(220,230,255,1)', 'rgba(140,160,255,0.35)'), { aniso: 1 }),
    color: 0x9fb4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const cloudGlow = new THREE.Sprite(cloudGlowMat);
  cloudGlow.scale.set(50, 30, 1);
  cloudGlow.frustumCulled = false;
  cloudGlow.visible = false;
  cloudGlow.renderOrder = -1;
  root.add(cloudGlow);

  // ---- cloud banks (two drifting layers, lit by lightning and the volcano)
  const strikeU = new THREE.Vector4(0, 0, 0.5, 0.35);
  const sheetU = new THREE.Vector4(0, 0, 0.6, 0.5);
  const cloudLayers = [];
  for (const [rad, y0, y1, speed, rep, dens] of [[112, 3, 64, 0.0016, 5, 0.92], [82, 1.5, 38, -0.0026, 7, 0.6]]) {
    const geo = new THREE.CylinderGeometry(rad, rad, y1 - y0, 96, 1, true);
    geo.translate(0, (y0 + y1) / 2, 0);
    const mat = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERT, fragmentShader: CLOUD_FRAG,
      uniforms: {
        uNoise: { value: tex.noise }, uTime: time, uVolcA: { value: volcanoAz }, uSpeed: { value: speed },
        uDens: { value: dens }, uRep: { value: rep }, uStrike: { value: strikeU }, uSheet: { value: sheetU },
      },
      transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'clouds';
    mesh.frustumCulled = false;
    mesh.renderOrder = -4 + cloudLayers.length;
    root.add(mesh);
    cloudLayers.push(mesh);
  }

  // ---- volcanic smoke columns (crater + two fissures), lit orange from below
  const smokeCols = [
    // [azimuth, dist, baseY, height, size0, size1, speed, glow, puffs]
    [volcanoAz, 96, 16.5, 85, 9, 42, 0.014, 1.0, 40],
    [volcanoAz + 1.25, 46, 0.5, 30, 2.6, 12, 0.03, 1.25, 16],
    [volcanoAz - 1.9, 58, 0.8, 36, 3.0, 14, 0.026, 1.1, 18],
  ];
  const PUFFS = smokeCols.reduce((a, c) => a + c[8], 0);
  const puffA = new Float32Array(PUFFS * 4), colA = new Float32Array(PUFFS * 4), colB = new Float32Array(PUFFS * 4);
  {
    const sr = mulberry32(606);
    let k = 0;
    for (const [az, d, by, H, s0, s1, sp, gl, n] of smokeCols) {
      for (let i = 0; i < n; i++, k++) {
        puffA.set([i / n + sr() * 0.02, sr(), sr(), 0.75 + sr() * 0.5], k * 4);
        colA.set([Math.cos(az) * d, by, Math.sin(az) * d, H], k * 4);
        colB.set([s0, s1, sp, gl], k * 4);
      }
    }
  }
  const smokeU = { uTime: time, uWind: { value: new THREE.Vector2(0.38, 0.16) }, uPuff: { value: puffRT.texture }, uFlash: { value: 0 } };
  const smoke = new THREE.Mesh(
    instancedQuads([['aPuff', puffA, 4], ['aCol', colA, 4], ['aCol2', colB, 4]], PUFFS),
    new THREE.ShaderMaterial({ vertexShader: SMOKE_VERT, fragmentShader: SMOKE_FRAG, uniforms: smokeU, transparent: true, depthWrite: false, fog: false }),
  );
  smoke.name = 'smoke';
  smoke.frustumCulled = false;
  smoke.renderOrder = -2;
  root.add(smoke);

  // ---- distant rain curtains
  const SHEETS = 14;
  const sheetA = new Float32Array(SHEETS * 4);
  {
    const sr = mulberry32(707);
    for (let i = 0; i < SHEETS; i++) {
      const a = (i / SHEETS) * Math.PI * 2 + sr() * 0.3;
      const d = 18 + sr() * 24;
      sheetA.set([Math.cos(a) * d, Math.sin(a) * d, 12 + sr() * 14, sr() * 10], i * 4);
    }
  }
  const sheetU2 = { uNoise: { value: tex.noise }, uTime: time, uFlash: { value: 0 }, uOpacity: { value: 0.13 }, uH: { value: 34 } };
  const sheets = new THREE.Mesh(
    instancedQuads([['aSheet', sheetA, 4]], SHEETS),
    new THREE.ShaderMaterial({ vertexShader: SHEET_VERT, fragmentShader: SHEET_FRAG, uniforms: sheetU2, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }),
  );
  sheets.name = 'rainSheets';
  sheets.frustumCulled = false;
  sheets.renderOrder = -1;
  root.add(sheets);

  // ---- moonlight shafts through the cloud breaks
  const SHAFTS = 6;
  const shaftA = new Float32Array(SHAFTS * 4);
  {
    const sr = mulberry32(808);
    for (let i = 0; i < SHAFTS; i++) {
      const a = (i / SHAFTS) * Math.PI * 2 + sr() * 0.6;
      const d = 12 + sr() * 16;
      shaftA.set([Math.cos(a) * d, Math.sin(a) * d, 3 + sr() * 5, sr() * 10], i * 4);
    }
  }
  const shaftU = { uNoise: { value: tex.noise }, uTime: time, uI: { value: 0.085 }, uFlash: { value: 0 }, uDir: { value: moonDir }, uLen: { value: 60 } };
  const shafts = new THREE.Mesh(
    instancedQuads([['aShaft', shaftA, 4]], SHAFTS),
    new THREE.ShaderMaterial({ vertexShader: SHAFT_VERT, fragmentShader: SHAFT_FRAG, uniforms: shaftU, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  shafts.name = 'shafts';
  shafts.frustumCulled = false;
  shafts.renderOrder = 0;
  root.add(shafts);

  // ---- low ground mist (terrain-hugging) + steam over the lava seams
  const mistLayers = [];
  for (const [lift, inner, dens, scale, col] of [[0.3, 8.0, 0.85, 1.0, [0.06, 0.068, 0.085]], [1.1, 9.0, 0.55, 0.7, [0.065, 0.072, 0.09]]]) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: MIST_VERT, fragmentShader: MIST_FRAG,
      uniforms: {
        uNoise: { value: tex.noise }, uLava: { value: lavaCanvasTex }, uTime: time, uFlash: { value: 0 },
        uLavaR: { value: GR }, uDensity: { value: dens }, uInner: { value: inner }, uScale: { value: scale },
        uLift: { value: lift }, uColor: { value: new THREE.Color().setRGB(...col) },
      },
      transparent: true, depthWrite: false, fog: false,
    });
    const mesh = new THREE.Mesh(groundGeo, mat);
    mesh.name = 'mist';
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    root.add(mesh);
    mistLayers.push(mat);
  }
  const steam = new THREE.Mesh(new THREE.CircleGeometry(STAGE_RADIUS, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: MIST_VERT, fragmentShader: STEAM_FRAG,
    uniforms: { uNoise: { value: tex.noise }, uHeat: { value: floorMaps[2] }, uTime: time, uR: { value: STAGE_RADIUS }, uLift: { value: 0.08 } },
    transparent: true, depthWrite: false, fog: false,
  }));
  steam.name = 'steam';
  steam.renderOrder = 1;
  root.add(steam);

  // ---- rain (instanced camera-facing streaks, animated fully on the GPU)
  const RAIN_N = 4000;
  const rOff = new Float32Array(RAIN_N * 4);
  const rr2 = mulberry32(9);
  for (let i = 0; i < RAIN_N; i++) {
    const a = rr2() * Math.PI * 2;
    const rad = Math.sqrt(rr2()) * 17;
    rOff[i * 4] = Math.cos(a) * rad;
    rOff[i * 4 + 1] = rr2() * 16;
    rOff[i * 4 + 2] = Math.sin(a) * rad;
    rOff[i * 4 + 3] = 13 + rr2() * 6;
  }
  const rainUniforms = { uTime: { value: 0 }, uFlash: { value: 0 } };
  const rain = new THREE.Mesh(instancedQuads([['aOff', rOff, 4]], RAIN_N), new THREE.ShaderMaterial({
    vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, uniforms: rainUniforms,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  rain.frustumCulled = false;
  rain.renderOrder = 5;
  rain.onBeforeRender = (r, sc2, cam) => { camRef = cam; };
  root.add(rain);

  // ---- GPU point systems: embers (rising from lava) and rain splashes
  const viewH = { value: 800 };
  const tmpV2 = new THREE.Vector2();
  const makePoints = (data, mode, color, blending) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((data.length / 4) * 3), 3));
    geo.setAttribute('aData', new THREE.BufferAttribute(data, 4));
    const uniforms = { uTime: { value: 0 }, uViewH: viewH, uMode: { value: mode }, uColor: { value: color }, uFlash: { value: 0 } };
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      vertexShader: PT_VERT, fragmentShader: PT_FRAG, uniforms, transparent: true, depthWrite: false, blending,
    }));
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    pts.onBeforeRender = (r) => { r.getDrawingBufferSize(tmpV2); viewH.value = tmpV2.y; };
    root.add(pts);
    return uniforms;
  };
  const er = mulberry32(31337);
  const EMB_N = 420;
  const embData = new Float32Array(EMB_N * 4);
  for (let i = 0; i < EMB_N; i++) {
    const a = er() * Math.PI * 2;
    let rad;
    if (i < 100) { rad = RING_RADIUS + (er() - 0.5) * 0.15; embData[i * 4 + 3] = 0.35 + er() * 0.3; }
    else { rad = 7.5 + Math.pow(er(), 0.7) * 25; embData[i * 4 + 3] = 0.08 + er() * 0.12; }
    embData[i * 4] = Math.cos(a) * rad;
    embData[i * 4 + 1] = Math.sin(a) * rad;
    embData[i * 4 + 2] = er();
  }
  const emberU = makePoints(embData, 0, new THREE.Color(3.2, 1.2, 0.3), THREE.AdditiveBlending);
  const SPL_N = 600;
  const splData = new Float32Array(SPL_N * 4);
  for (let i = 0; i < SPL_N; i++) {
    const a = er() * Math.PI * 2, rad = Math.sqrt(er()) * 9;
    splData[i * 4] = Math.cos(a) * rad;
    splData[i * 4 + 1] = Math.sin(a) * rad;
    splData[i * 4 + 2] = er();
    splData[i * 4 + 3] = 0.9 + er() * 0.8;
  }
  const splashU = makePoints(splData, 1, new THREE.Color(0.35, 0.42, 0.55), THREE.AdditiveBlending);

  // ---- lightning scheduling
  let nextStrike = 2.5 + Math.random() * 3;
  let strikeAt = -100;
  let nextSheet = 1 + Math.random() * 2;
  let sheetAt = -100, sheetPow = 0;
  let flash = 0;
  const camFwd = new THREE.Vector3();

  const base = {
    hemi: hemi.intensity, moon: moon.intensity, env: scene.environmentIntensity,
    moonColor: moon.color.clone(),
    floorEnv: floorMat.envMapIntensity, groundEnv: groundMat.envMapIntensity,
    rockEnv: [rockMat, rockDarkMat, ruinMat].map((mm) => mm.envMapIntensity),
  };
  const flashColor = new THREE.Color(0xdfe8ff);

  // _textures: swapped in at runtime (not always on a material), freed by disposeArena
  const api = { ringRadius: RING_RADIUS, lightningFlash: 0, update, _textures: boltTexs };

  const viewAz = () => {
    if (!camRef) return Math.random() * Math.PI * 2;
    camRef.getWorldDirection(camFwd);
    return Math.atan2(camFwd.z, camFwd.x);
  };

  function strike(t) {
    strikeAt = t;
    nextStrike = t + 3 + Math.random() * 6;
    boltMat.map = boltTexs[(Math.random() * boltTexs.length) | 0];
    const az = viewAz() + (Math.random() - 0.5) * 0.9;
    const dist = 48 + Math.random() * 12;
    const flip = Math.random() < 0.5 ? -1 : 1;
    bolt.scale.set(16 * flip, 50, 1);
    bolt.position.set(Math.cos(az) * dist, 22, Math.sin(az) * dist);
    cloudGlow.position.set(Math.cos(az) * dist, 44, Math.sin(az) * dist);
    strikeU.set(az, 0, 0.62, 0.3 + Math.random() * 0.15);
  }

  function update(t) {
    time.value = t;
    // --- lightning envelope: a main flash and two re-strikes
    if (t >= nextStrike) strike(t);
    const d = t - strikeAt;
    flash = 0;
    if (d >= 0 && d < 1.2) {
      flash = Math.exp(-d * 14);
      if (d > 0.1) flash = Math.max(flash, 0.75 * Math.exp(-(d - 0.1) * 12));
      if (d > 0.28) flash = Math.max(flash, 0.5 * Math.exp(-(d - 0.28) * 7));
    }
    api.lightningFlash = flash;
    const boltOn = d >= 0 && d < 0.55;
    bolt.visible = cloudGlow.visible = boltOn;
    if (boltOn) {
      boltMat.opacity = Math.min(1, flash * 1.6);
      cloudGlowMat.opacity = flash * 0.6;
    }
    strikeU.y = flash;

    // distant sheet lightning: flickers inside the cloud banks only
    if (t >= nextSheet) {
      sheetAt = t;
      nextSheet = t + 1.2 + Math.random() * 3.5;
      sheetPow = 0.35 + Math.random() * 0.65;
      sheetU.set(viewAz() + (Math.random() - 0.5) * 1.6, 0, 0.45 + Math.random() * 0.35, 0.25 + Math.random() * 0.3);
    }
    const ds = t - sheetAt;
    sheetU.y = ds >= 0 && ds < 0.9
      ? sheetPow * Math.max(Math.exp(-ds * 10), 0.7 * Math.exp(-Math.abs(ds - 0.18) * 16), 0.45 * Math.exp(-Math.abs(ds - 0.42) * 12))
      : 0;

    scene.backgroundIntensity = 1 + flash * 0.9;
    scene.environmentIntensity = base.env * (1 + flash * 1.0);
    hemi.intensity = base.hemi + flash * 0.9;
    moon.intensity = base.moon + flash * 1.8;
    moon.color.copy(base.moonColor).lerp(flashColor, flash);
    floorMat.envMapIntensity = base.floorEnv * (1 + flash * 1.6);
    groundMat.envMapIntensity = base.groundEnv * (1 + flash * 1.6);
    [rockMat, rockDarkMat, ruinMat].forEach((mm, i) => { mm.envMapIntensity = base.rockEnv[i] * (1 + flash * 1.5); });
    rainUniforms.uFlash.value = flash;
    splashU.uFlash.value = flash;
    smokeU.uFlash.value = Math.max(flash, sheetU.y * 0.3);
    sheetU2.uFlash.value = flash;
    shaftU.uFlash.value = flash;
    for (const mm of mistLayers) mm.uniforms.uFlash.value = flash;

    // --- camera-relative rim/fill
    if (camRef) {
      const cx = camRef.position.x, cz = camRef.position.z;
      const len = Math.hypot(cx, cz) || 1;
      const nx = cx / len, nz = cz / len;
      rim.position.set(-nx * 8 + nz * 3, 6, -nz * 8 - nx * 3);
      fill.position.set(nx * 8 - nz * 4, 3, nz * 8 + nx * 4);
    } else {
      rim.position.set(0, 6, -8);
      fill.position.set(2, 3, 8);
    }

    // --- lava pulse
    const pulse = 0.88 + 0.12 * Math.sin(t * 1.7) + 0.05 * Math.sin(t * 5.3);
    floorMat.userData.uniforms.uLavaGain.value = pulse;
    groundMat.userData.uniforms.uLavaGain.value = 0.9 + 0.1 * Math.sin(t * 1.3 + 1);
    for (const L of lavaLights) {
      const p = t + L.ph;
      L.light.intensity = L.base * (0.8 + 0.12 * Math.sin(p * 3.1) + 0.08 * Math.sin(p * 7.7));
    }

    rainUniforms.uTime.value = t;
    emberU.uTime.value = t;
    splashU.uTime.value = t;
  }

  return api;
}

export const ARENAS = {
  storm: { name: 'Volcano Storm', desc: 'Rain, lightning and lava under a stormy night sky' },
  temple: { name: 'Sunset Temple', desc: 'Ancient stone temple ring at dusk with drifting embers' },
};

// Builds a themed arena into `scene`. The returned api also remembers everything
// it created so disposeArena() can free it before another theme is built.
export function buildArena(scene, renderer, theme = 'storm') {
  if (!ARENAS[theme]) theme = 'storm';
  const before = new Set(scene.children);
  const bakedFrom = BAKED.length;
  const api = theme === 'temple' ? buildTemple(scene, renderer) : buildStorm(scene, renderer);
  api.theme = theme;
  api._objects = scene.children.filter(o => !before.has(o));
  api._targets = BAKED.splice(bakedFrom);
  api._scene = { background: scene.background, environment: scene.environment };
  return api;
}

const isTex = v => v && v.isTexture;
function disposeMaterial(m, seen) {
  if (!m || seen.has(m)) return;
  seen.add(m);
  for (const v of Object.values(m)) if (isTex(v)) seen.add(v);
  for (const u of [m.uniforms, m.userData?.uniforms]) {
    if (!u) continue;
    for (const { value } of Object.values(u)) {
      if (isTex(value)) seen.add(value);
      else if (Array.isArray(value)) value.forEach(x => isTex(x) && seen.add(x));
    }
  }
  m.dispose();
}

// Frees every GPU resource of an arena built by buildArena (geometry, materials,
// textures, baked render targets, light shadow maps, sky/environment maps).
export function disposeArena(scene, api) {
  if (!api?._objects) return;
  const seen = new Set();
  for (const obj of api._objects) {
    obj.traverse(o => {
      o.geometry?.dispose();
      if (Array.isArray(o.material)) o.material.forEach(m => disposeMaterial(m, seen));
      else disposeMaterial(o.material, seen);
      if (o.isLight) { o.shadow?.map?.dispose(); o.dispose?.(); }
    });
    obj.removeFromParent();
  }
  for (const t of api._textures ?? []) seen.add(t);
  for (const v of seen) if (isTex(v)) v.dispose();
  for (const rt of api._targets) rt.dispose();
  const { background, environment } = api._scene;
  if (isTex(background)) background.dispose();
  if (isTex(environment)) environment.dispose();
  if (scene.background === background) scene.background = null;
  if (scene.environment === environment) scene.environment = null;
  scene.fog = null;
  api._objects = null;
  api.update = () => {};
}
