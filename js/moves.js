import * as THREE from 'three';

const _v = new THREE.Vector3();
const chest = f => f.partPos('torso', _v).add({ x: 0, y: 0.35 * (f.def.look.scale ?? 1), z: 0 });

// Frame data for every attack (60 frames = 1 second).
// range  = max centre-to-centre distance at which the move connects
// height = 'high' (ducked under by crouching), 'mid' (must stand-block), 'low' (must crouch-block, jumped over)
// step   = how far the attacker lunges forward during startup + active
// chain  = which move follows if punch/kick is pressed during this move (combo strings)
export const MOVES = {
  jab: {
    startup: 6, active: 3, recovery: 11, damage: 5, range: 1.4, height: 'high',
    hitstun: 16, blockstun: 9, push: 0.18, step: 0.25, pose: 'jab',
    chain: { punch: 'cross', kick: 'highKick' },
  },
  cross: {
    startup: 7, active: 3, recovery: 15, damage: 8, range: 1.5, height: 'high',
    hitstun: 18, blockstun: 11, push: 0.25, step: 0.3, pose: 'cross',
    chain: { punch: 'uppercut' },
  },
  uppercut: {
    startup: 11, active: 4, recovery: 24, damage: 13, range: 1.3, height: 'mid',
    launch: 8.2, blockstun: 12, push: 0.3, step: 0.3, pose: 'uppercut',
  },
  highKick: {
    startup: 11, active: 4, recovery: 20, damage: 12, range: 1.8, height: 'high',
    knockdown: true, blockstun: 13, push: 0.45, step: 0.2, pose: 'highKick',
  },
  kick: {
    startup: 12, active: 4, recovery: 18, damage: 11, range: 1.75, height: 'mid',
    hitstun: 20, blockstun: 14, push: 0.45, step: 0.25, pose: 'frontKick',
    chain: { kick: 'spinKick' },
  },
  spinKick: {
    startup: 15, active: 5, recovery: 24, damage: 15, range: 1.85, height: 'mid',
    knockdown: true, blockstun: 16, push: 0.6, step: 0.35, pose: 'spinKick', spin: true,
  },
  lowPunch: {
    startup: 8, active: 3, recovery: 13, damage: 5, range: 1.35, height: 'low',
    hitstun: 15, blockstun: 10, push: 0.15, step: 0.15, pose: 'lowPunch', crouch: true,
  },
  sweep: {
    startup: 14, active: 5, recovery: 24, damage: 10, range: 1.8, height: 'low',
    knockdown: true, blockstun: 14, push: 0.3, step: 0.15, pose: 'sweep', crouch: true,
  },
  jumpKick: {
    startup: 5, active: 10, recovery: 4, damage: 12, range: 1.7, height: 'mid',
    hitstun: 22, blockstun: 12, push: 0.5, step: 0, pose: 'jumpKick', air: true,
  },
  // grab (J + K together): unblockable, whiffs on crouching / airborne opponents, can be escaped by
  // pressing J + K within the first `tech` frames of the grab. On connect both fighters play a
  // synchronised shoulder throw (Fighter.throwStep): `len` frames, slam (damage) at frame `slam`.
  throw: {
    startup: 10, active: 3, recovery: 22, damage: 20, range: 1.1, height: 'mid', unblockable: true, throw: true,
    knockdown: true, blockstun: 0, push: 0, step: 0.12, pose: 'guard', len: 60, slam: 36, tech: 9,
  },
  // ------------------------------------------------------------ SPECIAL POWERS (U)
  agniMukka: { // VEER: flaming dash punch
    startup: 14, active: 8, recovery: 26, damage: 22, range: 1.45, height: 'mid', launch: 8.8,
    blockstun: 18, push: 0.8, step: 3.2, pose: 'agni', chip: 4, special: true,
    // share of `step` covered on each lunge frame 1..22 (normalised): a two-frame push-off, a flat sprint,
    // then braking into the punch so the run legs can plant and stop instead of skating at full speed
    stepProfile: [0.55, 0.85, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.75, 0.6, 0.45, 0.32, 0.2, 0.1],
    onFrame(f, opp, game) {
      if (f.mf === 1) game.fx('powerFlash', chest(f), f.def.accent);
      if (f.mf % 2 === 0 && f.mf <= 22) game.fx('fireBurst', f.partPos('rFist', new THREE.Vector3()), f.mf > 12 ? 0.5 : 0.3);
    },
  },
  chhayaVaar: { // KAAL: vanish + reappear behind, unblockable spin kick
    startup: 22, active: 5, recovery: 22, damage: 18, range: 1.6, height: 'mid', knockdown: true, unblockable: true,
    blockstun: 0, push: 0.6, step: 0.2, pose: 'chhaya', special: true,
    onFrame(f, opp, game) {
      if (f.mf === 1) { game.fx('powerFlash', chest(f), f.def.accent); }
      if (f.mf === 7) { game.fx('shadowPuff', chest(f)); f.rig.root.visible = false; }
      if (f.mf === 13) {
        const away = new THREE.Vector3(opp.pos.x - f.pos.x, 0, opp.pos.z - f.pos.z);
        if (away.lengthSq() < 1e-4) away.set(0, 0, 1);
        away.normalize();
        f.pos.set(opp.pos.x + away.x * 1.1, 0, opp.pos.z + away.z * 1.1);
        const r = Math.hypot(f.pos.x, f.pos.z), R = game.ringRadius - 0.2;
        if (r > R) { f.pos.x *= R / r; f.pos.z *= R / r; }
        f.lockedDir.set(opp.pos.x - f.pos.x, 0, opp.pos.z - f.pos.z).normalize();
        f.facing = Math.atan2(f.lockedDir.x, f.lockedDir.z);
        f.rig.root.visible = true;
        game.fx('shadowPuff', chest(f));
        game.audio?.whoosh();
      }
    },
  },
  vajraBaan: { // BIJLI: lightning orb projectile
    startup: 16, active: 1, recovery: 24, damage: 0, range: 0, height: 'mid', noHit: true,
    blockstun: 0, push: 0, step: 0, pose: 'vajra', special: true,
    projectile: { damage: 16, height: 'mid', hitstun: 24, blockstun: 14, push: 0.5, chip: 3, speed: 10, life: 1.4 },
    onFrame(f, opp, game) {
      if (f.mf === 1) game.fx('powerFlash', chest(f), f.def.accent);
      if (f.mf === 17) {
        const from = f.partPos('lFist', new THREE.Vector3()).add(f.partPos('rFist', new THREE.Vector3())).multiplyScalar(0.5);
        game.spawnProjectile(f, from, f.lockedDir.clone(), this.projectile);
      }
    },
  },
  bhookamp: { // GAJRAJ: hop + ground slam shockwave
    startup: 22, active: 4, recovery: 28, damage: 20, range: 0, radial: 3.3, height: 'low', knockdown: true,
    blockstun: 16, push: 0.9, step: 0.4, pose: 'slam', chip: 4, special: true,
    onFrame(f, opp, game) {
      if (f.mf === 1) game.fx('powerFlash', chest(f), f.def.accent);
      if (f.mf <= 22) f.pos.y = Math.sin(f.mf / 22 * Math.PI) * 0.7;
      if (f.mf === 23) {
        f.pos.y = 0;
        game.fx('shockwave', f.pos.clone().addScaledVector(f.lockedDir, 0.5), 3.3);
        game.shake = Math.max(game.shake, 0.3);
        game.audio?.thud(); game.audio?.hit(1);
      }
    },
  },
};

export const MOVE_LIST = [
  ['J', 'Jab'],
  ['J J J', 'Jab → Cross → Uppercut (launcher)'],
  ['J K', 'Jab → High kick (knockdown)'],
  ['K', 'Front kick'],
  ['K K', 'Front kick → Spin kick (knockdown)'],
  ['S + J', 'Low punch'],
  ['S + K', 'Sweep (knockdown)'],
  ['W then K', 'Jump kick'],
  ['J + K', 'Throw (close, unblockable; J + K to escape)'],
  ['U', 'SPECIAL POWER (needs half power bar)'],
  ['Q / E', 'Sidestep in / out (dodge)'],
  ['Hold back or L', 'Block high & mid'],
  ['Hold S + back / L', 'Block low'],
];
