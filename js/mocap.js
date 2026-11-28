import * as THREE from 'three';
import { BVHLoader } from 'three/addons/loaders/BVHLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

// Motion-captured kicks (CMU Graphics Lab Motion Capture Database, subject 135 karate; see
// assets/mocap/LICENSE.txt) retargeted at load time onto the UAL mannequin skeleton.
//
// Retarget: per bone, the mocap world rotation relative to the actor's T-pose (frame 0 of every
// file) is applied on top of the mannequin's T-pose (rest), after a per-bone rest correction that
// lines up the two skeletons' bone directions. Both skeletons are Y-up and face +Z in T-pose.
// The whole clip is yawed so the kick lands along +Z (the fighter's forward / lockedDir).
// Root motion: the pelvis keeps the actor's (scaled) height, but is placed horizontally so the
// support foot stays where it is in the game's fighting stance - the game moves the fighter.

const KICKS = {
  // first = source frame (120 fps) of trimmed frame 1, step = source frames per trimmed frame,
  // start/end = source frames of the part used (chamber -> extension -> re-chamber), side = kicking leg
  MC_FrontKick: { file: 'cmu135_04_front_kick.bvh', first: 316, step: 2, start: 336, end: 394, side: 'r' },
  MC_Roundhouse: { file: 'cmu135_07_roundhouse.bvh', first: 710, step: 2, start: 734, end: 800, side: 'r' },
  MC_SideKick: { file: 'cmu135_11_side_kick.bvh', first: 556, step: 2, start: 580, end: 642, side: 'r' },
  // strikes / specials (see assets/mocap/LICENSE.txt). eff = joint that strikes (impact detection +
  // clip yaw), imp = source frame of the impact (else: furthest horizontal reach of eff),
  // root: 'support' (default: support foot anchored on its stance spot), 'lock' (pelvis held where the
  // first frame puts it: the game moves the fighter), 'air' (as lock, pelvis height measured from the
  // lowest foot so the game's jump height carries the body), arms = the clip's arms are the strike (no guard pull)
  MC_Uppercut: { arms: true, file: 'cmu13_17_uppercut.bvh', first: 1281, step: 2, start: 1291, end: 1373, side: 'r', eff: 'RightHand', imp: 1321 },
  MC_Hook: { arms: true, file: 'cmu14_01_hook.bvh', first: 2813, step: 2, start: 2827, end: 2905, side: 'r', eff: 'RightHand', imp: 2857 },
  MC_Sweep: { arms: true, file: 'cmu85_04_sweep.bvh', first: 749, step: 2, start: 769, end: 841, side: 'r', eff: 'RightFoot', imp: 805 },
  MC_JumpKick: { file: 'cmu75_16_jump_kick.bvh', first: 213, step: 2, start: 225, end: 265, side: 'r', eff: 'RightFoot', root: 'air' },
  MC_Oizuki: { arms: true, file: 'cmu135_09_oizuki.bvh', first: 233, step: 2, start: 261, end: 351, side: 'r', eff: 'RightHand', imp: 305, root: 'lock' },
  // two-handed overhead ball throw (CMU 15_12, soccer-throw-in style) -> vajraBaan: the orb is raised
  // overhead, cocked behind the head and hurled forward (eff = both hands: their midpoint aims the clip)
  MC_OverheadThrow: { arms: true, file: 'cmu15_12_overhead_throw.bvh', first: 2441, step: 2, start: 2451, end: 2711, side: 'r', eff: ['LeftHand', 'RightHand'], imp: 2621 },
  MC_JumpSlam: { arms: true, file: 'cmu86_01_jump_slam.bvh', first: 673, step: 2, start: 689, end: 869, side: 'r', eff: 'RightHand', imp: 773, root: 'air' },
};

const MAP = {
  Hips: 'pelvis', LowerBack: 'spine_01', Spine: 'spine_02', Spine1: 'spine_03', Neck: 'neck_01', Head: 'Head',
};
for (const [S, s] of [['Left', 'l'], ['Right', 'r']]) Object.assign(MAP, {
  [`${S}Shoulder`]: `clavicle_${s}`, [`${S}Arm`]: `upperarm_${s}`, [`${S}ForeArm`]: `lowerarm_${s}`, [`${S}Hand`]: `hand_${s}`,
  [`${S}UpLeg`]: `thigh_${s}`, [`${S}Leg`]: `calf_${s}`, [`${S}Foot`]: `foot_${s}`, [`${S}ToeBase`]: `ball_${s}`,
});
// child joint that defines each bone's direction (source, target) for the rest-pose correction
const DIR = {
  LowerBack: ['Spine', 'spine_02'], Spine: ['Spine1', 'spine_03'], Spine1: ['Neck', 'neck_01'], Neck: ['Head', 'Head'],
};
for (const [S, s] of [['Left', 'l'], ['Right', 'r']]) Object.assign(DIR, {
  [`${S}Shoulder`]: [`${S}Arm`, `upperarm_${s}`], [`${S}Arm`]: [`${S}ForeArm`, `lowerarm_${s}`],
  [`${S}ForeArm`]: [`${S}Hand`, `hand_${s}`], [`${S}UpLeg`]: [`${S}Leg`, `calf_${s}`],
  [`${S}Leg`]: [`${S}Foot`, `foot_${s}`], [`${S}Foot`]: [`${S}ToeBase`, `ball_${s}`],
});

const V = THREE.Vector3, Q = THREE.Quaternion;
const wpos = o => o.getWorldPosition(new V());
const wquat = o => o.getWorldQuaternion(new Q());

export const MOCAP_INFO = {}; // clipName -> { impact (0..1 of the clip), side, duration, start/fps (source frame -> clip time) }

// clips: ASSETS.clips (reads stanceLegs / guardUp, adds MC_* clips); scene: mannequin glTF scene
export async function loadMocap(clips, scene) {
  const loader = new BVHLoader();
  const files = await Promise.all(Object.entries(KICKS).map(async ([name, cfg]) => {
    try { return [name, cfg, await loader.loadAsync(`assets/mocap/${cfg.file}`)]; } catch (e) {
      console.warn('mocap load failed', cfg.file, e); return null;
    }
  }));
  // target skeleton (separate clone, never rendered)
  const tgt = SkeletonUtils.clone(scene);
  const tb = {};
  tgt.traverse(o => { if (o.isBone) tb[o.name] = o; });
  const order = [];
  tgt.traverse(o => { if (o.isBone) order.push(o); });
  const restLocal = new Map(order.map(b => [b, b.quaternion.clone()]));
  const restPel = tb.pelvis.position.clone();
  const resetRest = () => { for (const b of order) b.quaternion.copy(restLocal.get(b)); tb.pelvis.position.copy(restPel); tgt.updateMatrixWorld(true); };
  resetRest();
  const tRestW = {}, tRestP = {};
  for (const b of order) { tRestW[b.name] = wquat(b); tRestP[b.name] = wpos(b); }
  const restPelH = tRestP.pelvis.y - Math.min(tRestP.ball_l.y, tRestP.foot_l.y - 0.09);
  // fighting-stance foot spots (model space) - the support foot is anchored there
  const stance = {};
  {
    const mx = new THREE.AnimationMixer(tgt), a = mx.clipAction(clips.stanceLegs);
    a.play(); mx.update(0); tgt.updateMatrixWorld(true);
    for (const s of ['l', 'r']) stance[s] = wpos(tb[`foot_${s}`]);
    a.stop(); mx.uncacheRoot(tgt);
  }
  // constant fists for the fingers (the mocap hands are flat)
  const fingers = (clips.guardUp?.tracks ?? []).filter(t => /^(index|middle|ring|pinky|thumb)_/.test(t.name) && t.name.endsWith('.quaternion'));

  for (const f of files) {
    if (!f) continue;
    const [name, cfg, res] = f;
    try {
      const clip = retarget(name, cfg, res);
      if (clip) clips[name] = clip;
    } catch (e) { console.warn('mocap retarget failed', name, e); }
  }

  function retarget(name, cfg, res) {
    const sb = {};
    for (const b of res.skeleton.bones) sb[b.name] = b;
    const sRoot = res.skeleton.bones[0];
    const mixer = new THREE.AnimationMixer(sRoot);
    const act = mixer.clipAction(res.clip); act.play();
    const dt = res.clip.tracks[0].times[1] - res.clip.tracks[0].times[0];
    const nT = res.clip.tracks[0].times.length;
    const at = k => { act.time = k * dt; mixer.update(0); sRoot.updateMatrixWorld(true); };
    const kOf = src => Math.round((src - cfg.first) / cfg.step) + 1; // source frame -> trimmed frame
    const k0 = Math.max(1, kOf(cfg.start)), k1 = Math.min(nT - 1, kOf(cfg.end));
    const kick = cfg.side, sup = kick === 'r' ? 'l' : 'r', K = kick === 'r' ? 'Right' : 'Left', S = kick === 'r' ? 'Left' : 'Right';
    // T-pose reference
    at(0);
    const sT = {}, sTp = {};
    for (const b of res.skeleton.bones) { sT[b.name] = wquat(b); sTp[b.name] = wpos(b); }
    const srcFloor = Math.min(sTp.LeftToeBase.y, sTp.RightToeBase.y);
    const scale = restPelH / (sTp.Hips.y - srcFloor);
    // rest correction: rotate the mannequin bone's T-pose direction onto the actor's
    const corr = {};
    for (const [sn, tn] of Object.entries(MAP)) {
      const d = DIR[sn];
      corr[sn] = new Q();
      if (!d || !tb[d[1]] || !sb[d[0]]) continue;
      const ds = sTp[d[0]].clone().sub(sTp[sn]).normalize();
      const dtg = tRestP[d[1]].clone().sub(tRestP[tn]).normalize();
      corr[sn].setFromUnitVectors(dtg, ds);
    }
    // impact = frame of furthest kicking-ankle reach along the kick direction; the clip is yawed so
    // that direction (hips -> ankle at impact, horizontal) becomes +Z
    let kImp = k0, best = -Infinity, dir = null;
    const effs = [cfg.eff ?? `${K}Foot`].flat().map(n => sb[n]); // (several joints: their midpoint)
    const effPos = () => effs.reduce((a, j) => a.add(wpos(j)), new V()).multiplyScalar(1 / effs.length);
    for (let k = k0; k <= k1; k++) {
      at(k);
      const d = effPos().sub(wpos(sb.Hips)); d.y = 0;
      const reach = cfg.imp != null ? (k === kOf(cfg.imp) ? 1 : -1) : d.length();
      if (reach > best) { best = reach; kImp = k; dir = d.normalize(); }
    }
    const footUp = sTp.LeftFoot.y - sTp.LeftToeBase.y; // ankle height above the toe in the T-pose
    let lockXZ = null;
    const yaw = new Q().setFromUnitVectors(dir, new V(0, 0, 1));
    const names = Object.keys(MAP).filter(n => sb[n] && tb[MAP[n]]);
    const tracks = {}; // bone -> flat quaternion values
    const pel = [];
    const times = [];
    const prevQ = {};
    const tmp = new Q();
    for (let k = k0; k <= k1; k++) {
      at(k);
      times.push((k - k0) * dt);
      resetRest();
      // world target rotations, applied parent-first
      for (const b of order) {
        const sn = names.find(n => MAP[n] === b.name);
        if (!sn) { b.updateMatrixWorld(true); continue; }
        const w = yaw.clone().multiply(wquat(sb[sn])).multiply(tmp.copy(sT[sn]).invert()).multiply(corr[sn]).multiply(tRestW[b.name]);
        const pw = wquat(b.parent);
        b.quaternion.copy(pw.invert().multiply(w));
        b.updateMatrixWorld(true);
      }
      // pelvis: actor height (scaled), horizontally anchored on the support foot's stance spot
      let floor = srcFloor;
      if (cfg.root === 'air') {
        floor = Math.min(wpos(sb.LeftToeBase).y, wpos(sb.RightToeBase).y, wpos(sb.LeftFoot).y - footUp, wpos(sb.RightFoot).y - footUp);
        floor = Math.max(floor, srcFloor);
      }
      const hipY = (wpos(sb.Hips).y - floor) * scale;
      const p = new V(0, hipY, 0);
      tb.pelvis.position.copy(tb.pelvis.parent.worldToLocal(p.clone()));
      tgt.updateMatrixWorld(true);
      if (lockXZ) { p.x = lockXZ.x; p.z = lockXZ.z; } else {
        const fs = wpos(tb[`foot_${sup}`]);
        p.x += stance[sup].x - fs.x; p.z += stance[sup].z - fs.z;
        if (cfg.root === 'lock' || cfg.root === 'air') lockXZ = p.clone();
      }
      tb.pelvis.position.copy(tb.pelvis.parent.worldToLocal(p.clone()));
      pel.push(...tb.pelvis.position.toArray());
      for (const n of names) {
        const tn = MAP[n], q = tb[tn].quaternion;
        if (prevQ[tn] && prevQ[tn].dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
        (prevQ[tn] ??= new Q()).copy(q);
        (tracks[tn] ??= []).push(q.x, q.y, q.z, q.w);
      }
    }
    resetRest();
    mixer.uncacheRoot(sRoot);
    const out = [new THREE.VectorKeyframeTrack('pelvis.position', times, pel)];
    for (const [tn, v] of Object.entries(tracks)) out.push(new THREE.QuaternionKeyframeTrack(`${tn}.quaternion`, times, v));
    for (const t of fingers) {
      const v = t.values.slice(0, 4);
      out.push(new THREE.QuaternionKeyframeTrack(t.name, [0, times[times.length - 1]], [...v, ...v]));
    }
    const clip = new THREE.AnimationClip(name, times[times.length - 1], out);
    MOCAP_INFO[name] = { impact: (kImp - k0) / (k1 - k0), side: kick, arms: !!cfg.arms, duration: clip.duration, start: cfg.first + (k0 - 1) * cfg.step, fps: 120 };
    return clip;
  }
}
