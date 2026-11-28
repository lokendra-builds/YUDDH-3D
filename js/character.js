import * as THREE from 'three';
import { detailMaps } from './textures.js';

// Character looks. Joint layout (what poses drive) is the same for everyone:
// hips(y .95) > torso(+.1) > head(+.66) ; shoulders (±.26,.48) > elbow(-.3) ; legs (±.1,-.05) > knee(-.45) > ankle(-.45)
export const CHARACTERS = {
  veer: {
    skin: 0xc68a5e, hair: 0x15100d, pants: 0x1d3d91, pantsTrim: 0x0f2460, belt: 0xff8f00,
    gloves: 0xc62828, wraps: 0xf2efe6, band: 0xf5f5f5, eyes: 0x2a1a10,
    shirtless: true, giPants: true, barefoot: true, hairStyle: 'spiky', headband: true, beltTails: true, realBulk: 1.14, sweat: 0.55, muscle: 1.7, gear: { gloves: true, glove: 0xb71c1c, wrap: 0xf0ece2 },
    outfit: { pelvis: 0x1d3d91, thigh: 0x1d3d91, calf: 0x1d3d91, hand: 0xc62828 },
  },
  kaal: {
    skin: 0x8a5636, hair: 0x18181a, pants: 0x3d0b0e, pantsTrim: 0x220406, belt: 0xb71c1c,
    gloves: 0x1c1c1c, wraps: 0x3a3a3a, top: 0x141414, topTrim: 0xc9a227, boots: 0x2a1d14, eyes: 0x1a1010,
    armor: 0x8c7a56, warPaint: 0xb71c1c,
    vest: true, hairStyle: 'topknot', beard: true, shoulderArmor: false, beltTails: true, muscle: 0.7, gear: { gloves: true, glove: 0x1a1a1a, wrap: 0x333333 },
    outfit: { chest: 0x141414, belly: 0x141414, waist: 0x141414, shoulder: 0x141414, pelvis: 0x3d0b0e, thigh: 0x3d0b0e, calf: 0x2a1d14, foot: 0x2a1d14, hand: 0x1c1c1c, fingers: 0x1c1c1c },
  },
  bijli: {
    skin: 0xd9a27c, hair: 0x101826, pants: 0x14213a, pantsTrim: 0x4fc3f7, belt: 0x00acc1,
    gloves: 0x00acc1, wraps: 0xe0f7fa, top: 0x00897b, topTrim: 0x80deea, boots: 0xe0f2f1, eyes: 0x1b2a40,
    female: true, bulk: 0.86, scale: 0.97, crop: true, hairStyle: 'ponytail', beltTails: false, muscle: 0.25, gear: { gloves: true, glove: 0x00acc1, wrap: 0xe0f7fa },
    outfit: { chest: 0x00897b, belly: 0x00897b, shoulder: 0x00897b, pelvis: 0x14213a, thigh: 0x14213a, calf: 0x14213a, foot: 0xe0f2f1, hand: 0x00acc1 },
  },
  gajraj: {
    skin: 0xa86b45, hair: 0x231a14, pants: 0xe65100, pantsTrim: 0xffb300, belt: 0x8d1c1c,
    gloves: 0x5d4037, wraps: 0xd7ccc8, eyes: 0x1a0f0a, topTrim: 0xffc107, armor: 0xc9a227,
    shirtless: true, giPants: true, barefoot: true, hairStyle: 'bald', beard: true, armbands: true,
    bulk: 1.28, scale: 1.1, beltTails: true, realBulk: 1.22, sweat: 0.35, muscle: 2.3, gear: { gloves: false, glove: 0x4e342e, wrap: 0xd7ccc8 },
    outfit: { pelvis: 0xe6dcc4, thigh: 0xe6dcc4, calf: 0xe6dcc4, hand: 0x5d4037 },
  },
};

// Roster: stats + special power for each fighter.
// speed: walk multiplier, power: damage multiplier, hp: max health
export const ROSTER = {
  veer: {
    id: 'veer', avatar: 'Sports_Male_01', name: 'VEER', title: 'Agni Yoddha', look: CHARACTERS.veer, c1: '#1d3d91', c2: '#ff8f00', accent: '#ff6d00',
    special: 'agniMukka', power: 'AGNI MUKKA', desc: 'Flaming dash punch that launches the enemy.',
    hp: 100, speed: 1.0, dmg: 1.0, stats: [0.65, 0.65, 0.6],
  },
  kaal: {
    id: 'kaal', avatar: 'Male_Adult_18', name: 'KAAL', title: 'Chhaya Shikari', look: CHARACTERS.kaal, c1: '#3d0b0e', c2: '#7e57c2', accent: '#b388ff',
    special: 'chhayaVaar', power: 'CHHAYA VAAR', desc: 'Vanishes, reappears behind you — unblockable.',
    hp: 95, speed: 1.12, dmg: 0.95, stats: [0.55, 0.8, 0.5],
  },
  bijli: {
    id: 'bijli', avatar: 'Sports_Female_02', name: 'BIJLI', title: 'Toofani Rani', look: CHARACTERS.bijli, c1: '#00897b', c2: '#4fc3f7', accent: '#4fc3f7',
    special: 'vajraBaan', power: 'VAJRA BAAN', desc: 'Lightning orb from range. Sidestep to dodge it!',
    hp: 88, speed: 1.25, dmg: 0.88, stats: [0.45, 0.95, 0.38],
  },
  gajraj: {
    id: 'gajraj', avatar: 'Male_Adult_05', name: 'GAJRAJ', title: 'Parvat Pehalwan', look: CHARACTERS.gajraj, c1: '#6d4c41', c2: '#ffb300', accent: '#ffb300',
    special: 'bhookamp', power: 'BHOOKAMP', desc: 'Ground slam shockwave. Jump over it or crouch-block.',
    hp: 125, speed: 0.82, dmg: 1.22, stats: [0.95, 0.35, 0.95],
  },
};

// ---------------------------------------------------------------- helpers
const lathe = (pts, seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

// Profiles: [radius, y] from bottom to top.
const PROFILE = {
  torso: [[0, -0.03], [0.15, -0.02], [0.145, 0.1], [0.15, 0.2], [0.175, 0.3], [0.205, 0.4], [0.215, 0.46], [0.2, 0.52], [0.15, 0.565], [0.07, 0.6], [0, 0.61]],
  torsoF: [[0, -0.03], [0.155, -0.02], [0.13, 0.12], [0.125, 0.2], [0.145, 0.3], [0.17, 0.4], [0.175, 0.46], [0.165, 0.52], [0.125, 0.565], [0.06, 0.6], [0, 0.61]],
  pelvis: [[0, -0.1], [0.12, -0.09], [0.165, -0.02], [0.165, 0.06], [0.15, 0.12], [0, 0.13]],
  upperArm: [[0, -0.33], [0.042, -0.325], [0.05, -0.3], [0.058, -0.22], [0.067, -0.14], [0.068, -0.07], [0.062, -0.01], [0.04, 0.035], [0, 0.045]],
  forearm: [[0, -0.27], [0.034, -0.265], [0.038, -0.23], [0.05, -0.14], [0.057, -0.07], [0.052, -0.01], [0.032, 0.025], [0, 0.03]],
  thigh: [[0, -0.48], [0.055, -0.47], [0.068, -0.41], [0.086, -0.28], [0.098, -0.15], [0.096, -0.04], [0.07, 0.03], [0, 0.05]],
  shin: [[0, -0.45], [0.04, -0.445], [0.042, -0.39], [0.055, -0.28], [0.066, -0.17], [0.062, -0.06], [0.05, 0], [0, 0.03]],
  giThigh: [[0, -0.48], [0.09, -0.47], [0.11, -0.35], [0.12, -0.2], [0.118, -0.05], [0.09, 0.04], [0, 0.06]],
  giShin: [[0, -0.42], [0.105, -0.41], [0.098, -0.3], [0.088, -0.15], [0.085, -0.03], [0.07, 0.03], [0, 0.04]],
  neck: [[0, -0.02], [0.065, -0.01], [0.058, 0.06], [0.052, 0.12], [0, 0.13]],
  boot: [[0, -0.45], [0.072, -0.445], [0.075, -0.35], [0.075, -0.24], [0.07, -0.22], [0, -0.215]],
};

// Toon outline via inverted hull (shared material, vertex push along normal).
const OUTLINE = new THREE.MeshBasicMaterial({ color: 0x0a0605, side: THREE.BackSide });
OUTLINE.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
    'vec3 transformed = position + normal * 0.0085;');
};

// Tail ribbons (headband / belt) with lagging spring motion.
export class Tail {
  constructor(parent, mat, { x = 0, y = 0, z = 0, len = 0.3, width = 0.035, segs = 4, yaw = 0 } = {}) {
    this.anchor = new THREE.Group();
    this.anchor.position.set(x, y, z);
    this.anchor.rotation.y = yaw;
    parent.add(this.anchor);
    const segLen = len / segs;
    const geo = new THREE.BoxGeometry(width, segLen, 0.006);
    geo.translate(0, -segLen / 2, 0);
    this.joints = [];
    let p = this.anchor;
    for (let i = 0; i < segs; i++) {
      const j = new THREE.Group();
      if (i) j.position.y = -segLen;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      j.add(m); p.add(j); this.joints.push(j); p = j;
    }
    this.prev = new THREE.Vector3();
    this.world = new THREE.Vector3();
    this.angles = new Array(segs).fill(0.6);
    this.side = new Array(segs).fill(0);
    this.phase = Math.random() * 10;
  }
  update(time) {
    this.anchor.getWorldPosition(this.world);
    const v = this.world.clone().sub(this.prev);
    this.prev.copy(this.world);
    const speed = Math.min(1, v.length() * 25);
    const lift = v.y * -14;
    let lag = 0;
    for (let i = 0; i < this.joints.length; i++) {
      const flutter = Math.sin(time * 9 + this.phase + i * 1.3) * (0.08 + speed * 0.35);
      const target = 0.35 + speed * 0.9 + lift + flutter + lag;
      this.angles[i] += (target - this.angles[i]) * (0.25 - i * 0.03);
      const sTarget = Math.sin(time * 5 + this.phase + i) * (0.05 + speed * 0.2);
      this.side[i] += (sTarget - this.side[i]) * 0.2;
      this.joints[i].rotation.set(i === 0 ? this.angles[i] : (this.angles[i] - this.angles[i - 1]) * 0.6 + 0.05, 0, this.side[i]);
      lag = (this.angles[i] - target) * 0.3;
    }
  }
}

// ---------------------------------------------------------------- builder
export function buildRig(c) {
  const mats = [];
  const std = (color, rough = 0.75, metal = 0, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    mats.push(m); return m;
  };
  const D = detailMaps();
  const skinM = new THREE.MeshPhysicalMaterial({
    color: c.skin, roughness: 0.5, roughnessMap: D.skinRough, normalMap: D.skinNormal, normalScale: new THREE.Vector2(0.45, 0.45),
    clearcoat: 0.5, clearcoatRoughness: 0.3, sheen: 0.35, sheenColor: new THREE.Color(0xffc9a8),
  });
  mats.push(skinM);
  const M = {
    skin: skinM,
    hair: std(c.hair, 0.6),
    pants: std(c.pants, 0.9), trim: std(c.pantsTrim, 0.9),
    belt: std(c.belt, 0.85), gloves: std(c.gloves, 0.35, 0.05),
    wraps: std(c.wraps, 0.95), band: std(c.band ?? c.belt, 0.85),
    top: std(c.top ?? c.skin, 0.8), topTrim: std(c.topTrim ?? 0x888888, 0.35, 0.7),
    boots: std(c.boots ?? 0x222222, 0.6), armor: std(c.armor ?? 0x777777, 0.3, 0.85),
    eyeW: std(0xf4efe8, 0.3), eye: std(c.eyes, 0.2), dark: std(0x1a0d0a, 0.8),
    lip: std(new THREE.Color(c.skin).multiplyScalar(0.72).getHex(), 0.6),
    paint: std(c.warPaint ?? 0xaa0000, 0.6),
  };
  // woven fabric detail on clothes
  for (const k of ['pants', 'trim', 'belt', 'wraps', 'band', 'top']) {
    M[k].normalMap = D.clothNormal; M[k].normalScale = new THREE.Vector2(0.8, 0.8);
  }
  const ribbonM = new THREE.MeshStandardMaterial({ color: c.band ?? c.belt, roughness: 0.9, side: THREE.DoubleSide });
  const beltRibbonM = new THREE.MeshStandardMaterial({ color: c.belt, roughness: 0.9, side: THREE.DoubleSide });
  mats.push(ribbonM, beltRibbonM);

  const mesh = (geo, m, parent, pos = [0, 0, 0], scale = null, rot = null, outline = true) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(...pos);
    if (scale) o.scale.set(...scale);
    if (rot) o.rotation.set(...rot);
    o.castShadow = true; o.receiveShadow = true;
    parent.add(o);
    if (outline) { const ol = new THREE.Mesh(geo, OUTLINE); o.add(ol); }
    return o;
  };
  const group = (parent, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g;
  };
  const sph = (r, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
  const tails = [];

  const root = new THREE.Group();
  root.scale.setScalar(c.scale ?? 1);
  const B = c.bulk ?? 1;                 // limb thickness
  const Bt = 1 + (B - 1) * 0.85;         // torso width
  const LB = [B, 1, B];
  const shoulderX = 0.26 * (c.female ? 0.88 : 1) * Bt;

  // ---------------- pelvis / belt
  const hips = group(root, 0, 0.95, 0);
  mesh(lathe(PROFILE.pelvis), M.pants, hips, [0, 0, 0], [Bt * (c.female ? 1.08 : 1), 1, 0.72 * Bt]);
  mesh(new THREE.TorusGeometry(0.158, 0.03, 8, 24), M.belt, hips, [0, 0.1, 0], [Bt, 0.72 * Bt, 1], [Math.PI / 2, 0, 0]);
  mesh(sph(0.04, 10, 8), M.belt, hips, [0.05, 0.1, 0.115 * Bt], [1.2, 0.9, 0.7]); // knot
  if (c.armbands || c.vest) { // metal buckle
    mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.018, 16), M.armor, hips, [0, 0.1, 0.118 * Bt], null, [Math.PI / 2, 0, 0], false);
  }
  if (c.beltTails) {
    tails.push(new Tail(hips, beltRibbonM, { x: 0.035, y: 0.09, z: 0.12, len: 0.26, width: 0.04, segs: 3, yaw: 0.15 }));
    tails.push(new Tail(hips, beltRibbonM, { x: 0.07, y: 0.09, z: 0.11, len: 0.22, width: 0.04, segs: 3, yaw: 0.35 }));
  }

  // ---------------- torso
  const torso = group(hips, 0, 0.1, 0);
  const torsoMat = c.vest ? M.top : M.skin;
  const torsoGeo = lathe(c.female ? PROFILE.torsoF : PROFILE.torso, 18);
  const torsoScale = [Bt, 1, 0.64 * Bt];
  mesh(torsoGeo, torsoMat, torso, [0, 0, 0], torsoScale);
  if (c.crop) {
    const band = PROFILE.torsoF.filter(([, y]) => y >= 0.28 && y <= 0.57).map(([r, y]) => [r * 1.06, y]);
    mesh(lathe([[0, 0.28], ...band, [0, 0.57]], 18), M.top, torso, [0, 0, 0], torsoScale);
    for (const s of [1, -1]) mesh(sph(0.075), M.top, torso, [0.07 * s, 0.42, 0.06], [0.95, 0.85, 0.75], null, false);
    mesh(new THREE.TorusGeometry(0.158, 0.01, 6, 24), M.topTrim, torso, [0, 0.29, 0], [Bt, 0.64 * Bt, 1], [Math.PI / 2, 0, 0], false);
  }
  if (c.shirtless) {
    // pecs, abs, traps
    for (const s of [1, -1]) mesh(sph(0.1), M.skin, torso, [0.088 * s * Bt, 0.425, 0.085 * Bt], [1.0 * Bt, 0.7 * Bt, 0.55 * Bt], [0, 0, 0.18 * s], false);
    for (let r = 0; r < 3; r++) for (const s of [1, -1]) {
      mesh(sph(0.034, 10, 8), M.skin, torso, [0.036 * s * Bt, 0.31 - r * 0.07, (0.092 - r * 0.004) * Bt], [1.05 * Bt, 0.85, 0.55], null, false);
    }
    mesh(sph(0.1), M.skin, torso, [0, 0.53, -0.03], [1.65 * Bt, 0.5 * Bt, 0.8 * Bt], null, false);
    for (const s of [1, -1]) mesh(sph(0.08), M.skin, torso, [0.13 * s * Bt, 0.33, -0.04], [0.75 * Bt, 1.3, 0.7 * Bt], null, false); // lats
    for (const s of [1, -1]) {
      for (let k = 0; k < 3; k++) // serratus
        mesh(sph(0.026, 8, 6), M.skin, torso, [(0.125 - k * 0.006) * s * Bt, 0.4 - k * 0.045, 0.045 * Bt], [0.7, 0.55, 1], [0, 0, 0.5 * s], false);
      mesh(sph(0.05, 10, 8), M.skin, torso, [0.11 * s * Bt, 0.12, 0.03 * Bt], [0.75, 1.4, 0.9], [0, 0, -0.25 * s], false); // obliques
      mesh(sph(0.06, 10, 8), M.skin, torso, [0.075 * s * Bt, 0.45, -0.075 * Bt], [1.0, 1.1, 0.5], null, false); // upper back
    }
    mesh(new THREE.BoxGeometry(0.006, 0.22, 0.01), M.lip, torso, [0, 0.235, 0.098 * Bt], null, [0.12, 0, 0], false); // linea alba
  }
  if (c.vest) {
    // high collar + gold trim + open chest V showing skin
    mesh(new THREE.CylinderGeometry(0.1, 0.115, 0.08, 18, 1, true), M.top, torso, [0, 0.58, 0], [1, 1, 0.9]);
    mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 20), M.topTrim, torso, [0, 0.62, 0], [1, 0.9, 1], [Math.PI / 2, 0, 0], false);
    mesh(new THREE.BoxGeometry(0.07, 0.24, 0.02), M.skin, torso, [0, 0.43, 0.128], [1, 1, 1], [0.12, 0, 0], false);
    for (const s of [1, -1]) mesh(new THREE.BoxGeometry(0.014, 0.27, 0.02), M.topTrim, torso, [0.04 * s, 0.42, 0.13], null, [0.12, 0, 0.14 * s], false);
    mesh(new THREE.TorusGeometry(0.155, 0.012, 6, 24), M.topTrim, torso, [0, 0.0, 0], [1, 0.66, 1], [Math.PI / 2, 0, 0], false);
    // sash
    mesh(new THREE.TorusGeometry(0.15, 0.035, 8, 24), M.belt, torso, [0, 0.02, 0], [1, 0.68, 1], [Math.PI / 2, 0, 0.05]);
  }
  mesh(lathe(PROFILE.neck, 12), M.skin, torso, [0, 0.55, 0.005], [Math.max(1, Bt * 1.1), 1, 0.95 * Math.max(1, Bt * 1.1)]);

  // ---------------- head
  const head = group(torso, 0, 0.66, 0);
  mesh(sph(0.112, 20, 16), M.skin, head, [0, 0.125, -0.005], [0.92, 1.06, 1.02]);           // cranium
  mesh(sph(0.085, 16, 12), M.skin, head, [0, 0.065, 0.03], [1.02, 0.85, 1.0]);             // jaw
  mesh(sph(0.03, 10, 8), M.skin, head, [0, 0.03, 0.085], [1.1, 0.8, 0.8], null, false);      // chin
  mesh(new THREE.ConeGeometry(0.018, 0.05, 6), M.skin, head, [0, 0.115, 0.113], null, [Math.PI / 2 + 0.35, 0, 0], false); // nose
  for (const s of [1, -1]) {
    mesh(sph(0.026, 8, 6), M.skin, head, [0.104 * s, 0.115, -0.005], [0.45, 1, 0.8]);    // ears
    mesh(sph(0.017, 10, 8), M.eyeW, head, [0.038 * s, 0.138, 0.094], [1.2, 0.75, 0.6], null, false);
    mesh(sph(0.0095, 8, 6), M.eye, head, [0.038 * s, 0.138, 0.103], null, null, false);
    mesh(new THREE.BoxGeometry(0.042, 0.009, 0.012), M.hair, head, [0.04 * s, 0.162, 0.101], null, [0, 0, -0.22 * s], false); // brows (angry)
    if (c.warPaint) for (let k = 0; k < 2; k++) mesh(new THREE.BoxGeometry(0.035, 0.007, 0.01), M.paint, head, [0.058 * s, 0.112 - k * 0.016, 0.092 - k * 0.002], null, [0, 0.35 * s, 0.25 * s], false);
  }
  mesh(new THREE.BoxGeometry(0.04, 0.007, 0.01), M.lip, head, [0, 0.067, 0.108], null, null, false); // mouth

  if (c.hairStyle === 'spiky') {
    mesh(new THREE.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), M.hair, head, [0, 0.14, -0.016], [0.97, 1.05, 1.04]);
    const spikes = [[0, 0.25, 0.05, -0.5, 0], [0.05, 0.24, 0.02, -0.3, -0.4], [-0.05, 0.24, 0.02, -0.3, 0.4],
      [0, 0.24, -0.04, 0.4, 0], [0.07, 0.2, -0.05, 0.6, -0.7], [-0.07, 0.2, -0.05, 0.6, 0.7], [0, 0.19, -0.1, 1.1, 0],
      [0.09, 0.17, 0.02, 0, -1.1], [-0.09, 0.17, 0.02, 0, 1.1]];
    for (const [x, y, z, rx, rz] of spikes) mesh(new THREE.ConeGeometry(0.035, 0.1, 6), M.hair, head, [x, y, z], null, [rx, 0, rz], false);
  } else if (c.hairStyle === 'topknot') {
    mesh(sph(0.116, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hair, head, [0, 0.13, -0.01], [0.95, 1.0, 1.04]);
    mesh(new THREE.BoxGeometry(0.05, 0.03, 0.22), M.hair, head, [0, 0.235, -0.01], null, null, false); // mohawk ridge
    mesh(sph(0.045, 12, 10), M.hair, head, [0, 0.25, -0.08]);   // knot
    mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 14), M.topTrim, head, [0, 0.235, -0.08], null, [1.2, 0, 0], false);
  }
  if (c.hairStyle === 'ponytail') {
    mesh(new THREE.SphereGeometry(0.118, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), M.hair, head, [0, 0.135, -0.018], [0.98, 1.1, 1.06]);
    for (let i = -2; i <= 2; i++) mesh(sph(0.03, 8, 6), M.hair, head, [i * 0.032, 0.2 - Math.abs(i) * 0.012, 0.085 - Math.abs(i) * 0.012], [1, 1.3, 0.6], [0, 0, i * 0.3], false); // bangs
    for (const s of [1, -1]) mesh(sph(0.04, 8, 6), M.hair, head, [0.085 * s, 0.11, 0.03], [0.6, 1.6, 0.8], null, false); // side locks
    mesh(sph(0.035, 10, 8), M.hair, head, [0, 0.22, -0.11]);
    const hairRibbon = new THREE.MeshStandardMaterial({ color: c.hair, roughness: 0.6, side: THREE.DoubleSide });
    mats.push(hairRibbon);
    tails.push(new Tail(head, hairRibbon, { x: 0, y: 0.22, z: -0.13, len: 0.5, width: 0.075, segs: 5, yaw: 0 }));
    mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 12), M.topTrim, head, [0, 0.215, -0.13], null, [1.2, 0, 0], false);
  } else if (c.hairStyle === 'bald') {
    mesh(sph(0.114, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.32), M.hair, head, [0, 0.13, -0.012], [0.93, 1.0, 1.03], null, false); // stubble cap
  }
  if (c.beard) {
    mesh(sph(0.07, 14, 10), M.hair, head, [0, 0.035, 0.04], [1.08, 0.7, 0.95]);
    mesh(new THREE.BoxGeometry(0.06, 0.012, 0.012), M.hair, head, [0, 0.08, 0.108], null, null, false); // moustache
  }
  if (c.headband) {
    mesh(new THREE.TorusGeometry(0.113, 0.015, 6, 24), M.band, head, [0, 0.175, 0], [1, 1.04, 1], [Math.PI / 2 - 0.2, 0, 0]);
    tails.push(new Tail(head, ribbonM, { x: 0.02, y: 0.19, z: -0.11, len: 0.42, width: 0.03, segs: 5, yaw: 0.2 }));
    tails.push(new Tail(head, ribbonM, { x: -0.02, y: 0.19, z: -0.11, len: 0.36, width: 0.03, segs: 5, yaw: -0.25 }));
  }

  // ---------------- arms
  const arm = side => {
    const sh = group(torso, shoulderX * side, 0.48, 0);
    mesh(sph(0.078), M.skin, sh, [0.01 * side, -0.01, 0], [1.05 * B, B, 0.95 * B]); // deltoid
    mesh(lathe(PROFILE.upperArm), M.skin, sh, [0, 0, 0], LB);
    mesh(sph(0.045, 10, 8), M.skin, sh, [0, -0.14, 0.035 * B], [B, 1.5, 0.8 * B], null, false); // bicep
    mesh(sph(0.045, 10, 8), M.skin, sh, [0, -0.13, -0.035 * B], [B * 1.05, 1.6, 0.85 * B], null, false); // triceps
    if (c.armbands) {
      mesh(new THREE.TorusGeometry(0.066 * B, 0.014, 6, 16), M.armor, sh, [0, -0.1, 0], null, [Math.PI / 2, 0, 0], false);
    }
    if (c.shoulderArmor && side === 1) {
      mesh(new THREE.SphereGeometry(0.088, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.armor, sh, [0.015, 0.0, 0], [1.0, 0.7, 1.0], [0, 0, -0.35]);
      mesh(new THREE.TorusGeometry(0.087, 0.009, 6, 20), M.topTrim, sh, [0.015, 0.0, 0], [1.0, 1.0, 0.9], [Math.PI / 2, 0.35, 0], false);
      for (let i = 0; i < 3; i++) mesh(new THREE.ConeGeometry(0.015, 0.05, 6), M.topTrim, sh, [0.04, 0.07 - i * 0.02, -0.04 + i * 0.04], null, [0, 0, -0.5], false);
    }
    const el = group(sh, 0, -0.3, 0);
    mesh(lathe(PROFILE.forearm), M.skin, el, [0, 0, 0], LB);
    mesh(sph(0.05, 10, 8), M.skin, el, [0, 0, 0], [B, B, B], null, false); // elbow joint
    mesh(sph(0.04, 10, 8), M.skin, el, [0.025 * side * B, -0.07, 0.01], [B, 1.7, B], null, false); // forearm flexor bulge
    mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.11, 12), M.wraps, el, [0, -0.2, 0], LB, null, false); // wrist wraps
    // fist: knuckle block + thumb
    const fist = group(el, 0, -0.3, 0.005);
    fist.scale.setScalar(0.85 + B * 0.15);
    // vertical fist: palm faces the body midline (-X*side), back of hand outward.
    mesh(sph(0.055, 14, 10), M.skin, fist, [-0.008 * side, -0.005, 0], [0.9, 1.05, 1.0]);
    mesh(sph(0.058, 14, 10), M.gloves, fist, [0.012 * side, -0.012, 0], [0.8, 1.08, 1.0]); // glove back
    mesh(new THREE.CapsuleGeometry(0.03, 0.05, 4, 10), M.gloves, fist, [0.004 * side, -0.058, 0], null, [Math.PI / 2, 0, 0]); // knuckle pad
    const fingerGeo = new THREE.CapsuleGeometry(0.0145, 0.026, 3, 8);
    for (let k = 0; k < 4; k++) {
      mesh(fingerGeo, M.skin, fist, [-0.03 * side, -0.056 + Math.abs(k - 1.5) * 0.005, -0.03 + k * 0.02], null, [0, 0, Math.PI / 2 + 0.35 * side], false);
    }
    mesh(new THREE.CapsuleGeometry(0.015, 0.035, 3, 8), M.skin, fist, [-0.02 * side, -0.03, 0.045], null, [0.6, 0, 0], false); // thumb
    return [sh, el, fist];
  };
  const [lSh, lEl, lFist] = arm(1);
  const [rSh, rEl, rFist] = arm(-1);

  // ---------------- legs
  const leg = side => {
    const hp = group(hips, 0.1 * side, -0.05, 0);
    if (c.giPants) {
      mesh(lathe(PROFILE.giThigh), M.pants, hp, [0, 0, 0], [B, 1, 0.95 * B]);
    } else {
      mesh(lathe(PROFILE.thigh), M.pants, hp, [0, 0, 0], LB);
      mesh(sph(0.06, 10, 8), M.pants, hp, [0, -0.25, 0.04], [1, 2, 0.8], null, false); // quad
    }
    const kn = group(hp, 0, -0.45, 0);
    mesh(sph(0.07, 10, 8), M.pants, kn, [0, 0, 0.01], LB);
    if (c.giPants) {
      mesh(lathe(PROFILE.giShin), M.pants, kn, [0, 0, 0], LB);
      mesh(new THREE.TorusGeometry(0.098, 0.012, 6, 18), M.trim, kn, [0, -0.405, 0], [B, B, 1], [Math.PI / 2, 0, 0], false);
      mesh(lathe(PROFILE.shin), M.skin, kn, [0, 0, 0], LB, null, false); // ankle peeks out
    } else {
      mesh(lathe(PROFILE.shin), M.pants, kn, [0, 0, 0], LB);
      mesh(sph(0.05, 10, 8), M.pants, kn, [0, -0.15, -0.03], [1, 2, 1], null, false); // calf
    }
    if (c.barefoot) {
      mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.06, 12), M.wraps, kn, [0, -0.4, 0], LB, null, false);
      mesh(sph(0.06, 12, 8), M.skin, kn, [0, -0.455, 0.045], [0.85 * B, 0.55, 1.9]); // foot
    } else {
      mesh(lathe(PROFILE.boot), M.boots, kn, [0, 0, 0], LB);
      mesh(new THREE.BoxGeometry(0.11, 0.07, 0.24), M.boots, kn, [0, -0.455, 0.05]);
      mesh(new THREE.TorusGeometry(0.075, 0.008, 6, 16), M.topTrim, kn, [0, -0.225, 0], null, [Math.PI / 2, 0, 0], false);
    }
    return [hp, kn];
  };
  const [lHip, lKnee] = leg(1);
  const [rHip, rKnee] = leg(-1);

  return { root, hips, torso, head, lSh, lEl, rSh, rEl, lHip, lKnee, rHip, rKnee, lFist, rFist, tails, mats };
}
