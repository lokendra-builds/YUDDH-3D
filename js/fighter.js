import * as THREE from 'three';
import { MOVES } from './moves.js';
import { buildRig } from './character.js';
import { Body, modelsReady } from './model.js';
import { RealSkin, hasAvatar } from './realistic.js';
import { MOCAP_INFO } from './mocap.js';
import { disposeGarments } from './garments.js';

export const DT = 1 / 60;
const GRAVITY = 26;
const L1 = 0.45; // thigh
const L2 = 0.45; // shin
const BODY_RADIUS = 0.38;

export const NO_INPUT = Object.freeze({
  fwd: false, back: false, up: false, down: false, side: 0, block: false, punch: false, kick: false, special: false,
});

// ---------------------------------------------------------------------------
// Poses. Model faces +Z, its left side is +X.
// Negative shoulder/hip X rotation swings a limb forward; negative elbow X bends
// the forearm up; positive knee X bends the shin back.
// hy = hip height (null = auto-ground from leg angles)
// ---------------------------------------------------------------------------
const KEYS = ['hy', 'hrx', 'hry', 'hrz', 'tx', 'ty', 'tz', 'nx', 'ny',
  'lsx', 'lsz', 'lex', 'rsx', 'rsz', 'rex', 'llx', 'llz', 'lkx', 'rlx', 'rlz', 'rkx'];

const ZERO = Object.fromEntries(KEYS.map(k => [k, 0]));
ZERO.hy = null;

const GUARD = {
  ...ZERO, hry: -0.25, tx: 0.12, ty: -0.2, nx: 0.05, ny: 0.4,
  lsx: -0.65, lsz: -0.25, lex: -1.9, rsx: -0.4, rsz: 0.3, rex: -2.3,
  llx: -0.25, llz: 0.06, lkx: 0.3, rlx: 0.22, rlz: -0.06, rkx: 0.4,
};
const BLOCK_ARMS = { lsx: -1.05, lsz: -0.45, lex: -2.3, rsx: -1.05, rsz: 0.45, rex: -2.3, nx: 0.25 };
const CROUCH = {
  ...GUARD, tx: 0.4, llx: -1.25, lkx: 2.3, rlx: -0.25, rkx: 2.1, rlz: -0.1,
};

const POSES = {
  guard: GUARD,
  block: { ...GUARD, ...BLOCK_ARMS, tx: 0.2 },
  crouch: CROUCH,
  crouchBlock: { ...CROUCH, ...BLOCK_ARMS, tx: 0.5 },
  jab: { ...GUARD, ty: -0.6, lsx: -1.55, lsz: -0.1, lex: -0.08, ny: 0.6 },
  cross: { ...GUARD, ty: 0.45, hry: 0.1, rsx: -1.55, rsz: 0.12, rex: -0.08, ny: -0.3, lex: -2.2, rlx: 0.45 },
  uppercut: { ...GUARD, ty: 0.35, tx: -0.15, rsx: -2.5, rsz: 0.1, rex: -0.9, llx: -0.15, lkx: 0.1, rlx: 0.15, rkx: 0.2, ny: -0.2 },
  frontKick: { ...GUARD, tx: -0.3, ty: 0.15, rlx: -1.6, rkx: 0.1, rlz: 0, llx: 0.05, lkx: 0.15 },
  highKick: { ...GUARD, hry: -1.35, tz: 0.55, llx: -0.25, llz: 1.75, lkx: 0.1, rlx: 0.05, rkx: 0.1, ny: 1.2, lsz: 0.3 },
  spinKick: { ...GUARD, hry: 1.4, tz: -0.5, rlx: -0.25, rlz: -1.55, rkx: 0.05, llx: 0.05, lkx: 0.1, ny: -1.2, rsz: -0.3 },
  lowPunch: { ...CROUCH, tx: 0.55, lsx: -1.15, lsz: -0.1, lex: -0.1, ty: -0.5 },
  sweep: { ...CROUCH, hy: 0.42, tx: 0.6, hry: 0.5, llx: -1.1, lkx: 2.2, rlx: -1.35, rlz: -0.6, rkx: 0.05, lsx: -0.6, lex: -0.6, rsx: -0.2 },
  jump: { ...GUARD, hy: 0.98, llx: -0.9, lkx: 1.6, rlx: -0.4, rkx: 1.5 },
  jumpKick: { ...GUARD, hy: 0.98, tx: -0.25, rlx: -1.5, rkx: 0.1, llx: -0.7, lkx: 1.9 },
  hit: { ...GUARD, tx: -0.35, nx: -0.45, lsx: -0.4, lex: -1.2, rsx: -0.3, rex: -1.4, llx: -0.2, rlx: 0.45 },
  air: { ...GUARD, hy: 0.95, hrx: -0.7, tx: -0.4, nx: -0.4, lsx: -0.8, lsz: 1.1, lex: -0.4, rsx: -0.8, rsz: -1.1, rex: -0.4, llx: -0.5, lkx: 0.9, rlx: -0.2, rkx: 0.6 },
  down: { ...ZERO, hy: 0.2, hrx: -1.5, nx: 0.2, lsx: -0.3, lsz: 1.3, lex: -0.4, rsx: -0.2, rsz: -1.2, rex: -0.3, llx: -0.1, llz: 0.15, lkx: 0.2, rlx: 0.15, rlz: -0.15, rkx: 0.4 },
  agni: { ...GUARD, tx: 0.35, ty: 0.55, hry: 0.15, rsx: -1.6, rsz: 0.1, rex: -0.05, lsx: -0.3, lsz: 0.4, lex: -1.0,
    llx: -0.9, lkx: 0.9, rlx: 0.75, rkx: 0.15, ny: -0.4, nx: -0.2 },
  vajra: { ...GUARD, ty: 0.1, hry: 0, tx: 0.1, lsx: -1.5, lsz: -0.25, lex: -0.15, rsx: -1.5, rsz: 0.25, rex: -0.15,
    llx: -0.55, lkx: 0.6, rlx: 0.55, rkx: 0.3, ny: 0 },
  slam: { ...CROUCH, hy: 0.55, tx: 1.0, ty: 0, hry: 0, lsx: -1.0, lsz: -0.3, lex: -0.25, rsx: -1.0, rsz: 0.3, rex: -0.25,
    llx: -1.3, lkx: 1.9, llz: 0.25, rlx: -1.3, rkx: 1.9, rlz: -0.25, nx: -0.5, ny: 0 },
  chhaya: { ...GUARD, hry: 1.4, tz: -0.5, rlx: -0.25, rlz: -1.7, rkx: 0.05, llx: 0.05, lkx: 0.1, ny: -1.2, rsz: -0.4, lsz: 0.6 },
  win: { ...GUARD, ty: 0, hry: 0, tx: -0.05, rsx: -2.95, rsz: 0.15, rex: -0.25, lsx: -0.2, lsz: 0.25, lex: -0.6, llx: -0.1, lkx: 0.05, rlx: 0.1, rkx: 0.05, nx: -0.2, ny: 0 },
};

function legDrop(hx, kx, hz) {
  return (L1 * Math.cos(hx) + L2 * Math.cos(hx + kx)) * Math.cos(hz);
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * t;
}

// the ANIM entry actually used for a move on this body (mocap kick, or its procedural fallback)
function animSpec(b, id) {
  const sp = ANIM[id];
  return sp?.mocap && !b.actions[sp.mocap] ? sp.fb : sp;
}

// ---------------------------------------------------------------------------
// how each move is shown on the skinned model
// clip: motion clip whose time follows the move's frame data (startup -> impact fraction)
// proc: procedural arm/torso key poses on top of the guard stance (see PROC below)
// kick: procedural leg kick (Body.applyKick), yaw = hip turn
// mocap: motion-captured kick clip (js/mocap.js), side = kicking leg, spin = extra body turns during the
//        chamber (spinning back kick); fb = procedural fallback when the mocap clip isn't loaded
const ANIM = {
  jab: { clip: 'Punch_Jab', impact: 0.28 },
  cross: { clip: 'Punch_Cross', impact: 0.27 },
  // keys: [move frame, mocap source frame (120 fps)] - piecewise-linear timeline through the clip;
  // outAt: [move frame, frames] crossfade back to the stance (default: over the last 55% of recovery)
  uppercut: { mocap: 'MC_Uppercut', keys: [[0, 1293], [11, 1321], [15, 1331], [39, 1369]], fb: { proc: 'uppercut' } }, // CMU 13_17
  // runLegs: the dash runs on the sprint cycle's legs, its phase driven by the distance actually covered
  // (stance feet move back exactly at ground speed: no skating), the oi-zuki upper body on top; from
  // frame `out` the legs blend into the clip's lunge stance with the planting IK on
  agniMukka: { mocap: 'MC_Oizuki', runLegs: { clip: 'Sprint_Loop', speed: 8.1, phase: 0.08, out: 18, len: 8 }, keys: [[0, 261], [14, 305], [22, 317], [48, 351]], // CMU 135_09 oi-zuki
    fb: { upper: 'guardUp', clip: 'Punch_Cross', impact: 0.27, run: true } }, // dash: run legs under the cross
  chhayaVaar: { mocap: 'MC_Hook', keys: [[0, 2833], [13, 2831], [22, 2859], [27, 2871], [49, 2905]], fb: { proc: 'hook' } }, // CMU 14_01
  vajraBaan: { mocap: 'MC_OverheadThrow', keys: [[0, 2470], [9, 2540], [13, 2575], [17, 2622], [24, 2640], [41, 2700]], fb: { proc: 'blast' } }, // CMU 15_12 overhead throw, released at move frame 17 (orb spawn)
  throw: { proc: 'throw' }, // hand-keyed (no suitable CMU throw); defender driven by THROWN
  bhookamp: { mocap: 'MC_JumpSlam', proc: 'pound', keys: [[0, 697], [11, 727], [22, 757], [26, 775], [54, 865]], outAt: [44, 10], // CMU 86_01
    fb: { clip: 'NinjaJump_Land', proc: 'slam' } },
  lowPunch: { layers: { crouchLegs: null, jabUp: 0.28 } },
  kick: { mocap: 'MC_FrontKick', side: 'r', fb: { kick: 'front', side: 'r' } }, // mae geri
  highKick: { mocap: 'MC_Roundhouse', side: 'r', fb: { kick: 'side', side: 'l', yaw: -1.3 } }, // mawashi geri
  spinKick: { mocap: 'MC_SideKick', side: 'r', spin: -1, fb: { kick: 'side', side: 'r', yaw: 1.3 } }, // spinning yoko geri
  sweep: { mocap: 'MC_Sweep', side: 'r', out: 'crouch', keys: [[0, 773], [14, 805], [19, 815], [43, 841]], // CMU 85_04
    fb: { layers: { crouchLegs: null, guardUp: 'hold' }, kick: 'sweep', side: 'r', yaw: 0.6 } },
  jumpKick: { mocap: 'MC_JumpKick', side: 'r', keys: [[0, 229], [5, 241], [15, 247], [28, 265]], outAt: [18, 12], // CMU 75_16
    fb: { kick: 'air', side: 'r' } },
};

// Procedural key poses. Arm directions are [forward, up, outward] in the fighter's body frame
// (outward = away from the body's centre line on that arm's side); ua = shoulder->elbow, fa = elbow->hand.
// twist rotates the torso about the vertical (+ brings the right shoulder forward), lean tips it forward.
const PROC = {
  uppercut: {
    a: { arms: [{ sd: 'r', ua: [0.2, -0.95, 0.15], fa: [0.9, 0.15, -0.1] }], twist: -0.35, lean: 0.2, crouch: 0.65 },
    b: { arms: [{ sd: 'r', ua: [0.95, 0.02, -0.12], fa: [0.5, 0.87, -0.1] }], twist: 0.6, lean: 0.06, crouch: 0 },
  },
  hook: {
    a: { arms: [{ sd: 'r', ua: [-0.5, 0.0, 0.88], fa: [0.3, 0.3, 0.6] }], twist: -0.7, lean: -0.05, crouch: 0.25 },
    b: { arms: [{ sd: 'r', ua: [0.75, 0.1, 0.6], fa: [0.4, 0.0, -0.95] }], twist: 0.85, lean: 0.12, crouch: 0.1 },
  },
  blast: {
    a: { arms: [{ sd: 'r', ua: [-0.6, -0.8, 0.25], fa: [0.5, -0.2, -0.6] }, { sd: 'l', ua: [0.2, -0.85, -0.55], fa: [-0.5, -0.1, -0.8] }],
      twist: -0.65, lean: 0.05, crouch: 0.35 },
    b: { arms: [{ sd: 'r', ua: [1, -0.05, -0.15], fa: [1, 0.02, -0.06] }, { sd: 'l', ua: [1, -0.05, -0.15], fa: [1, 0.02, -0.06] }],
      twist: 0, lean: 0.12, crouch: 0.1 },
  },
  slam: { // arms raised overhead while hopping; the clip does the slam itself
    a: { arms: [{ sd: 'r', ua: [0.2, 0.95, 0.3], fa: [0.15, 1, -0.15] }, { sd: 'l', ua: [0.2, 0.95, 0.3], fa: [0.15, 1, -0.15] }], twist: 0, lean: -0.12, crouch: 0 },
  },
  pound: { // bhookamp over the mocap jump: both fists raised overhead in the air, hammered into the floor on landing
    a: { arms: [{ sd: 'r', ua: [0.25, 0.95, 0.2], fa: [0.1, 1, -0.35] }, { sd: 'l', ua: [0.25, 0.95, 0.2], fa: [0.1, 1, -0.35] }], twist: 0, lean: -0.1, crouch: 0 },
    b: { arms: [{ sd: 'r', ua: [0.55, -0.82, 0.12], fa: [0.35, -0.93, -0.12] }, { sd: 'l', ua: [0.55, -0.82, 0.12], fa: [0.35, -0.93, -0.12] }], twist: 0, lean: 0.45, crouch: 0 },
  },
  throw: { // shoulder throw: a = reach for the collar, b = back turned in, pulling the opponent over the
    // right shoulder (hips low, bent forward), c = driving them down into the floor in front
    a: { arms: [{ sd: 'r', ua: [0.85, -0.15, 0.3], fa: [0.9, 0.25, -0.4] }, { sd: 'l', ua: [0.85, -0.15, 0.3], fa: [0.9, 0.25, -0.4] }],
      twist: 0.1, lean: 0.12, crouch: 0.2 },
    b: { arms: [{ sd: 'r', ua: [0.35, 0.7, 0.35], fa: [-0.45, 0.65, -0.55] }, { sd: 'l', ua: [0.75, -0.35, 0.2], fa: [0.55, 0.15, -0.75] }],
      twist: -0.25, lean: 0.55, crouch: 0.65 },
    c: { arms: [{ sd: 'r', ua: [0.75, -0.6, 0.1], fa: [0.6, -0.8, -0.1] }, { sd: 'l', ua: [0.7, -0.6, 0.25], fa: [0.5, -0.85, -0.2] }],
      twist: 0.1, lean: 0.75, crouch: 0.8 },
  },
};
// thrown defender: body-centre path in the thrower's frame (z = thrower's original forward, y = up)
// and forward pitch of the body (deg; the knock-down clip adds its own fall, 360 = upright again so the
// hand-off to the lying 'down' pose is seamless). [frame, z, y, pitch]
const THROWN = [[0, null, 0.9, 0], [8, 0.6, 0.95, 4], [20, 0.1, 1.55, 100], [28, -0.55, 1.6, 200], [33, -1.05, 1.2, 300], [36, -1.2, 0.9, 360]];
// additive body drive per attack: side = striking hand (+1 right, -1 left, 0 none); tw = shoulder/hip
// rotation, lean = torso pitch into the strike, fwd = weight transfer (m), sink = drop into the stance (m)
const ATK = {
  jab: { side: -1, tw: 0.2, lean: 0.06, fwd: 0.05 },
  cross: { side: 1, tw: 0.32, lean: 0.08, fwd: 0.07 },
  uppercut: { side: 1, tw: 0.15, lean: -0.04, fwd: 0.04, sink: 0.04, heavy: 1.3 },
  lowPunch: { side: -1, tw: 0.15, lean: 0.05, fwd: 0.04 },
  agniMukka: { side: 1, tw: 0.3, lean: 0.07, fwd: 0.06, heavy: 1.6 },
  chhayaVaar: { side: 1, tw: 0.12, lean: 0.04, fwd: 0.02, heavy: 1.3 },
  vajraBaan: { side: 0, tw: 0, lean: 0.08, fwd: 0.06, sink: 0.03, heavy: 1.5 },
  bhookamp: { side: 0, tw: 0, lean: 0.06, fwd: 0, heavy: 1.6 },
  kick: { side: 0, tw: 0, lean: 0, fwd: 0 }, // mocap kicks carry their own body motion
  highKick: { side: 0, tw: 0, lean: 0, fwd: 0 },
  spinKick: { side: 0, tw: 0, lean: 0, fwd: 0, heavy: 1.3 },
  sweep: { side: 0, tw: 0, lean: 0.04, fwd: 0, sink: 0.02 },
};
const SPRINGS = ['hp', 'hy', 'tp', 'ty', 'tr', 'kb', 'pb', 'land'];
const smooth = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
function mixPose(A, B, t) {
  if (!B || t <= 0) return A;
  const l = (x, y) => x + (y - x) * t;
  return {
    arms: A.arms.map((a, i) => ({ sd: a.sd, ua: a.ua.map((v, j) => l(v, B.arms[i].ua[j])), fa: a.fa.map((v, j) => l(v, B.arms[i].fa[j])) })),
    twist: l(A.twist, B.twist), lean: l(A.lean, B.lean), crouch: l(A.crouch, B.crouch),
  };
}
// pose + strength for a procedural move at move frame mf
function procPose(kind, m, mf, f = null) {
  const K = PROC[kind], S = m.startup, A = m.active, R = m.recovery;
  const fall = (delay, len) => 1 - smooth((mf - S - A - delay) / (R * len));
  if (kind === 'uppercut') {
    const d = mf / S;
    return { P: mixPose(K.a, K.b, smooth((d - 0.4) / 0.6)), k: Math.min(smooth(d / 0.35), fall(0, 0.75)) };
  }
  if (kind === 'hook') { // KAAL is invisible frames 7..13, reappears winding up, strikes at the end of startup
    const d = (mf - 13) / (S - 13);
    return { P: mixPose(K.a, K.b, smooth((d - 0.35) / 0.65)), k: Math.min(mf >= 13 ? smooth(d / 0.25) : 0, fall(0, 0.7)) };
  }
  if (kind === 'blast') {
    const d = mf / S;
    return { P: mixPose(K.a, K.b, smooth((d - 0.68) / 0.32)), k: Math.min(smooth(d / 0.4), fall(4, 0.7)) };
  }
  if (kind === 'slam') return { P: K.a, k: Math.min(smooth(mf / 8), 1 - smooth((mf - 15) / 6)) };
  if (kind === 'pound') { // landing at the end of startup (S), fists in the floor through active
    return { P: mixPose(K.a, K.b, smooth((mf - S + 7) / 7)), k: Math.min(smooth(mf / 9), 1 - smooth((mf - S - A - 4) / (R * 0.5))) };
  }
  if (kind === 'throw') {
    const T = f?.thr;
    if (!T) return { P: K.a, k: Math.min(smooth(mf / (S * 0.7)), fall(0, 0.6)) }; // whiffed grab
    const t = T.t;
    const P = t < 26 ? mixPose(K.a, K.b, smooth((t - 9) / 11)) : mixPose(K.b, K.c, smooth((t - 26) / 8));
    return { P, k: 1 - smooth((t - 44) / 15) };
  }
  return null;
}

export class Fighter {
  constructor(scene, def) {
    this.def = def;
    this.name = def.name;
    this.maxHp = def.hp ?? 100;
    this.speed = def.speed ?? 1;
    this.dmgMul = def.dmg ?? 1;
    this.meter = 0;
    this.scene = scene;
    if (modelsReady()) {
      this.body = new Body(def);
      this.body.setBulk(def.look.bulk > 1 ? def.look.bulk : 1);
      this.rig = { root: this.body.root, mats: this.body.mats, tails: this.body.tails };
      if (def.avatar && hasAvatar(def.avatar)) {
        try {
          this.skin = new RealSkin(this.body, def.avatar, def.look);
          this.skin.fighter = this;
          this.rig.mats = this.skin.mats;
          this.rig.tails = [];
        } catch (e) { console.warn('avatar skin failed', def.avatar, e); }
      }
    } else {
      this.rig = buildRig(def.look);
    }
    scene.add(this.rig.root);
    this.flash = 0;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3(); // air drift
    this.slide = new THREE.Vector3(); // knockback
    this.sideVel = new THREE.Vector3();
    this.lockedDir = new THREE.Vector3(0, 0, 1);
    this.cur = { ...GUARD, hy: 0.95 };
    this.reset(0, 0);
  }

  reset(x, facing) {
    this.pos.set(x, 0, 0);
    this.vel.set(0, 0, 0); this.slide.set(0, 0, 0);
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.dead = false;
    this.flash = 0;
    this.rig.root.visible = true;
    this.state = 'idle'; this.t = 0;
    this.move = null; this.moveId = null; this.mf = 0; this.hitDone = false;
    this.buf = null; this.stun = 0; this.invuln = 0; this.thr = null; this.thrownBy = null;
    this.comboHits = 0; this.walkPhase = 0; this.spin = 0;
    this.lastInput = NO_INPUT;
    this.threatened = false;
    this.cur = { ...GUARD, hy: 0.95 };
  }

  dispose() {
    if (this.skin) disposeGarments(this.skin);
    this.scene.remove(this.rig.root);
  }

  get hpPct() { return this.hp / this.maxHp * 100; }

  addMeter(v) { this.meter = Math.min(100, this.meter + v); }

  setState(s) {
    this.state = s; this.t = 0;
    if (s === 'idle') this.comboHits = 0;
  }

  get busy() { return !['idle', 'walk', 'crouch', 'block'].includes(this.state); }
  isCrouching() {
    return this.state === 'crouch' || (this.state === 'attack' && this.move?.crouch)
      || (this.state === 'blockstun' && this.lastInput.down) || (this.state === 'getup');
  }
  isAirborne() { return this.pos.y > 0.3; }
  wantsBlock() { return this.lastInput.back || this.lastInput.block; }
  canBlock() { return ['idle', 'walk', 'crouch', 'block', 'blockstun'].includes(this.state) && this.wantsBlock(); }

  facingDir(out = new THREE.Vector3()) {
    return out.set(Math.sin(this.facing), 0, Math.cos(this.facing));
  }

  // ------------------------------------------------------------------- update
  update(inp, opp, game) {
    this.lastInput = inp; this._gt = game.t;
    this.t++;
    if (this.invuln > 0) this.invuln--;

    const toOpp = new THREE.Vector3(opp.pos.x - this.pos.x, 0, opp.pos.z - this.pos.z);
    const dist = toOpp.length();
    const f = dist > 1e-4 ? toOpp.divideScalar(dist) : this.facingDir();
    const left = new THREE.Vector3(f.z, 0, -f.x);

    // input buffer (lets combo presses register a little early)
    if (inp.punch) this.buf = { b: 'punch', age: 0, down: inp.down };
    else if (inp.kick) this.buf = { b: 'kick', age: 0, down: inp.down };
    else if (this.buf && ++this.buf.age > 12) this.buf = null;
    // throw input: punch + kick on the same frame or within 2 frames of each other
    this._clk = (this._clk ?? 0) + 1;
    if (inp.punch) this._lp = this._clk;
    if (inp.kick) this._lk = this._clk;
    const throwIn = (inp.punch || inp.kick) && Math.abs((this._lp ?? -99) - (this._lk ?? -99)) <= 2;

    const free = !this.busy;
    if (free || this.state === 'sidestep') {
      this.facing = lerpAngle(this.facing, Math.atan2(f.x, f.z), 0.35);
    }
    this.threatened = opp.state === 'attack' && dist < 2.6;

    switch (this.state) {
      case 'idle': case 'walk': case 'crouch': case 'block': {
        if (inp.special && this.meter >= 50 && this.def.special) {
          this.meter -= 50;
          this.buf = null;
          this.startMove(this.def.special, f, game);
          game.onSpecial?.(this);
          break;
        }
        if (throwIn && !inp.down) { this.buf = null; this.startMove('throw', f, game); break; }
        if (this.buf) {
          const id = this.buf.b === 'punch' ? (this.buf.down || inp.down ? 'lowPunch' : 'jab')
            : (this.buf.down || inp.down ? 'sweep' : 'kick');
          this.buf = null;
          this.startMove(id, f, game);
          break;
        }
        if (inp.up) {
          this.vy = 8.6;
          this.vel.copy(f).multiplyScalar(inp.fwd ? 2.4 : inp.back ? -2.2 : 0);
          this.setState('jump');
          break;
        }
        if (inp.side) {
          this.sideVel.copy(left).multiplyScalar(inp.side * 5.4);
          this.setState('sidestep');
          break;
        }
        if (inp.down) { if (this.state !== 'crouch') this.setState('crouch'); break; }
        let v = 0;
        if (inp.fwd) v = 3.0 * this.speed; else if (inp.back) v = -2.4 * this.speed;
        if (v !== 0) {
          if (v > 0 && dist < BODY_RADIUS * 2 + 0.05) v = 0;
          this.pos.addScaledVector(f, v * DT);
          this.walkPhase += v * 0.075;
          if (this.state !== 'walk') this.setState('walk');
        } else {
          const s = inp.block ? 'block' : 'idle';
          if (this.state !== s) this.setState(s);
        }
        break;
      }
      case 'attack': {
        if (this.thr) { this.throwStep(game); break; }
        // J then K (or K then J) within 2 frames: the jab / kick that just started becomes a throw
        if (throwIn && this.mf < 2 && (this.moveId === 'jab' || this.moveId === 'kick')) { this.buf = null; this.startMove('throw', this.lockedDir, game); break; }
        const m = this.move;
        this.mf++;
        const lunge = m.startup + m.active;
        if (this.mf <= lunge && m.step) {
          const P = m.stepProfile, sum = P ? (m._pSum ??= P.reduce((a, x) => a + x, 0)) : 0;
          this.pos.addScaledVector(this.lockedDir, P ? m.step * (P[this.mf - 1] ?? 0) / sum : m.step / lunge);
        }
        if (m.spin) this.spin = Math.min(1, this.mf / m.startup) * Math.PI * 2;
        if (m.onFrame) m.onFrame(this, opp, game);
        if (this.mf > m.startup && this.mf <= lunge && !this.hitDone) this.checkHit(opp, game);
        if (this.mf >= lunge && this.buf && m.chain?.[this.buf.b]) {
          const nxt = m.chain[this.buf.b];
          this.buf = null;
          this.startMove(nxt, this.lockedDir, game);
          break;
        }
        if (this.mf >= lunge + m.recovery) { this.move = null; this.spin = 0; this.pos.y = 0; this.rig.root.visible = true; this.setState(m.crouch && inp.down ? 'crouch' : 'idle'); }
        break;
      }
      case 'jump': {
        if (!this.move && this.buf?.b === 'kick' && this.t > 4) {
          this.buf = null; this.startMove('jumpKick', f, game); this.state = 'jump';
        }
        if (this.move) {
          this.mf++;
          const m = this.move;
          if (this.mf > m.startup && this.mf <= m.startup + m.active && !this.hitDone) this.checkHit(opp, game);
        }
        break;
      }
      case 'sidestep':
        this.pos.addScaledVector(this.sideVel, DT);
        this.sideVel.multiplyScalar(0.93);
        if (this.t >= 16) this.setState('idle');
        break;
      case 'hitstun': case 'blockstun':
        if (--this.stun <= 0) this.setState(this.state === 'blockstun' && inp.down ? 'crouch' : 'idle');
        break;
      case 'down':
        if (this.t > 50 || (this.t > 22 && (inp.up || inp.punch || inp.kick || inp.fwd || inp.back))) {
          this.setState('getup'); this.invuln = 30;
        }
        break;
      case 'getup':
        if (this.t >= 30) this.setState('idle');
        break;
      case 'thrown': { // positioned/posed by the thrower (throwStep); J + K early on escapes
        const a = this.thrownBy;
        if (!a?.thr || a.thr.opp !== this) { this.thrownBy = null; this.vy = 2; this.pos.y = 0.02; this.setState('air'); break; }
        if (throwIn && a.thr.t < a.move.tech) a.techThrow(game);
        break;
      }
    }

    // ---- physics: airborne
    if (this.state === 'jump' || this.state === 'air') {
      this.vy -= GRAVITY * DT;
      this.pos.y += this.vy * DT;
      this.pos.addScaledVector(this.vel, DT);
      if (this.pos.y <= 0 && this.vy < 0) {
        this.pos.y = 0; this.vy = 0; this.vel.set(0, 0, 0);
        if (this.state === 'air') {
          game.onLand(this);
          this.setState(this.dead ? 'ko' : 'down');
        } else {
          this.move = null; this.setState('idle');
        }
      }
    }

    // ---- knockback slide
    if (this.slide.lengthSq() > 1e-6) {
      this.pos.addScaledVector(this.slide, DT);
      this.slide.multiplyScalar(0.85);
    }

    this.updatePose(opp);
  }

  startMove(id, dir, game) {
    this.move = MOVES[id]; this.moveId = id;
    this.mf = 0; this.hitDone = false; this.spin = 0;
    this.lockedDir.copy(dir); this._mvStart = this.pos.clone();
    this.facing = Math.atan2(dir.x, dir.z);
    if (!this.move.air) this.setState('attack');
    game.audio?.whoosh();
  }

  checkHit(opp, game) {
    const m = this.move;
    if (m.noHit) return;
    const d = new THREE.Vector3(opp.pos.x - this.pos.x, 0, opp.pos.z - this.pos.z);
    const fwd = this.lockedDir;
    const along = d.dot(fwd);
    const lat = Math.abs(d.x * fwd.z - d.z * fwd.x);
    if (m.radial) { if (d.length() > m.radial) return; }
    else if (along < 0 || along > m.range || lat > 0.6) return;
    if (opp.invuln > 0 || ['down', 'getup', 'ko'].includes(opp.state)) return;
    if (m.height === 'low' && opp.pos.y > 0.3) return; // jumped over
    if (m.height === 'high' && opp.isCrouching()) return; // ducked under
    if (Math.abs(opp.pos.y - this.pos.y) > 1.4) return;
    if (m.throw) { // grabs whiff on crouching / airborne / reeling opponents
      if (opp.isCrouching() || opp.isAirborne() || ['hitstun', 'air', 'thrown', 'jump'].includes(opp.state)) return;
      this.hitDone = true;
      this.startThrow(opp, game);
      return;
    }
    this.hitDone = true;
    opp.receive(this, m, game);
  }

  // ------------------------------------------------------------------ throw
  startThrow(opp, game) {
    const fwd = this.lockedDir.clone();
    this.thr = { t: 0, opp, fwd, base: this.pos.clone(), f0: this.facing,
      d0: Math.max(0.8, Math.hypot(opp.pos.x - this.pos.x, opp.pos.z - this.pos.z)) };
    Object.assign(opp, { move: null, moveId: null, spin: 0, buf: null, vy: 0, stun: 0, thrownBy: this });
    opp.rig.root.visible = true; opp.slide.set(0, 0, 0); opp.vel.set(0, 0, 0); opp.pos.y = 0;
    opp.setState('thrown');
    opp.facing = Math.atan2(-fwd.x, -fwd.z);
    game.audio?.block?.();
    game.hitstop = Math.max(game.hitstop ?? 0, 4);
  }

  techThrow(game) { // escaped: both pushed apart, the thrower recovers as from a whiff
    const T = this.thr, o = T.opp;
    this.thr = null; this.mf = this.move.startup + this.move.active; this.facing = T.f0;
    o.thrownBy = null; o.stun = 16; o.setState('blockstun');
    o.slide.copy(T.fwd).multiplyScalar(3.4); this.slide.copy(T.fwd).multiplyScalar(-3.4);
    const pt = this.pos.clone().lerp(o.pos, 0.5); pt.y = 1.2;
    game.onBlock(this, o, pt);
  }

  throwStep(game) {
    const T = this.thr, m = this.move, o = T.opp, t = ++T.t;
    this.mf++;
    this.pos.copy(T.base);
    // turn the back into the opponent (frames 8..20); the thrower ends facing the other way
    this.facing = T.f0 + Math.PI * smooth((t - 8) / 12);
    // the defender's logical position travels round the thrower on a ring (keeps the body-separation
    // push out of it) and ends on the landing spot behind; the visible body follows THROWN
    const u = smooth((t - 6) / (m.slam - 6)), rad = T.d0 + (1.2 - T.d0) * u;
    const side = new THREE.Vector3(T.fwd.z, 0, -T.fwd.x);
    o.pos.copy(T.base).addScaledVector(T.fwd, Math.cos(Math.PI * u) * rad).addScaledVector(side, Math.sin(Math.PI * u) * rad);
    o.pos.y = 0;
    if (t === 10) game.audio?.whoosh();
    if (t === m.slam) {
      const dmg = Math.max(1, Math.round(m.damage * this.dmgMul));
      o.hp = Math.max(0, o.hp - dmg);
      o.comboHits++; o.flash = 8; o.addMeter(5); this.addMeter(8);
      o.thrownBy = null;
      o.pos.copy(T.base).addScaledVector(T.fwd, -1.2);
      if (o.hp <= 0) o.dead = true;
      o.setState(o.dead ? 'ko' : 'down');
      o.t = 7; // the knock-down clip continues from the pose the throw ended in
      const pt = o.pos.clone(); pt.y = 0.35;
      game.onLand(o);
      game.onHit(this, o, pt, dmg, m);
      game.shake = Math.max(game.shake, 0.28);
    }
    if (t >= m.len) {
      this.thr = null; this.move = null;
      this.lockedDir.copy(T.fwd).negate();
      this.setState('idle');
    }
  }

  receive(att, m, game, dirOverride = null) {
    if (this.state === 'thrown') return; // mid-throw: nothing else connects
    if (this.thr) this.thr = null; // thrower hit mid-throw: lets go (the defender drops)
    const dir = dirOverride ?? att.lockedDir;
    const crouch = this.isCrouching();
    const blocked = !m.unblockable && this.canBlock() && (m.height === 'low' ? crouch : !crouch);
    const point = this.pos.clone().addScaledVector(dir, -0.25);
    point.y += m.height === 'high' ? 1.55 : m.height === 'mid' ? 1.15 : 0.35;
    if (crouch && m.height === 'mid') point.y -= 0.35;

    if (blocked) {
      this.stun = m.blockstun;
      this.setState('blockstun');
      this.slide.copy(dir).multiplyScalar(m.push * 9);
      if (m.chip) this.hp = Math.max(1, this.hp - m.chip);
      this.addMeter(3); att.addMeter(2);
      game.onBlock(att, this, point);
      return;
    }

    const juggle = this.state === 'air';
    const scale = Math.max(0.45, 1 - this.comboHits * 0.12) * (juggle ? 0.75 : 1);
    const dmg = Math.max(1, Math.round(m.damage * scale * att.dmgMul));
    this.hp = Math.max(0, this.hp - dmg);
    this.comboHits++;
    this.flash = 8;
    this.addMeter(5); att.addMeter(8);
    this.move = null; this.spin = 0; this.rig.root.visible = true;
    this.slide.copy(dir).multiplyScalar(m.push * 9 * (juggle ? 0.6 : 1));
    this.facing = Math.atan2(-dir.x, -dir.z);

    const launchV = juggle ? 5.2 : m.launch ? m.launch : m.knockdown ? 4.2 : 0;
    if (this.hp <= 0) {
      this.dead = true;
      this.vy = Math.max(launchV, 6);
      this.pos.y = Math.max(this.pos.y, 0.02);
      this.vel.copy(dir).multiplyScalar(1.6);
      this.setState('air');
    } else if (launchV || this.pos.y > 0.3) {
      this.vy = launchV || 3;
      this.pos.y = Math.max(this.pos.y, 0.02);
      this.vel.copy(dir).multiplyScalar(m.launch ? 0.8 : 1.4);
      this.setState('air');
    } else {
      this.stun = m.hitstun;
      this.stunTotal = m.hitstun;
      this.hitClip = m.height === 'high' ? 'Hit_Head' : 'Hit_Chest';
      this.setState('hitstun');
    }
    game.onHit(att, this, point, dmg, m);
  }

  // --------------------------------------------------------------- animation
  updatePose(opp, dt = DT) {
    if (this.body) { this.animateBody(opp, dt); return; }
    const s = this.state;
    let target, rate = 0.25;
    const guardArms = this.wantsBlock() && (this.threatened || this.lastInput.block);
    switch (s) {
      case 'idle': target = guardArms ? POSES.block : POSES.guard; break;
      case 'block': target = POSES.block; break;
      case 'walk': {
        const base = guardArms ? POSES.block : POSES.guard;
        const p = this.walkPhase;
        target = { ...base,
          llx: base.llx + Math.sin(p) * 0.35, lkx: base.lkx + Math.max(0, Math.cos(p)) * 0.45,
          rlx: base.rlx - Math.sin(p) * 0.35, rkx: base.rkx + Math.max(0, -Math.cos(p)) * 0.45 };
        break;
      }
      case 'crouch': target = this.wantsBlock() ? POSES.crouchBlock : POSES.crouch; break;
      case 'attack': {
        const m = this.move;
        const hold = m.startup + m.active + m.recovery * 0.45;
        target = this.mf <= hold ? POSES[m.pose] : (m.crouch ? POSES.crouch : POSES.guard);
        rate = this.mf <= m.startup + m.active ? 0.45 : 0.22;
        break;
      }
      case 'jump': target = this.move && this.mf <= this.move.startup + this.move.active ? POSES.jumpKick : POSES.jump; rate = 0.35; break;
      case 'sidestep': target = { ...POSES.guard, tz: Math.sign(this.sideVel.x * Math.cos(this.facing) - this.sideVel.z * Math.sin(this.facing)) * 0.15, lkx: 0.6, rkx: 0.6 }; break;
      case 'hitstun': target = POSES.hit; rate = 0.5; break;
      case 'blockstun': target = this.isCrouching() ? POSES.crouchBlock : POSES.block; rate = 0.5; break;
      case 'air': target = POSES.air; rate = 0.3; break;
      case 'down': case 'ko': target = POSES.down; rate = 0.3; break;
      case 'getup': target = POSES.crouch; rate = 0.15; break;
      case 'win': target = POSES.win; rate = 0.12; break;
      default: target = POSES.guard;
    }

    const breathe = (s === 'idle' || s === 'block') ? Math.sin(performance.now() * 0.004) * 0.015 : 0;
    let hy = target.hy;
    if (hy == null) {
      hy = Math.max(legDrop(target.llx, target.lkx, target.llz), legDrop(target.rlx, target.rkx, target.rlz)) + 0.1;
    }
    const c = this.cur;
    for (const k of KEYS) {
      const tv = k === 'hy' ? hy + breathe : target[k];
      c[k] += (tv - c[k]) * rate;
    }

    const r = this.rig;
    if (this.flash > 0 || this._flashOn) {
      const k = Math.max(0, this.flash) / 8;
      for (const m of r.mats) m.emissive.setRGB(k * 0.9, k * 0.75, k * 0.6);
      this._flashOn = this.flash > 0;
      this.flash--;
    }
    const time = performance.now() / 1000;
    r.root.position.copy(this.pos);
    r.root.rotation.y = this.facing + this.spin;
    r.hips.position.y = c.hy;
    r.hips.rotation.set(c.hrx, c.hry, c.hrz);
    r.torso.rotation.set(c.tx, c.ty, c.tz);
    r.head.rotation.set(c.nx, c.ny, 0);
    r.lSh.rotation.set(c.lsx, 0, c.lsz); r.lEl.rotation.x = c.lex;
    r.rSh.rotation.set(c.rsx, 0, c.rsz); r.rEl.rotation.x = c.rex;
    r.lHip.rotation.set(c.llx, 0, c.llz); r.lKnee.rotation.x = c.lkx;
    r.rHip.rotation.set(c.rlx, 0, c.rlz); r.rKnee.rotation.x = c.rkx;
    r.root.updateMatrixWorld();
    for (const t of r.tails) t.update(time);
  }

  // world position of a body part, used by effects
  // ---------------------------------------------------- skinned-model animation
  animateBody(opp, dt) {
    const b = this.body, s = this.state, T = {};
    if (!b.actions.jumpLegs) { // lower-body-only jump loop (guard arms stay up in the air)
      const c = b.actions.Jump_Loop.getClip().clone(); c.name = 'jumpLegs';
      c.tracks = c.tracks.filter(t => /^(root|pelvis|thigh_|calf_|foot_|ball_)/.test(t.name.split('.')[0]));
      const a = b.mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play();
      b.actions.jumpLegs = a;
    }
    const raiseBlock = this.wantsBlock() && (this.threatened || this.lastInput.block);
    let fade = 0.16, kick = null, kickK = 0, yaw = 0, blockArms = false, proc = null, mocap = null;
    this._runW = 0;
    const clipT = (name, frac) => frac * b.dur(name);
    switch (s) {
      case 'idle': case 'block':
        T.guardUp = { time: 0 }; T.stanceLegs = { time: 0 }; blockArms = s === 'block' || raiseBlock;
        break;
      case 'walk': // stance legs; the foot stepper (motionLayer) plants and steps the feet at ground speed
        T.guardUp = { time: 0 }; T.stanceLegs = { time: 0 }; blockArms = raiseBlock;
        break;
      case 'sidestep':
        T.guardUp = { time: 0 }; T.stanceLegs = { time: 0 }; fade = 0.08;
        break;
      case 'crouch':
        T.guardUp = { time: 0 }; T.crouchLegs = { rate: 0.6 }; blockArms = this.wantsBlock();
        break;
      case 'attack': case 'jump': {
        const m = this.move, id = this.moveId;
        const spec = m ? animSpec(b, id) : null;
        fade = 0.07;
        if (!spec) { T.guardUp = { time: 0 }; T.jumpLegs = { rate: 1 }; break; }
        const total = m.startup + m.active + m.recovery;
        // map frame data onto the clip: startup -> impact, active holds, recovery -> end
        // startup eases in (slow wind-up, accelerating into the impact), active overshoots a little,
        // recovery holds the follow-through then settles back with an ease-in-out
        const prog = imp => {
          if (this.mf <= m.startup) return imp * Math.pow(this.mf / m.startup, 1.5);
          if (this.mf <= m.startup + m.active) return imp + 0.05 * Math.sqrt((this.mf - m.startup) / m.active);
          const x = Math.min(1, Math.max(0, ((this.mf - m.startup - m.active) / m.recovery - 0.08) / 0.92));
          return imp + 0.05 + (1 - imp - 0.05) * (1 - (1 - x) * (1 - x));
        };
        if (spec.proc) {
          proc = procPose(spec.proc, m, this.mf, this);
          if (!spec.clip && !spec.mocap) {
            const c = (proc.P.crouch ?? 0) * proc.k;
            T.guardUp = { time: 0 }; T.stanceLegs = { time: 0, w: 1 - c };
            if (c > 0) T.crouchLegs = { time: 0.3, w: c };
          }
        }
        if (id === 'bhookamp' && spec.clip) {
          // hop (frames 0..22): stay extended, compress into the slam as the feet touch down, then rise
          const mf = this.mf, land = m.startup - 10;
          const f = mf < land ? 0 : mf <= m.startup + 1 ? 0.15 * (mf - land) / (m.startup + 1 - land)
            : 0.15 + 0.85 * smooth((mf - m.startup - 1 - m.active) / m.recovery);
          T[spec.clip] = { time: clipT(spec.clip, f) };
        } else if (spec.run) {
          // dash: sprint legs while lunging (stride matched to the dash speed), cross on top, legs settle in recovery
          const run = b.legsAction('Sprint_Loop'), lunge = m.startup + m.active;
          const rw = 1 - smooth((this.mf - lunge + 2) / 8);
          T[spec.upper] = { time: clipT(spec.clip, prog(spec.impact)) };
          T[run] = { time: (0.1 + this.mf / 60 * 1.05) % b.dur(run), w: rw };
          T.stanceLegs = { time: 0, w: 1 - rw };
        } else if (spec.clip) T[spec.clip] = { time: clipT(spec.clip, prog(spec.impact)) };
        if (spec.layers) for (const [n, imp] of Object.entries(spec.layers)) T[n] = imp == null ? { rate: 0.6 } : imp === 'hold' ? { time: 0 } : { time: clipT(n, prog(imp)) };
        if (spec.mocap && spec.keys) {
          // motion-captured strike on an explicit timeline (move frame -> source frame), crossfading
          // back into the stance (or crouch / jump legs) at the end
          const I = MOCAP_INFO[spec.mocap], K = spec.keys, mf = this.mf;
          let src = K[K.length - 1][1];
          for (let i = 1; i < K.length; i++) {
            if (mf > K[i][0]) continue;
            src = K[i - 1][1] + (K[i][1] - K[i - 1][1]) * Math.max(0, (mf - K[i - 1][0]) / (K[i][0] - K[i - 1][0]));
            break;
          }
          const [o0, oL] = spec.outAt ?? [m.startup + m.active + m.recovery * 0.45, m.recovery * 0.55];
          const w = 1 - smooth((mf - o0) / oL);
          T[spec.mocap] = { time: (src - I.start) / I.fps, w };
          if (spec.runLegs && s === 'attack') {
            const RL = spec.runLegs, run = b.legsAction(RL.clip), up = b.upperAction(spec.mocap);
            const d0 = this._mvStart ?? this.pos, dist = Math.hypot(this.pos.x - d0.x, this.pos.z - d0.z);
            const rw = smooth(mf / 2) * (1 - smooth((mf - RL.out) / RL.len));
            T[run] = { time: (RL.phase + dist / (RL.speed * (b.root.scale.x || 1))) % b.dur(run), w: w * rw };
            T[up] = { time: T[spec.mocap].time, w: w * rw };
            T[spec.mocap].w = w * (1 - rw); this._runW = rw;
            fade = 0.03; // (the leg phase must not lag the ground speed)
          }
          if (w < 1) {
            T.guardUp = { time: 0, w: 1 - w };
            if (s === 'jump') T.jumpLegs = { rate: 1, w: 1 - w };
            else if (spec.out === 'crouch' && this.lastInput.down) T.crouchLegs = { time: 0.3, w: 1 - w };
            else T.stanceLegs = { time: 0, w: 1 - w };
          }
          mocap = spec;
          if (!spec.runLegs || s !== 'attack') fade = 0.09;
        } else if (spec.mocap) {
          // motion-captured kick: startup plays chamber -> full extension in real-time proportion, active
          // drifts a little through the extension, recovery plays the retraction; the last part of the
          // recovery crossfades back into the fighting stance (the actor's walking stance differs)
          const S = m.startup, A = m.active, R = m.recovery, mf = this.mf, imp = MOCAP_INFO[spec.mocap].impact;
          const hold = imp + 0.05 * (1 - imp);
          let f, w = 1;
          if (mf <= S) f = imp * Math.pow(mf / S, 1.15);
          else if (mf <= S + A) f = imp + (hold - imp) * (mf - S) / A;
          else {
            const x = Math.min(1, (mf - S - A) / R);
            f = hold + (1 - hold) * Math.min(1, x / 0.7);
            w = 1 - smooth((x - 0.4) / 0.6);
          }
          T[spec.mocap] = { time: clipT(spec.mocap, f), w };
          if (w < 1) { T.guardUp = { time: 0, w: 1 - w }; T.stanceLegs = { time: 0, w: 1 - w }; }
          mocap = spec;
          fade = 0.09;
        }
        if (spec.kick) {
          kick = spec;
          const up = Math.min(1, this.mf / m.startup);
          const down = this.mf <= m.startup + m.active ? 1 : 1 - Math.min(1, (this.mf - m.startup - m.active) / Math.max(m.recovery * 0.6, 9));
          kickK = Math.min(up * up * (3 - 2 * up), down);
          yaw = (spec.yaw ?? 0) * kickK;
          if (!spec.clip && !spec.layers) { T.guardUp = { time: 0 }; if (s === 'jump') T.jumpLegs = { rate: 1 }; else T.stanceLegs = { time: 0 }; }
        }
        void total;
        break;
      }
      case 'hitstun':
        T[this.hitClip ?? 'Hit_Chest'] = { time: clipT(this.hitClip ?? 'Hit_Chest', Math.min(1, this.t / Math.max(8, this.stunTotal ?? 16))), snap: this.t < 2 };
        T.guardUp = { time: 0, w: 1 }; // keep a loose guard; the procedural flinch carries the torso/head
        fade = 0.05;
        break;
      case 'blockstun':
        T.guardUp = { time: 0 }; T[this.isCrouching() ? 'crouchLegs' : 'stanceLegs'] = { time: 0 }; fade = 0.05; blockArms = true;
        break;
      case 'air':
        T.Hit_Knockback = { time: clipT('Hit_Knockback', Math.min(0.42, 0.05 + this.t / 70)), snap: this.t < 2 };
        fade = 0.05;
        break;
      case 'down': case 'ko':
        T.Hit_Knockback = { time: clipT('Hit_Knockback', Math.min(1, 0.42 + this.t / 40)) };
        break;
      case 'getup':
        T.LayToIdle = { time: clipT('LayToIdle', Math.min(1, 0.15 + this.t / 30 * 0.85)), snap: this.t < 2 };
        fade = 0.05;
        break;
      case 'thrown': { // grabbed (flinch) -> flipped over the thrower's shoulder (knock-down clip + root pitch)
        const th = this.thrownBy?.thr, tt = th ? th.t : 0, sl = this.thrownBy?.move?.slam ?? 36;
        if (tt < 16) T.Hit_Chest = { time: clipT('Hit_Chest', Math.min(0.3, 0.04 + tt / 45)) };
        else T.Hit_Knockback = { time: clipT('Hit_Knockback', 0.05 + 0.55 * smooth((tt - 16) / (sl - 16))) };
        fade = tt < 16 ? 0.06 : 0.1;
        break;
      }
      case 'win':
        T.Idle_FoldArms_Loop = { rate: 1 }; fade = 0.4;
        break;
      default:
        T.guardUp = { time: 0 }; T.stanceLegs = { time: 0 };
    }

    // flash on hit
    const r = this.rig;
    if (this.flash > 0 || this._flashOn) {
      const k = Math.max(0, this.flash) / 8;
      for (const m of r.mats) m.emissive?.setRGB(k * 0.9, k * 0.75, k * 0.6);
      this._flashOn = this.flash > 0;
      this.flash--;
    }
    r.root.position.copy(this.pos);
    r.root.rotation.set(0, this.facing + this.spin, 0); // (x/z: a throw's pitch is cleared again)
    if (s === 'thrown' && this.thrownBy?.thr) this.thrownRoot(this.thrownBy.thr);
    b.drive(T, dt, fade);
    b.reapplyBulk();
    // mocap kick bookkeeping (support-foot IK and floor pinning skip the kicking leg while its clip shows)
    if (mocap) this._mc = { spec: mocap, move: this.moveId };
    else if (this._mc && (b.weights[this._mc.spec.mocap] ?? 0) < 0.05) this._mc = null;
    // mocap kicks: the karate actor's arms hang low and loose - pull them (parent-local, so the clip's
    // torso counter-rotation is kept) most of the way into the fighting guard, fists up by the chin
    const mcW = Math.min(1, Object.keys(MOCAP_INFO).reduce((a, n) => a + (MOCAP_INFO[n].arms ? 0 : b.weights[n] ?? 0), 0)); // (punch/strike clips keep their arms)
    if (mcW > 0.01) {
      const G = b._guardArms ??= (() => {
        const tr = b.actions.guardUp.getClip().tracks, out = [];
        for (const sd of ['l', 'r']) for (const n of [`clavicle_${sd}`, `upperarm_${sd}`, `lowerarm_${sd}`, `hand_${sd}`]) {
          const t = tr.find(x => x.name === `${n}.quaternion`);
          if (t && b.bones[n]) out.push([b.bones[n], new THREE.Quaternion().fromArray(t.values, 0)]);
        }
        return out;
      })();
      const k = mcW * (this._mc?.spec.spin ? 0.65 : 0.75);
      for (const [bone, q] of G) bone.quaternion.slerp(q, k);
    }
    if (mocap?.spin && s === 'attack') {
      // spinning kick: the body turns (spin full turns) during the chamber, pivoting on the support foot;
      // the clip's own hip turn into the side kick completes it
      const u = smooth(this.mf / (this.move.startup * 0.9));
      const sup = b.bones[`ball_${mocap.side === 'r' ? 'l' : 'r'}`];
      r.root.rotation.y = this.facing; r.root.updateMatrixWorld(true);
      const p0 = sup.getWorldPosition(new THREE.Vector3());
      r.root.rotation.y = this.facing + mocap.spin * Math.PI * 2 * u; r.root.updateMatrixWorld(true);
      const p1 = sup.getWorldPosition(new THREE.Vector3());
      r.root.position.x += p0.x - p1.x; r.root.position.z += p0.z - p1.z;
    }
    // procedural arm/torso poses (current + fading previous, so interrupts don't pop)
    if (this._pcur && (!proc || this._pcur.move !== this.moveId)) { this._pold = this._pcur; this._pcur = null; }
    if (this._pold) { if (dt > 0) this._pold.k *= 0.7; if (this._pold.k < 0.02) this._pold = null; }
    if (proc) this._pcur = { ...proc, move: this.moveId };
    for (const pc of [this._pold, this._pcur]) {
      if (!pc || pc.k <= 0.002) continue;
      r.root.updateMatrixWorld(true);
      const F = new THREE.Vector3(0, 0, 1).applyQuaternion(r.root.quaternion);
      const Lw = new THREE.Vector3(1, 0, 0).applyQuaternion(r.root.quaternion);
      const U = new THREE.Vector3(0, 1, 0);
      const { P, k } = pc;
      if (P.twist) { b.rotWorld('spine_01', U, P.twist * k * 0.5); b.rotWorld('spine_02', U, P.twist * k * 0.5); }
      if (P.lean) b.lean('spine_02', F, P.lean * k);
      for (const a of P.arms) {
        const sg = a.sd === 'l' ? 1 : -1;
        const dir = v => F.clone().multiplyScalar(v[0]).addScaledVector(U, v[1]).addScaledVector(Lw, v[2] * sg).normalize();
        b.aimBone(`upperarm_${a.sd}`, `lowerarm_${a.sd}`, dir(a.ua), k);
        b.aimBone(`lowerarm_${a.sd}`, `hand_${a.sd}`, dir(a.fa), k);
      }
    }
    // kicks: the current one, plus a previous one fading out (chained into another move, or
    // interrupted by a hit) so the leg/hips never pop back to the stance in one frame
    if (this._kc && (!kick || this._kc.move !== this.moveId)) { this._ko = this._kc; this._kc = null; }
    if (this._ko) { if (dt > 0) this._ko.k *= 0.7; if (this._ko.k < 0.02) this._ko = null; }
    if (kick) this._kc = { spec: kick, k: kickK, move: this.moveId };
    const kicks = [this._ko, this._kc].filter(Boolean);
    if (kicks.length) {
      const totalYaw = kicks.reduce((a, kc) => a + (kc.spec.yaw ?? 0) * kc.k, 0);
      // turn the hips for side/spin kicks, pivoting on the planted foot so it doesn't skate
      if (totalYaw || this.spin) {
        const kk = kicks[kicks.length - 1].spec;
        const sup = b.bones[`ball_${kk.side === 'r' ? 'l' : 'r'}`];
        r.root.rotation.y = this.facing; r.root.updateMatrixWorld(true);
        const p0 = sup.getWorldPosition(new THREE.Vector3());
        r.root.rotation.y = this.facing + this.spin + totalYaw; r.root.updateMatrixWorld(true);
        const p1 = sup.getWorldPosition(new THREE.Vector3());
        r.root.position.x += p0.x - p1.x; r.root.position.z += p0.z - p1.z;
      }
      r.root.updateMatrixWorld(true);
      const aim = this.facingDir();
      for (const kc of kicks) b.applyKick(kc.spec.kick, kc.spec.side, kc.k, aim);
    }
    // block: forearms raised in front of the face (high guard), blended in/out
    const blkGoal = blockArms ? 1 : 0;
    if (dt > 0) this._blk = (this._blk ?? 0) + (blkGoal - (this._blk ?? 0)) * (s === 'blockstun' ? 0.6 : 0.3);
    if (this._blk > 0.01) {
      r.root.updateMatrixWorld(true);
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(r.root.quaternion);
      const L = new THREE.Vector3(1, 0, 0).applyQuaternion(r.root.quaternion);
      const up = new THREE.Vector3(0, 1, 0);
      for (const [sd, sg] of [['l', 1], ['r', -1]]) {
        const ua = f.clone().multiplyScalar(0.8).addScaledVector(up, -0.42).addScaledVector(L, -sg * 0.12).normalize();
        const fa = up.clone().multiplyScalar(0.95).addScaledVector(f, 0.05).addScaledVector(L, -sg * 0.32).normalize();
        b.aimBone(`upperarm_${sd}`, `lowerarm_${sd}`, ua, this._blk);
        b.aimBone(`lowerarm_${sd}`, `hand_${sd}`, fa, this._blk);
      }
      b.lean('neck_01', f, 0.18 * this._blk); // tuck the chin behind the forearms
      if (s === 'blockstun') b.lean('spine_02', f, -0.12 * Math.min(1, this.stun / 6));
    }
    // additive procedural motion: idle bounce/breathing, weight shift, look-at, hit flinches,
    // attack body drive, turn lag, and the foot stepper/leg IK that keeps planted feet from sliding
    this.motionLayer(opp, dt, this._kc?.k > 0.05 ? this._kc.spec : this._ko?.k > 0.05 ? this._ko.spec : this._mc?.spec?.side ? this._mc.spec : null); // (mocap punches have no kicking leg)
    r.root.updateMatrixWorld(true);
    // keep the planted foot on the floor: blended clips (stance <-> crouch, hit reactions, specials)
    // change pelvis height and leg bend at different rates, which sinks or floats the feet
    // (not under run legs: their flight phase must stay in the air, the cycle itself plants the feet)
    if (!['air', 'down', 'ko', 'jump', 'getup', 'thrown'].includes(s) && this._runW < 0.3) {
      const kickSide = this._kc?.k > 0.05 ? this._kc.spec.side : this._ko?.k > 0.05 ? this._ko.spec.side : this._mc?.spec.side ?? null;
      let low = Infinity;
      const v = new THREE.Vector3();
      for (const sd of ['l', 'r']) {
        if (sd === kickSide) continue;
        low = Math.min(low, b.bones[`ball_${sd}`].getWorldPosition(v).y, b.bones[`foot_${sd}`].getWorldPosition(v).y - 0.09);
      }
      let goal = THREE.MathUtils.clamp(0.01 - (low - r.root.position.y), -0.3, 0.3);
      if (this.pos.y > 0.02) goal = Math.max(0, goal); // hopping (bhookamp): only stop the feet going through the floor
      // smooth so a lifted step doesn't jerk the whole body
      this._gl = this._gl == null || dt === 0 ? goal : this._gl + (goal - this._gl) * 0.5;
      r.root.position.y += this._gl;
      r.root.updateMatrixWorld(true);
    } else this._gl = 0;
    // throw: the thrower's hands grip the opponent's collar and sleeve (arm IK onto the opponent's
    // bones), and the thrown body hangs from those hands instead of floating on its scripted path
    if (s === 'thrown') this.hangFromGrip(this.thrownBy);
    else this.gripOpponent(opp, dt);
    if (this.skin) {
      // facial expression from fight state
      const e = this.skin.expr, m = this.move;
      let jaw = 0, brow = 0.75, blink = 0, snarl = 0.2;
      this._blinkT = (this._blinkT ?? 120 + Math.random() * 180) - (dt > 0 ? 1 : 0);
      if (this._blinkT < 0) { blink = 1; if (this._blinkT < -7) this._blinkT = 120 + Math.random() * 200; }
      if ((s === 'attack' || (s === 'jump' && m)) && m) {
        const act = this.mf >= m.startup - 3 && this.mf <= m.startup + m.active + 8;
        const heavy = m.special || m.launch || m.knockdown || m.damage >= 11;
        if (act) { jaw = heavy ? 0.85 : 0.35; brow = 1; snarl = 0.8; }
      } else if (s === 'hitstun' || s === 'air' || s === 'blockstun') {
        jaw = s === 'blockstun' ? 0.1 : 0.55; brow = -0.6; blink = Math.max(blink, 0.6); snarl = 0.5;
      } else if (s === 'down' || s === 'ko') {
        jaw = 0.25; brow = -0.3; blink = 1; snarl = 0;
      } else if (s === 'getup') { brow = 0.4; jaw = 0.2; }
      else if (s === 'win') { brow = 0.2; snarl = 0; }
      const k = dt > 0 ? 0.35 : 0;
      e.jaw += (jaw - e.jaw) * k; e.brow += (brow - e.brow) * k; e.snarl += (snarl - e.snarl) * k;
      e.blink = blink >= 1 ? 1 : e.blink + (blink - e.blink) * 0.5;
      r.root.updateMatrixWorld(true); this.skin.update();
    }
    const time = performance.now() / 1000;
    for (const t of r.tails) t.update(time);
  }

  // grip spots on this fighter's body for an opponent's throw (world space): collar = left lapel by the
  // neck (taken by the thrower's right hand), sleeve = right upper arm (thrower's left hand)
  gripPoints() {
    const b = this.body, q = this.rig.root.getWorldQuaternion(new THREE.Quaternion());
    const F = new THREE.Vector3(0, 0, 1).applyQuaternion(q), L = new THREE.Vector3(1, 0, 0).applyQuaternion(q), U = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const p = n => b.bones[n].getWorldPosition(new THREE.Vector3());
    const collar = p('neck_01').addScaledVector(F, 0.1).addScaledVector(L, 0.07).addScaledVector(U, -0.06);
    const sleeve = p('upperarm_r').lerp(p('lowerarm_r'), 0.45).addScaledVector(F, 0.04);
    return { r: collar, l: sleeve };
  }

  // thrower: blend both arms (two-bone IK) onto the opponent's grip spots - a light reach while the grab
  // comes out, a full grip from the connect until the throw lets go just before the slam
  gripOpponent(opp, dt) {
    const T = this.thr, m = this.move;
    let goal = 0;
    if (T && T.opp === opp) goal = 1 - smooth((T.t - 31) / 6);
    else if (this.state === 'attack' && this.moveId === 'throw' && this.mf <= m.startup + m.active) goal = 0.55 * smooth(this.mf / m.startup);
    this._gw = dt > 0 || this._gw == null ? (this._gw ?? 0) + (goal - (this._gw ?? 0)) * (goal > (this._gw ?? 0) ? 0.45 : 0.3) : this._gw;
    if (this._gw < 0.01 || !opp.body || !this.body) return;
    // grip spots: the thrown body's current ones if it was already posed this frame, else extrapolated
    let G = opp.gripPoints();
    if (opp.state === 'thrown' && opp._gripNow) {
      const N = opp._gripNow, O = opp._gripPrev;
      G = opp._gripGT === this._gt || !O ? N : { r: N.r.clone().multiplyScalar(2).sub(O.r), l: N.l.clone().multiplyScalar(2).sub(O.l) };
    }
    const b = this.body;
    this.rig.root.updateMatrixWorld(true);
    for (const sd of ['r', 'l']) {
      // the wrist sits a palm's length short of the grip, back toward the shoulder
      const sh = b.bones[`upperarm_${sd}`].getWorldPosition(new THREE.Vector3());
      const tgt = G[sd].clone().addScaledVector(G[sd].clone().sub(sh).normalize(), -0.07);
      b.armIK(sd, tgt, this._gw);
      b.aimBone(`hand_${sd}`, `middle_01_${sd}`, G[sd].clone().sub(b.bones[`hand_${sd}`].getWorldPosition(new THREE.Vector3())).normalize(), this._gw * 0.7);
    }
  }

  // thrown: wherever the scripted path takes the body out of the thrower's arm reach, shift it (translation
  // only, clamped) back within reach of the thrower's shoulders, so it hangs from the gripping hands
  hangFromGrip(a) {
    const T = a?.thr;
    if (!this.body) return;
    const base = this.gripPoints(), shift = new THREE.Vector3();
    if (T && T.opp === this && a.body) {
      const w = Math.min(a._gw ?? 0, 1 - smooth((T.t - 30) / 5));
      if (w > 0.01) {
        const B = a.body.bones, P = n => B[n].getWorldPosition(new THREE.Vector3());
        for (let it = 0; it < 2; it++) for (const sd of ['r', 'l']) {
          const sh = P(`upperarm_${sd}`), reach = (sh.distanceTo(P(`lowerarm_${sd}`)) + P(`lowerarm_${sd}`).distanceTo(P(`hand_${sd}`)) + 0.07) * 0.92;
          const d = base[sd].clone().add(shift).sub(sh), ex = d.length() - reach;
          if (ex > 0) shift.addScaledVector(d.normalize(), -ex * w);
        }
        if (shift.length() > 0.9) shift.setLength(0.9);
        this.rig.root.position.add(shift);
        this.rig.root.updateMatrixWorld(true);
      }
    }
    // grip spots as now shown (+ the previous frame's, to extrapolate for a thrower posed before us)
    this._gripPrev = this._gripNow ?? null;
    this._gripNow = { r: base.r.add(shift), l: base.l.add(shift) };
    this._gripGT = this._gt;
  }

  // thrown: place the root so the body centre follows THROWN (in the thrower's frame), pitched forward
  thrownRoot(th) {
    const r = this.rig, t = th.t, K = THROWN;
    let i = 1; while (i < K.length - 1 && t > K[i][0]) i++;
    const u = smooth(Math.max(0, Math.min(1, (t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))));
    const z0 = K[i - 1][1] ?? th.d0, z1 = K[i][1] ?? th.d0;
    const z = z0 + (z1 - z0) * u, y = K[i - 1][2] + (K[i][2] - K[i - 1][2]) * u;
    const pitch = THREE.MathUtils.degToRad(K[i - 1][3] + (K[i][3] - K[i - 1][3]) * u);
    const F = new THREE.Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), U = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromAxisAngle(U.clone().cross(F).normalize(), pitch)
      .multiply(new THREE.Quaternion().setFromAxisAngle(U, this.facing));
    const c = th.base.clone().addScaledVector(th.fwd, z); c.y = y;
    r.root.quaternion.copy(q);
    r.root.position.copy(c).sub(new THREE.Vector3(0, 0.9, 0).applyQuaternion(q));
    r.root.updateMatrixWorld(true);
  }

  motionLayer(opp, dt, kickSpec) {
    const b = this.body, r = this.rig, s = this.state, m = this.move, live = dt > 0;
    const M = this._mo ??= {
      clk: Math.random() * 600, w: {}, sp: Object.fromEntries(SPRINGS.map(k => [k, { x: 0, v: 0 }])),
      feet: {}, ikw: 0, look: { y: 0, p: 0 }, lag: 0, prevYaw: null, prevHp: this.hp, prevState: s, prevT: 0,
      atk: { tw: 0, lean: 0, fwd: 0, sink: 0 }, air: 0, lastRoot: null,
    };
    const V = THREE.Vector3, sp = M.sp;
    const ease = (k, goal, rate = 0.15) => { const c = M.w[k] ?? goal * 0; return (M.w[k] = live ? c + (goal - c) * rate : c); };
    const F = new V(Math.sin(this.facing), 0, Math.cos(this.facing)), Lw = new V(F.z, 0, -F.x), U = new V(0, 1, 0);
    r.root.updateMatrixWorld(true);
    // clip foot placement (where each foot "wants" to be this frame), before any additive offsets
    const home = {}, fq = {};
    for (const sd of ['l', 'r']) {
      home[sd] = b.bones[`foot_${sd}`].getWorldPosition(new V());
      fq[sd] = b.bones[`foot_${sd}`].getWorldQuaternion(new THREE.Quaternion());
    }
    if (live) M.clk++;
    const clk = M.clk;
    const pel = new V();
    let spP = 0, spY = 0, spR = 0, nkP = 0, nkY = 0, pelYaw = 0;
    const crouching = s === 'crouch' || (s === 'blockstun' && this.isCrouching()) || (s === 'attack' && m?.crouch && this.moveId === 'lowPunch');

    // ---- hit / block reactions: impulses into damped springs (overshoot + settle reads as weight)
    { // (also on hit-stop frames, so the first frozen frame already shows the snap)
      const dmg = M.prevHp - this.hp;
      const om = opp.move, aside = ATK[opp.moveId]?.side ?? 0;
      const side = om ? THREE.MathUtils.clamp(opp.lockedDir.dot(Lw), -1, 1) : 0; // + = pushed toward my left
      // impulse: a positional snap (visible during hit-stop) plus velocity that overshoots and settles
      const kick = (k, peak) => { sp[k].x += peak * 0.45; sp[k].v += peak / 3.2; };
      if (dmg > 0 && ['hitstun', 'air', 'ko'].includes(s)) {
        const sc = THREE.MathUtils.clamp(dmg / 10, 0.5, 1.8);
        const h = om?.height ?? (this.hitClip === 'Hit_Head' ? 'high' : 'mid');
        if (h === 'high') { kick('hp', 0.42 * sc); kick('tp', -0.14 * sc); kick('hy', -aside * 0.3 * sc); kick('kb', 0.025 * sc); kick('pb', 0.03 * sc); }
        else if (h === 'mid') { kick('tp', 0.45 * sc); kick('hp', -0.12 * sc); kick('kb', 0.06 * sc); kick('pb', 0.04 * sc); kick('ty', -aside * 0.12 * sc); }
        else { kick('kb', 0.07 * sc); kick('tr', -side * 0.15 * sc); kick('tp', 0.14 * sc); }
        if (dmg >= 11) kick('kb', 0.04);
        kick('ty', side * 0.15 * sc);
        if (s === 'air') M.airV = -(0.02 + 0.006 * sc);
      }
      if (s === 'blockstun' && (M.prevState !== 'blockstun' || this.t < M.prevT)) {
        const bs = THREE.MathUtils.clamp((om?.blockstun ?? 12) / 12, 0.6, 1.6);
        kick('pb', 0.05 * bs); kick('tp', -0.12 * bs); kick('hp', -0.06 * bs); kick('kb', 0.025 * bs); kick('ty', side * 0.08);
      }
      if (s === 'down' && M.prevState === 'air') { kick('land', 0.07); kick('tp', 0.15); }
      M.prevHp = this.hp; M.prevState = s; M.prevT = this.t;
      if (live) for (const k of SPRINGS) {
        const S = sp[k];
        if (k === 'land') { S.v += -0.09 * S.x - 0.3 * S.v; } else { S.v += -0.075 * S.x - 0.24 * S.v; }
        S.x += S.v;
      }
    }
    spP += sp.tp.x; nkP -= sp.hp.x; nkY += sp.hy.x; spY += sp.ty.x; spR += sp.tr.x;
    pel.y -= sp.kb.x; pel.addScaledVector(F, -sp.pb.x); pel.y += sp.land.x;

    // ---- fighting-stance idle: rhythmic knee bounce, weight shift, breathing, shoulder roll, guard drift
    const idleW = ease('idle', ['idle', 'block'].includes(s) ? 1 : s === 'walk' ? 0.35 : crouching ? 0.5 : 0, 0.1);
    if (idleW > 0.002) {
      const P = 58 / Math.max(0.6, this.speed), ph = clk * Math.PI * 2 / P;
      const bounce = 0.5 - 0.5 * Math.cos(ph);
      pel.y -= idleW * 0.04 * bounce;
      pel.addScaledVector(F, idleW * 0.014 * Math.sin(ph * 0.5));
      pel.addScaledVector(Lw, idleW * 0.012 * Math.sin(ph * 0.5 + 1.3));
      spP += idleW * (0.035 * Math.sin(ph - 0.9) + 0.015 * Math.sin(clk * Math.PI * 2 / 170));
      spR += idleW * 0.025 * Math.sin(ph * 0.5 + 0.4);
      nkP -= idleW * 0.02 * Math.sin(ph - 1.6);
      const roll = idleW * 0.045;
      b.rotWorld('clavicle_l', F, roll * Math.sin(ph - 0.6));
      b.rotWorld('clavicle_r', F, -roll * Math.sin(ph - 0.6 + Math.PI * 0.5));
      b.rotWorld('upperarm_l', U, idleW * 0.06 * Math.sin(clk * 0.037 + 1));
      b.rotWorld('upperarm_r', U, idleW * 0.05 * Math.sin(clk * 0.029 + 2.2));
      b.rotWorld('upperarm_l', Lw, idleW * 0.04 * Math.sin(clk * 0.023));
      b.rotWorld('upperarm_r', Lw, idleW * 0.04 * Math.sin(clk * 0.031 + 0.7));
    }
    // ---- crouch: straighten the back and lift the head (still low, less hunched)
    const crW = ease('crouch', crouching ? 1 : 0, 0.18);
    spP -= 0.32 * crW; nkP -= 0.18 * crW;
    // ---- walking: lean into the direction of travel, hips lead
    const wdir = s === 'walk' ? (this.lastInput.back ? -1 : 1) : 0;
    const wW = ease('walk', wdir, 0.15);
    spP += wW * (wW > 0 ? 0.08 : 0.06); pel.addScaledVector(F, wW * 0.03);
    // ---- sidestep: quick dip and lean into the step
    const sdir = s === 'sidestep' ? Math.sign(this.sideVel.dot(Lw)) * Math.sin(Math.PI * Math.min(1, this.t / 16)) : 0;
    const sW = ease('side', sdir, 0.35);
    spR -= sW * 0.14; pel.addScaledVector(Lw, sW * 0.05); pel.y -= Math.abs(sW) * 0.05; spP += Math.abs(sW) * 0.06;
    // ---- attacks: wind-up (pull back) -> accelerate into impact with hip/shoulder rotation -> overshoot -> settle
    {
      const A = M.atk, cfg = (s === 'attack' && m && !animSpec(b, this.moveId)?.mocap) ? ATK[this.moveId] : null;
      const g = { tw: 0, lean: 0, fwd: 0, sink: 0 };
      if (cfg) {
        const S = m.startup, Ac = m.active, R = m.recovery, mf = this.mf, H = cfg.heavy ?? 1;
        const wu = mf < S * 0.6 ? Math.sin(Math.PI * mf / (S * 0.6)) : 0;
        const d = mf <= S ? Math.pow(THREE.MathUtils.clamp((mf - S * 0.4) / (S * 0.6), 0, 1), 2)
          : mf <= S + Ac ? 1 + 0.18 * (1 - (mf - S) / Ac)
          : 1 - smooth((mf - S - Ac - R * 0.12) / (R * 0.8));
        g.tw = cfg.side * cfg.tw * (d - 0.55 * wu * H);
        g.lean = cfg.lean * (d - 0.6 * wu) * H;
        g.fwd = cfg.fwd * (d - 0.5 * wu) * H;
        g.sink = (cfg.sink ?? 0) * Math.max(wu, d * 0.5) + 0.012 * (H - 1) * 2 * Math.max(wu, d);
      }
      const k = cfg ? 0.55 : 0.2;
      for (const key in g) if (live) A[key] += (g[key] - A[key]) * k;
      spY += A.tw * 0.7; pelYaw += A.tw * 0.35; spP += A.lean; pel.addScaledVector(F, A.fwd); pel.y -= A.sink;
    }
    // ---- secondary motion: upper body lags behind fast turns
    const vis = this.facing + this.spin;
    if (live && M.prevYaw != null) {
      let dY = vis - M.prevYaw; dY = Math.atan2(Math.sin(dY), Math.cos(dY));
      if (Math.abs(dY) > 0.8 || m?.spin) dY = 0;
      M.lag = (M.lag - dY) * 0.8;
    }
    M.prevYaw = vis;
    spY += M.lag * 0.6; nkY += M.lag * 0.4;
    // ---- head / torso track the opponent (clamped)
    const lookW = ease('look', ['idle', 'walk', 'block', 'crouch', 'blockstun', 'sidestep', 'attack'].includes(s) ? 1 : s === 'hitstun' ? 0.4 : 0, 0.12);
    if (lookW > 0.01 && opp.body) {
      const d = opp.body.bones.Head.getWorldPosition(new V()).sub(b.bones.Head.getWorldPosition(new V()));
      const yaw = Math.atan2(d.dot(Lw), Math.max(0.05, d.dot(F)));
      const pit = Math.atan2(-d.y, Math.hypot(d.dot(Lw), d.dot(F)));
      if (live) {
        M.look.y += (THREE.MathUtils.clamp(yaw, -0.7, 0.7) - M.look.y) * 0.2;
        M.look.p += (THREE.MathUtils.clamp(pit, -0.3, 0.45) - M.look.p) * 0.15;
      }
      nkY += M.look.y * lookW * 0.7; spY += M.look.y * lookW * 0.3; nkP += M.look.p * lookW * 0.6;
    }
    // ---- launched / knocked down: carry the rotation of the hit, then a ground bounce on landing
    if (live) {
      if (s === 'air') { M.air = Math.max(-0.5, M.air + (M.airV ?? 0)); M.airV = (M.airV ?? 0) * 0.94; }
      else M.air *= 0.88;
    }
    // ---- get-up: cancel the clip's sideways turn and walk its root offset back to the stance spot
    // (scaled by the clip's blend weight so it fades out together with the clip: no pop into the stance)
    const guW = b.weights.LayToIdle ?? 0;
    if (s === 'getup') M.guU = Math.min(1, 0.15 + this.t / 30 * 0.85);
    if (guW > 0.01 && M.guU != null) {
      const u = smooth(M.guU);
      const p = n => b.model.worldToLocal(b.bones[n].getWorldPosition(new V()));
      const yawOf = (l, r) => { const ac = p(l).sub(p(r)); return Math.atan2(-ac.z, ac.x); };
      const corr = (-0.22 * u - yawOf('thigh_l', 'thigh_r')) * (s === 'getup' ? smooth(this.t / 6) : 1) * guW;
      pelYaw += corr;
      spY += (-0.06 + (-0.31 + 0.06) * u - (yawOf('upperarm_l', 'upperarm_r') + corr)) * 0.75 * guW;
      pel.addScaledVector(F, 0.17 * u * guW * (b.root.scale.x || 1));
    }

    // ---- apply
    b.shiftPelvis(pel);
    if (pelYaw) b.rotWorld('pelvis', U, pelYaw);
    if (M.air) b.rotWorld('pelvis', Lw, M.air);
    for (const [n, f] of [['spine_01', 0.3], ['spine_02', 0.35], ['spine_03', 0.35]]) {
      if (spP) b.rotWorld(n, Lw, spP * f);
      if (spY) b.rotWorld(n, U, spY * f);
      if (spR) b.rotWorld(n, F, spR * f);
    }
    for (const [n, f] of [['neck_01', 0.45], ['Head', 0.55]]) {
      if (nkP) b.rotWorld(n, Lw, nkP * f);
      if (nkY) b.rotWorld(n, U, nkY * f);
    }

    // ---- foot stepper + leg IK: planted feet stay put in the world; a foot that falls too far
    // behind its stance spot takes a quick arcing step (stride automatically matches ground speed)
    const spec = m ? animSpec(b, this.moveId) : null;
    // mocap kicks keep the support foot planted with the IK (the kicking leg is left to the clip)
    const ikOn = ['idle', 'block', 'walk', 'sidestep', 'crouch', 'blockstun', 'hitstun'].includes(s)
      || (s === 'attack' && spec && (!spec.kick || spec.mocap) && !((spec.run || spec.glide) && this.mf < m.startup + m.active + 4) && !(spec.runLegs && this.mf < spec.runLegs.out + 2) && this.moveId !== 'bhookamp' && r.root.visible);
    // ...and the support foot doesn't step until the kick is retracting
    const holdSup = s === 'attack' && spec?.mocap && !spec.runLegs && this.mf < m.startup + m.active + m.recovery * 0.55;
    const ikGoal = ikOn && this.pos.y < 0.02 ? 1 : 0;
    if (live) M.ikw += (ikGoal - M.ikw) * (ikGoal ? 0.25 : 0.35);
    const rootP = r.root.position;
    const vel = M.lastRoot ? new V(rootP.x - M.lastRoot.x, 0, rootP.z - M.lastRoot.z) : new V();
    if (live) M.lastRoot = rootP.clone();
    const spd = vel.length();
    // while the IK is still blending in (landing, end of a kick/clip) keep re-seeding the plants from
    // the clip so a foot is never pinned where an in-air/tucked pose happened to leave it
    if (M.ikw < 0.5 || spd > 0.3 || !M.feet.l) {
      for (const sd of ['l', 'r']) M.feet[sd] = { p: home[sd].clone(), st: null };
      if (M.ikw < 0.03) return;
    }
    let kickSide = kickSpec?.side;
    const mcW = Object.keys(MOCAP_INFO).reduce((a, n) => a + (b.weights[n] ?? 0), 0);
    // mocap kicks: the support foot skips forward with the lunge (the clip anchors it on its stance
    // spot relative to the root), so the kick ends in a square stance with no recovery step
    const mcAtk = s === 'attack' && spec?.mocap && !spec.runLegs ? m : null; // (run legs plant their own steps)
    const dPos = M.lastPos ? new V(this.pos.x - M.lastPos.x, 0, this.pos.z - M.lastPos.z) : new V();
    if (live) M.lastPos = this.pos.clone();
    if (live && mcAtk && this.mf <= mcAtk.startup + mcAtk.active && dPos.lengthSq() < 0.01)
      for (const sd of ['l', 'r']) if (sd !== kickSide && !M.feet[sd].st) M.feet[sd].p.add(dPos);
    // ...and once the clip starts fading out, the kicking foot is handed back to the stepper: it
    // retracts in an arc from wherever the clip left it and lands on its stance spot (no floor slide)
    if (kickSpec?.mocap) {
      const rel = !mcAtk || this.mf >= mcAtk.startup + mcAtk.active + mcAtk.recovery * 0.4;
      if (rel) {
        const ft = M.feet[kickSide];
        if (live && M.mcRet !== this._mc?.move + ':' + this.moveId) {
          M.mcRet = this._mc?.move + ':' + this.moveId;
          ft.st = { from: ft.p.clone(), t: 0, dur: Math.max(8, Math.round((m?.recovery ?? 18) * 0.6)), h: 0.03, loc: M.stance?.[kickSide] };
          ft.ret = ft.st.loc ? { y0: home[kickSide].y, q0: fq[kickSide].clone(), e: 0 } : null;
        }
        kickSide = null;
      } else M.mcRet = null;
    }
    // remember the fighting-stance foot spots (root space) to land a retracting kick on
    if (live && s === 'idle' && !kickSpec && M.ikw > 0.95) {
      const qi = r.root.getWorldQuaternion(new THREE.Quaternion()).invert();
      M.stance = Object.fromEntries(['l', 'r'].map(sd => [sd, { p: r.root.worldToLocal(home[sd].clone()), q: qi.clone().multiply(fq[sd]) }]));
    }
    if (live) {
      const dur = s === 'sidestep' ? 6 : spd > 0.02 ? 7 : 10;
      const thr = spd > 0.004 ? Math.max(0.06, spd * dur * 0.45) : 0.075;
      const lead = vel.clone().multiplyScalar(dur * 0.5);
      const err = sd => Math.hypot(home[sd].x - M.feet[sd].p.x, home[sd].z - M.feet[sd].p.z);
      const stepping = M.feet.l.st || M.feet.r.st;
      let pick = null, best = 0;
      for (const sd of ['l', 'r']) {
        if (M.feet[sd].st || sd === kickSide || holdSup || (M.feet[sd].ret && mcW > 0.003)) continue;
        const e = err(sd);
        if (e < thr || (stepping && e < thr * 1.8)) continue;
        // lead with the foot on the side we are moving toward
        const sideDir = sd === 'l' ? Lw : Lw.clone().negate();
        const sc = e + 0.04 * (spd > 1e-4 ? vel.clone().normalize().dot(sideDir) : 0);
        if (sc > best) { best = sc; pick = sd; }
      }
      if (pick) M.feet[pick].st = { from: M.feet[pick].p.clone(), t: 0, dur, h: 0.05 + Math.min(0.06, spd * 1.4) };
      for (const sd of ['l', 'r']) {
        const ft = M.feet[sd], st = ft.st;
        if (!st) continue;
        st.t++;
        const u = Math.min(1, st.t / st.dur), e = smooth(u);
        const tgt = st.loc ? r.root.localToWorld(st.loc.p.clone()) : home[sd].clone().add(lead);
        ft.p.set(st.from.x + (tgt.x - st.from.x) * e, 0, st.from.z + (tgt.z - st.from.z) * e);
        ft.lift = Math.sin(Math.PI * u) * st.h;
        if (ft.ret) ft.ret.e = e;
        if (u >= 1) { ft.st = null; ft.lift = 0; }
      }
    }
    for (const sd of ['l', 'r']) {
      if (sd === kickSide) { if (kickSpec?.mocap) M.feet[sd] = { p: home[sd].clone(), st: null }; continue; }
      const ft = M.feet[sd];
      const tgt = new V(ft.p.x, home[sd].y + (ft.lift ?? 0), ft.p.z);
      let q = fq[sd];
      if (ft.ret && mcW > 0.003 && M.stance) {
        // retracting mocap kick: height and foot angle go from the clip's toward the stance spot's
        const R = ft.ret, sw = r.root.localToWorld(M.stance[sd].p.clone());
        tgt.y = R.y0 + (sw.y - R.y0) * R.e + (ft.lift ?? 0);
        q = R.q0.clone().slerp(r.root.getWorldQuaternion(new THREE.Quaternion()).multiply(M.stance[sd].q), R.e);
      } else if (ft.ret) ft.ret = null;
      if (ft.lift) q = new THREE.Quaternion().setFromAxisAngle(Lw, 2.5 * ft.lift).multiply(q);
      b.legIK(sd, tgt, q, M.ikw);
    }
  }

  partPos(name, out = new THREE.Vector3()) {
    if (this.body) return this.body.partWorld(name, out);
    const o = this.rig[name] ?? this.rig.torso;
    return o.getWorldPosition(out);
  }
}
