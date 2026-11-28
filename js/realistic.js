import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { detailMaps } from './textures.js';
import { addShellHair, updateShellHair } from './hair.js';
import { applyCostume } from './costume.js';
import { SkinPhysics } from './physics.js';
import { prepareShape, SHAPE_DECL, SHAPE_NORMAL, SHAPE_VERTEX } from './garments.js';
const detailMapsSafe = () => { try { return detailMaps(); } catch { return null; } };

// Photo-textured human avatars (Microsoft Rocketbox, MIT licence) skinned on top of the
// animated mannequin: every frame each avatar bone copies the mannequin bone's rotation
// (rest-pose aligned), so all existing clips / kicks / foot pinning drive the realistic body.

const SIDE = { l: 'L', r: 'R' };
function boneMap() {
  const m = {
    pelvis: 'Bip01 Pelvis', spine_01: 'Bip01 Spine', spine_02: 'Bip01 Spine1', spine_03: 'Bip01 Spine2',
    neck_01: 'Bip01 Neck', Head: 'Bip01 Head',
  };
  for (const [s, S] of Object.entries(SIDE)) {
    Object.assign(m, {
      [`clavicle_${s}`]: `Bip01 ${S} Clavicle`, [`upperarm_${s}`]: `Bip01 ${S} UpperArm`,
      [`lowerarm_${s}`]: `Bip01 ${S} Forearm`, [`hand_${s}`]: `Bip01 ${S} Hand`,
      [`thigh_${s}`]: `Bip01 ${S} Thigh`, [`calf_${s}`]: `Bip01 ${S} Calf`, [`foot_${s}`]: `Bip01 ${S} Foot`,
      [`ball_${s}`]: `Bip01 ${S} Toe0`,
      [`thumb_01_${s}`]: `Bip01 ${S} Finger0`, [`thumb_02_${s}`]: `Bip01 ${S} Finger01`, [`thumb_03_${s}`]: `Bip01 ${S} Finger02`,
    });
    ['index', 'middle', 'ring', 'pinky'].forEach((f, i) => {
      m[`${f}_01_${s}`] = `Bip01 ${S} Finger${i + 1}`;
      m[`${f}_02_${s}`] = `Bip01 ${S} Finger${i + 1}1`;
      m[`${f}_03_${s}`] = `Bip01 ${S} Finger${i + 1}2`;
    });
  }
  return m;
}
const MAP = Object.fromEntries(Object.entries(boneMap()).map(([k, v]) => [k, v.replace(/ /g, '_')]));
// child used to define each bone's direction (for rest-pose alignment)
const DIR_CHILD = {
  pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'Head',
};
for (const s of ['l', 'r']) Object.assign(DIR_CHILD, {
  [`clavicle_${s}`]: `upperarm_${s}`, [`upperarm_${s}`]: `lowerarm_${s}`, [`lowerarm_${s}`]: `hand_${s}`,
  [`hand_${s}`]: `middle_01_${s}`, [`thigh_${s}`]: `calf_${s}`, [`calf_${s}`]: `foot_${s}`, [`foot_${s}`]: `ball_${s}`,
  [`thumb_01_${s}`]: `thumb_02_${s}`, [`thumb_02_${s}`]: `thumb_03_${s}`,
  [`index_01_${s}`]: `index_02_${s}`, [`index_02_${s}`]: `index_03_${s}`,
  [`middle_01_${s}`]: `middle_02_${s}`, [`middle_02_${s}`]: `middle_03_${s}`,
  [`ring_01_${s}`]: `ring_02_${s}`, [`ring_02_${s}`]: `ring_03_${s}`,
  [`pinky_01_${s}`]: `pinky_02_${s}`, [`pinky_02_${s}`]: `pinky_03_${s}`,
});

// 1x1 transparent TGA so FBXLoader's own texture requests resolve silently
const BLANK_TGA = 'data:application/octet-stream;base64,' + btoa(String.fromCharCode(
  0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 32, 8, 0, 0, 0, 0));

const AVATARS = {};
const texLoader = new THREE.TextureLoader();
const tex = (url, srgb) => {
  const t = texLoader.load(url);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

export async function loadAvatars(list, onProgress) {
  const manager = new THREE.LoadingManager();
  manager.setURLModifier(u => (/\.tga$/i.test(u) ? BLANK_TGA : u));
  const loader = new FBXLoader(manager);
  let done = 0;
  await Promise.all(list.map(async id => {
    const base = `assets/avatars/${id}/`;
    const fbx = await loader.loadAsync(base + id + '.fbx');
    const meta = await (await fetch(base + 'textures.json')).json();
    AVATARS[id] = { fbx, meta, base };
    onProgress?.(++done / list.length);
  }));
}
export const hasAvatar = id => !!AVATARS[id];

function makeMaterials(av, look) {
  const out = {};
  for (const [part, t] of Object.entries(av.meta.parts)) {
    const m = new THREE.MeshPhysicalMaterial({
      map: tex(av.base + t.color, true),
      normalMap: t.normal ? tex(av.base + t.normal) : null,
      roughnessMap: t.rough ? tex(av.base + t.rough) : null,
      roughness: 1, metalness: 0,
      sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x6a4a3a),
      clearcoat: look?.sweat ?? 0.2, clearcoatRoughness: 0.45,
      transparent: !!t.alpha, alphaTest: t.alpha ? 0.35 : 0, side: t.alpha ? THREE.DoubleSide : THREE.FrontSide,
    });
    if (t.alpha) m.alphaMap = tex(av.base + t.alpha);
    m.normalScale.set(1, -1);
    out[part] = m;
  }
  return out;
}

export class RealSkin {
  constructor(body, id, look) {
    const av = AVATARS[id];
    this.body = body;
    this.model = SkeletonUtils.clone(av.fbx);
    this.mats = [];
    const mats = makeMaterials(av, look);
    this.model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      const pick = name => {
        const n = (name || '').toLowerCase();
        const key = Object.keys(mats).find(k => n.includes(k)) ?? 'body';
        return mats[key] ?? Object.values(mats)[0];
      };
      o.material = Array.isArray(o.material) ? o.material.map(mm => pick(mm.name)) : pick(o.material.name);
    });
    this.mats = Object.values(mats);
    this.partMats = mats;   // { body, head, opacity? } MeshPhysicalMaterials (map, normalMap, roughnessMap)
    this.avatarBase = av.base;

    // fit the avatar to the mannequin's size and put it under the same root
    body.model.parent.add(this.model);
    this.model.updateMatrixWorld(true);
    this.bones = {};
    this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    const bb = new THREE.Box3().setFromObject(this.model, true);
    const srcH = body.restHeight ?? 1.82;
    const k = srcH / Math.max(0.01, bb.max.y - bb.min.y);
    this.model.scale.multiplyScalar(k);
    this.model.position.y -= bb.min.y * k;
    this.model.updateMatrixWorld(true);

    this.setupRetarget();
    try { this.phys = new SkinPhysics(this, id); } catch (e) { console.warn('physics failed', e); }
    // (bone-scale bulk disabled: shears retargeted limbs)
    try { prepareShape(this, id); } catch (e) { console.warn('garment shape setup failed', e); }
    try { applyCostume(this, id, look); } catch (e) { console.warn('costume failed', e); }
    this.setupMuscles(look?.muscle ?? 0.6);
    this.setupFace();
    if (look?.gear && look.gear.enabled) this.addGloves(look.gear);
    this.addSkinShading();
    try { addShellHair(this, id, look); } catch (e) { console.warn('hair failed', e); }
    body.model.traverse(o => { if (o.isMesh) o.visible = false; });   // hide the mannequin, keep its skeleton
    for (const c of body.accessories ?? []) c.visible = false;
  }

  // thicken limbs/torso around each bone's length axis (muscle mass), undoing it on children
  applyBulk(b) {
    if (!b || b === 1) return;
    const plan = {
      Bip01_Spine1: 1 + (b - 1) * 0.6, Bip01_Spine2: 1 + (b - 1) * 0.8, Bip01_Neck: 1 + (b - 1) * 0.7,
      Bip01_L_UpperArm: b, Bip01_R_UpperArm: b, Bip01_L_Forearm: 1 + (b - 1) * 0.7, Bip01_R_Forearm: 1 + (b - 1) * 0.7,
      Bip01_L_Thigh: 1 + (b - 1) * 0.8, Bip01_R_Thigh: 1 + (b - 1) * 0.8, Bip01_L_Calf: 1 + (b - 1) * 0.6, Bip01_R_Calf: 1 + (b - 1) * 0.6,
    };
    const along = bone => {
      const c = bone.children.find(ch => ch.isBone);
      if (!c) return 'x';
      const p = c.position; const ax = Math.abs(p.x), ay = Math.abs(p.y), az = Math.abs(p.z);
      return ax >= ay && ax >= az ? 'x' : ay >= az ? 'y' : 'z';
    };
    const world = {};
    for (const [n, f] of Object.entries(plan)) {
      const bone = this.bones[n]; if (!bone) continue;
      const a = along(bone);
      // accumulated scale from scaled ancestors (approx.: same length axis)
      let inherit = 1, p = bone.parent;
      while (p && p.isBone) { if (world[p.name]) inherit *= world[p.name]; p = p.parent; }
      const k = f / inherit;
      bone.scale.set(a === 'x' ? 1 : k, a === 'y' ? 1 : k, a === 'z' ? 1 : k);
      world[n] = f;
    }
    // keep hands, feet and head at natural size
    for (const n of ['Bip01_L_Hand', 'Bip01_R_Hand', 'Bip01_L_Foot', 'Bip01_R_Foot', 'Bip01_Head', 'Bip01_L_Clavicle', 'Bip01_R_Clavicle']) {
      const bone = this.bones[n]; if (!bone) continue;
      let inherit = 1, p = bone.parent;
      while (p && p.isBone) { if (world[p.name]) inherit *= world[p.name]; p = p.parent; }
      if (inherit !== 1) bone.scale.setScalar(1 / inherit);
    }
  }

  // MMA gloves / hand wraps attached to the hand bones
  addGloves(gear) {
    const ws = this.model.getWorldScale(new THREE.Vector3()).x / Math.max(1e-6, this.model.parent.getWorldScale(new THREE.Vector3()).x);
    const u = 1 / ws;
    const D = detailMapsSafe();
    const leather = new THREE.MeshPhysicalMaterial({ color: gear.glove, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.35, normalMap: D?.clothNormal ?? null, normalScale: new THREE.Vector2(0.4, 0.4) });
    const wrap = new THREE.MeshStandardMaterial({ color: gear.wrap, roughness: 0.9, normalMap: D?.clothNormal ?? null });
    this.mats.push(leather, wrap);
    for (const S of ['L', 'R']) {
      const hand = this.bones[`Bip01_${S}_Hand`], mid = this.bones[`Bip01_${S}_Finger2`], idx = this.bones[`Bip01_${S}_Finger1`], pky = this.bones[`Bip01_${S}_Finger4`];
      if (!hand || !mid) continue;
      const dir = mid.position.clone().normalize();               // wrist -> knuckles in hand space
      const across = (idx && pky) ? idx.position.clone().sub(pky.position).normalize() : new THREE.Vector3(0, 0, 1);
      const palm = new THREE.Vector3().crossVectors(dir, across).normalize();
      const len = mid.position.length();
      const basis = new THREE.Matrix4().makeBasis(across, dir, palm);
      const q = new THREE.Quaternion().setFromRotationMatrix(basis);
      if (gear.gloves) {
        const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.036 * u, 0.05 * u, 6, 14), leather);
        pad.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
        pad.position.copy(dir).multiplyScalar(len * 1.05).addScaledVector(palm, -0.012 * u);
        pad.scale.set(1, 1, 0.75);
        const back = new THREE.Mesh(new THREE.SphereGeometry(0.045 * u, 14, 10), leather);
        back.quaternion.copy(q); back.position.copy(dir).multiplyScalar(len * 0.5).addScaledVector(palm, -0.01 * u);
        back.scale.set(1.05, 1.15, 0.55);
        for (const m of [pad, back]) { m.castShadow = true; hand.add(m); }
      }
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.041 * u, 0.038 * u, 0.085 * u, 16), gear.gloves ? leather : wrap);
      cuff.quaternion.copy(q); cuff.position.copy(dir).multiplyScalar(-0.01 * u);
      cuff.castShadow = true; hand.add(cuff);
    }
  }

  // facial bones (jaw, brows, lids) driven procedurally for expressions
  setupFace() {
    const ws = this.model.getWorldScale(new THREE.Vector3()).x / Math.max(1e-6, this.model.parent.getWorldScale(new THREE.Vector3()).x);
    this.faceUnit = 1 / ws; // metres -> bone-local units (approx.)
    this.face = {};
    for (const n of ['Bip01_MJaw', 'Bip01_LInnerEyebrow', 'Bip01_RInnerEyebrow', 'Bip01_MMiddleEyebrow', 'Bip01_LOuterEyebrow',
      'Bip01_ROuterEyebrow', 'Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop', 'Bip01_LEyeBlinkBottom', 'Bip01_REyeBlinkBottom',
      'Bip01_LMouthCorner', 'Bip01_RMouthCorner', 'Bip01_MUpperLip', 'Bip01_MBottomLip']) {
      const b = this.bones[n];
      if (b) this.face[n] = { b, q: b.quaternion.clone(), p: b.position.clone() };
    }
    this.expr = { jaw: 0, brow: 0, blink: 0, snarl: 0 };
    this.cfg = window.__faceCfg ?? FACE_CFG;
  }

  applyFace() {
    const F = this.face, e = this.expr, c = this.cfg, u = this.faceUnit;
    const rot = (n, axis, ang) => { const f = F[n]; if (!f) return; f.b.quaternion.copy(f.q).multiply(_qf.setFromAxisAngle(axis, ang)); };
    const mov = (n, dir, m) => { const f = F[n]; if (!f) return; f.b.position.copy(f.p).addScaledVector(dir, m * u); };
    rot('Bip01_MJaw', c.jawAxis, e.jaw * c.jawMax);
    for (const n of ['Bip01_LInnerEyebrow', 'Bip01_RInnerEyebrow', 'Bip01_MMiddleEyebrow']) mov(n, c.browDir, e.brow * 0.006);
    for (const n of ['Bip01_LOuterEyebrow', 'Bip01_ROuterEyebrow']) mov(n, c.browDir, e.brow * 0.002);
    for (const n of ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop']) mov(n, c.lidDir, e.blink * 0.009 + e.brow * 0.002);
    for (const n of ['Bip01_LEyeBlinkBottom', 'Bip01_REyeBlinkBottom']) mov(n, c.lidDir, -e.blink * 0.003);
    for (const n of ['Bip01_LMouthCorner', 'Bip01_RMouthCorner']) mov(n, c.browDir, e.snarl * 0.003);
    mov('Bip01_MUpperLip', c.lidDir, -e.snarl * 0.003);
  }

  // muscle mass: per-bone inflation along the skinned normal (no bone scaling, so no shear)
  setupMuscles(amount) {
    let mesh = null;
    this.model.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    if (!mesh) return;
    const names = mesh.skeleton.bones.map(b => b.name);
    const ws = mesh.getWorldScale(new THREE.Vector3()).x / Math.max(1e-6, this.model.parent.getWorldScale(new THREE.Vector3()).x);
    const M = { // metres of extra thickness at full amount
      Bip01_Spine2: 0.016, Bip01_Spine1: 0.009, Bip01_Spine: 0.004, Bip01_Neck: 0.012, Bip01_Pelvis: 0.003,
      Bip01_L_Clavicle: 0.012, Bip01_R_Clavicle: 0.012, Bip01_L_UpperArm: 0.015, Bip01_R_UpperArm: 0.015,
      Bip01_L_Forearm: 0.008, Bip01_R_Forearm: 0.008, Bip01_L_Thigh: 0.012, Bip01_R_Thigh: 0.012,
      Bip01_L_Calf: 0.008, Bip01_R_Calf: 0.008,
    };
    this.inflate = new Float32Array(names.length).map((_, i) => (M[names[i]] ?? 0) * amount / ws);
    this.boneCount = names.length;
  }

  // subsurface-ish warm rim on skin-coloured texels + extra sheen; keeps realism under the storm light
  addSkinShading() {
    const inf = this.inflate, N = this.boneCount, shapeU = this.shapeU;
    const D = detailMapsSafe();
    for (const m of this.mats) {
      m.onBeforeCompile = sh => {
        if (shapeU) {
          // garment silhouette (garments.js): loose trousers / sleeves / vest bulk
          sh.uniforms.uShape = shapeU;
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\n${SHAPE_DECL}`)
            .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>\n${SHAPE_NORMAL}`)
            .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n${SHAPE_VERTEX}`);
        }
        if (D) {
          // micro detail: woven fabric on cloth texels, pores on skin (costume clearcoat map marks skin)
          sh.uniforms.uDetCloth = { value: D.clothNormal };
          sh.uniforms.uDetSkin = { value: D.skinNormal };
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform sampler2D uDetCloth, uDetSkin;`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
              #if defined( USE_NORMALMAP_TANGENTSPACE ) && defined( USE_CLEARCOATMAP )
              {
                float skinT = smoothstep(0.22, 0.4, texture2D(clearcoatMap, vClearcoatMapUv).r);
                vec2 dc = texture2D(uDetCloth, vNormalMapUv * 34.0).xy * 2.0 - 1.0;
                vec2 ds = texture2D(uDetSkin, vNormalMapUv * 22.0).xy * 2.0 - 1.0;
                vec2 dn = mix(dc * 0.32, ds * 0.18, skinT);
                normal = normalize(normal + tbn * vec3(dn, 0.0));
              }
              #endif`);
        }
        if (inf) {
          sh.uniforms.uInf = { value: Array.from(inf) };
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>\nuniform float uInf[${N}];`)
            .replace('#include <skinning_vertex>', `#include <skinning_vertex>
              #ifdef USE_SKINNING
              float infl = uInf[int(skinIndex.x)] * skinWeight.x + uInf[int(skinIndex.y)] * skinWeight.y
                         + uInf[int(skinIndex.z)] * skinWeight.z + uInf[int(skinIndex.w)] * skinWeight.w;
              transformed += normalize(objectNormal) * infl;
              #endif`);
        }
        sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
          float ndv = saturate(dot(normalize(normal), normalize(vViewPosition)));
          float rim = pow(1.0 - ndv, 3.0);
          vec3 c = diffuseColor.rgb;
          float skinish = smoothstep(0.02, 0.12, c.r - c.b) * smoothstep(0.0, 0.08, c.r - c.g * 0.9);
          #ifdef USE_CLEARCOAT
          skinish *= smoothstep(0.22, 0.4, material.clearcoat); // costume clearcoat map marks skin texels
          #endif
          outgoingLight += c * vec3(1.0, 0.45, 0.32) * (0.04 + 0.32 * rim) * skinish;
          outgoingLight += rim * vec3(0.32, 0.42, 0.58) * 0.08 * (1.0 - skinish);
          #include <opaque_fragment>`);
      };
      m.needsUpdate = true;
    }
  }

  // model-space rest rotations for both skeletons + per-bone alignment
  setupRetarget() {
    const b = this.body;
    const srcRoot = b.model, tgtRoot = this.model;
    const sRest = b.restPose();                     // { name: {q, p} } in mannequin model space (T-pose)
    const invT = tgtRoot.getWorldQuaternion(new THREE.Quaternion()).invert();
    const tRestQ = {}, tRestP = {};
    for (const [n, bone] of Object.entries(this.bones)) {
      tRestQ[n] = invT.clone().multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
      tRestP[n] = tgtRoot.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
    }
    this.pairs = [];
    this.aligned = {};
    const mapped = new Set();
    for (const [s, t] of Object.entries(MAP)) {
      if (!this.bones[t] || !sRest[s]) continue;
      mapped.add(t);
      let align = new THREE.Quaternion();
      const c = DIR_CHILD[s];
      if (c && MAP[c] && this.bones[MAP[c]] && sRest[c]) {
        const sd = sRest[c].p.clone().sub(sRest[s].p).normalize();
        const td = tRestP[MAP[c]].clone().sub(tRestP[t]).normalize();
        align.setFromUnitVectors(td, sd);
      } else if (this.aligned[this.parentMapped(s)]) {
        align.copy(this.alignOf[this.parentMapped(s)] ?? new THREE.Quaternion());
      }
      (this.alignOf ??= {})[s] = align;
      // target rest expressed as if it were in the source's (T-)pose
      this.aligned[s] = align.clone().multiply(tRestQ[t]);
      this.pairs.push([s, t, sRest[s].q.clone().invert()]);
    }
    this.mapped = mapped;
    // hip height ratio for pelvis translation
    this.hipRatio = tRestP['Bip01_Pelvis'].y / Math.max(0.01, sRest.pelvis.p.y);
    this.tgtPelvisRest = tRestP['Bip01_Pelvis'].clone();
    this.srcPelvisRest = sRest.pelvis.p.clone();
    // DFS order of target bones
    this.order = [];
    const visit = o => { if (o.isBone) this.order.push(o); o.children.forEach(visit); };
    visit(this.model);
    this.bySrc = Object.fromEntries(this.pairs.map(([s, t, inv]) => [t, { s, inv }]));
  }

  parentMapped(s) {
    let bone = this.body.bones[s]?.parent;
    while (bone && bone.isBone) { if (MAP[bone.name]) return bone.name; bone = bone.parent; }
    return null;
  }

  // avatar-level foot lock. The Rocketbox legs/feet differ in proportion from the mannequin's, so
  // copied rotations alone leave the visible feet sliding / floating / sinking a few cm. Per leg:
  // the foot takes the mannequin foot's rotation relative to rest (flat stays flat, rather than the
  // bone-direction alignment that pitches the avatar's longer foot), then a 2-bone IK (thigh/calf)
  // puts the avatar ankle where the mannequin's is: exactly in world x/z and on the floor at the
  // avatar's own ankle height while that foot is planted, scaled by leg length about the hip in the air.
  // forearm twist distribution. Rocketbox arms have no twist bones, so pronation copied onto the
  // forearm bone twists the whole forearm skin about the elbow (pinched / wrung elbows on punches and
  // in the guard). Move part of the forearm's twist (about its own axis, relative to the upper arm's
  // bind-pose relation) down to the wrist so elbow and wrist share the total forearm-axis twist;
  // the hand keeps its world orientation.
  spreadTwist(share = 0.5) {
    const T = this._tw ??= (() => {
      let mesh = null;
      this.model.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
      if (!mesh) return [];
      const bindQ = bone => {
        const i = mesh.skeleton.bones.indexOf(bone);
        return i < 0 ? null : new THREE.Quaternion().setFromRotationMatrix(mesh.skeleton.boneInverses[i].clone().invert());
      };
      const out = [];
      for (const S of Object.values(SIDE)) {
        const ua = this.bones[`Bip01_${S}_UpperArm`], fa = this.bones[`Bip01_${S}_Forearm`], h = this.bones[`Bip01_${S}_Hand`];
        if (!ua || !fa || !h || fa.parent !== ua || h.parent !== fa) continue;
        const qu = bindQ(ua), qf = bindQ(fa), qh = bindQ(h), mid = this.bones[`Bip01_${S}_Finger2`];
        if (!qu || !qf || !qh || !mid) continue;
        out.push({ fa, h, rest: qu.invert().multiply(qf), restH: qf.clone().invert().multiply(qh),
          ax: h.position.clone().normalize(), axH: mid.position.clone().normalize() });
      }
      return out;
    })();
    for (const A of T) {
      A.fa.updateMatrixWorld(true);
      // forearm rotation relative to its bind relation with the upper arm, in forearm space
      const twist = (rest, q, ax) => {
        const d = _tq1.copy(rest).invert().multiply(q);
        if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
        return 2 * Math.atan2(d.x * ax.x + d.y * ax.y + d.z * ax.z, d.w);
      };
      const tw = twist(A.rest, A.fa.quaternion, A.ax), twH = twist(A.restH, A.h.quaternion, A.axH);
      const corr = share * (tw + twH) - tw;
      if (Math.abs(corr) < 0.02) continue;
      const handW = A.h.getWorldQuaternion(_tq2);
      A.fa.quaternion.multiply(_tq3.setFromAxisAngle(A.ax, corr));
      A.fa.updateMatrixWorld(true);
      setWorldQ(A.h, handW);
    }
  }

  lockFeet() {
    const b = this.body, F = this._fl ??= this.footLockSetup();
    if (!F) return;
    this.model.updateMatrixWorld(true);
    const srcRootQinv = _q0.copy(b.model.getWorldQuaternion(_q0)).invert();
    const tgtRootQ = this.model.getWorldQuaternion(_q1);
    const ss = THREE.MathUtils.smoothstep;
    for (const S of F.legs) {
      const mHip = b.bones[S.s.th].getWorldPosition(_fa), mKnee = b.bones[S.s.ca].getWorldPosition(_fb);
      const mAnk = b.bones[S.s.ft].getWorldPosition(_fc);
      const mLeg = mHip.distanceTo(mKnee) + mKnee.distanceTo(mAnk);
      const aHip = S.th.getWorldPosition(_fd), aKnee = S.ca.getWorldPosition(_fe), aAnk = S.ft.getWorldPosition(_ff);
      const l1 = aHip.distanceTo(aKnee), l2 = aKnee.distanceTo(aAnk);
      // planted: the mannequin foot's lowest landmark (ball / ankle vs their flat rest heights) near the
      // floor; `lift` = ankle height that the foot's own pitch adds (heel up on the ball, toes up)
      const rs = b.model.getWorldScale(_fh).y, R = b.restPose();
      const ankUp = mAnk.y - R[S.s.ft].p.y * rs;
      const low = Math.min(b.bones[S.s.ball].getWorldPosition(_fh).y - R[S.s.ball].p.y * rs, ankUp);
      const lift = Math.max(0, ankUp - low);
      const pw = ss((mHip.y - mAnk.y) / mLeg, 0.3, 0.5) * (1 - ss(low, 0.025, 0.08));
      const tgt = _fg.copy(mAnk).sub(mHip).multiplyScalar((l1 + l2) / mLeg).add(aHip);
      if (pw > 0) tgt.lerp(_fh.set(mAnk.x, F.aFlat + lift, mAnk.z), pw);
      // foot / toe world rotations: mannequin rotation from rest applied to the avatar's rest
      const rot = (sn, out) => out.copy(tgtRootQ).multiply(_q2.copy(srcRootQinv).multiply(b.bones[sn].getWorldQuaternion(_q3))).multiply(S.rest[sn]);
      const fq = rot(S.s.ft, _fq1), tq = S.toe ? rot(S.s.ball, _fq2) : null;
      // 2-bone IK, knee kept in its current bending plane
      const u = _fa.copy(tgt).sub(aHip);
      const d = THREE.MathUtils.clamp(u.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.9995);
      u.normalize();
      const v = _fb.copy(aKnee).sub(aHip); v.addScaledVector(u, -v.dot(u));
      if (v.lengthSq() > 1e-10) {
        v.normalize();
        const c1 = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s1 = Math.sqrt(Math.max(0, 1 - c1 * c1));
        const knee = _fc.copy(aHip).addScaledVector(u, l1 * c1).addScaledVector(v, l1 * s1);
        aimWorld(S.th, S.ca, _fe.copy(knee).sub(aHip).normalize());
        aimWorld(S.ca, S.ft, _fe.copy(aHip).addScaledVector(u, d).sub(knee).normalize());
      }
      setWorldQ(S.ft, fq);
      if (tq) setWorldQ(S.toe, tq);
    }
  }

  footLockSetup() {
    const B = this.bones, legs = [];
    for (const [s, S] of Object.entries(SIDE)) {
      const th = B[`Bip01_${S}_Thigh`], ca = B[`Bip01_${S}_Calf`], ft = B[`Bip01_${S}_Foot`], toe = B[`Bip01_${S}_Toe0`];
      if (!th || !ca || !ft || ca.parent !== th || ft.parent !== ca) return null;
      const names = { th: `thigh_${s}`, ca: `calf_${s}`, ft: `foot_${s}`, ball: `ball_${s}` };
      const rest = {};
      for (const sn of [names.ft, names.ball]) {
        const t = MAP[sn], info = this.bySrc[t];
        if (!info) continue;
        // inv(source rest) * target rest (model space), i.e. the alignment without the direction match
        rest[sn] = info.inv.clone().multiply(this.alignOf[sn].clone().invert().multiply(this.aligned[sn]));
      }
      if (!rest[names.ft]) return null;
      legs.push({ s: names, th, ca, ft, toe: toe && toe.parent === ft && rest[names.ball] ? toe : null, rest });
    }
    // the avatar's ankle height above its soles, from the bind (T-)pose of the body mesh, as a fraction
    // of its height (the avatar is fitted to the mannequin's rest height)
    let mesh = null;
    this.model.traverse(o => { if (o.isSkinnedMesh && !mesh) mesh = o; });
    if (!mesh) return null;
    const pos = mesh.geometry.attributes.position, v = new THREE.Vector3();
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pos.count; i++) { const y = v.fromBufferAttribute(pos, i).applyMatrix4(mesh.bindMatrix).y; if (y < lo) lo = y; if (y > hi) hi = y; }
    const bi = mesh.skeleton.bones.indexOf(legs[0].ft);
    if (bi < 0 || !(hi > lo)) return null;
    const ank = v.setFromMatrixPosition(mesh.skeleton.boneInverses[bi].clone().invert()).y;
    return { legs, aFlat: (ank - lo) / (hi - lo) * (this.body.restHeight ?? 1.82) };
  }

  update() {
    const b = this.body;
    const srcRootQinv = b.model.getWorldQuaternion(_q0).invert();
    b.model.updateMatrixWorld(true);
    this.model.updateMatrixWorld(true);
    const tgtRootQ = this.model.getWorldQuaternion(_q1);
    const modelQ = new Map();
    for (const bone of this.order) {
      const parent = bone.parent;
      const pq = parent.isBone ? modelQ.get(parent) : _id;
      const info = this.bySrc[bone.name];
      if (info) {
        // source bone rotation in mannequin model space
        const sq = _q2.copy(srcRootQinv).multiply(b.bones[info.s].getWorldQuaternion(_q3));
        const desired = sq.multiply(info.inv).multiply(this.aligned[info.s]);
        bone.quaternion.copy(_q4.copy(pq).invert().multiply(desired));
        modelQ.set(bone, desired.clone());
      } else {
        modelQ.set(bone, pq.clone().multiply(bone.quaternion));
      }
    }
    // pelvis translation (crouch, hops, knockdowns)
    const pel = this.bones['Bip01_Pelvis'];
    if (pel) {
      const sp = b.model.worldToLocal(b.bones.pelvis.getWorldPosition(_v0));
      const d = sp.sub(this.srcPelvisRest).multiplyScalar(this.hipRatio).add(this.tgtPelvisRest);
      const w = this.model.localToWorld(d);
      pel.parent.updateMatrixWorld(true);
      pel.position.copy(pel.parent.worldToLocal(w));
    }
    void tgtRootQ;
    this.spreadTwist();
    this.lockFeet();
    if (this.face) this.applyFace();
    updateShellHair(this);
    this.phys?.step();
    this.garments?.update();
  }
}
const FACE_CFG = { jawAxis: new THREE.Vector3(0, 0, 1), jawMax: 0.35, browDir: new THREE.Vector3(0, 2.2, 0), lidDir: new THREE.Vector3(0, 1, 0) };
const _qf = new THREE.Quaternion();
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(),
  _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _id = new THREE.Quaternion(), _v0 = new THREE.Vector3();
// foot lock / twist (RealSkin.lockFeet, spreadTwist)
const _tq1 = new THREE.Quaternion(), _tq2 = new THREE.Quaternion(), _tq3 = new THREE.Quaternion();
const _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fc = new THREE.Vector3(), _fd = new THREE.Vector3(),
  _fe = new THREE.Vector3(), _ff = new THREE.Vector3(), _fg = new THREE.Vector3(), _fh = new THREE.Vector3(),
  _fq1 = new THREE.Quaternion(), _fq2 = new THREE.Quaternion(), _fq3 = new THREE.Quaternion(), _fq4 = new THREE.Quaternion();
// rotate `bone` (world space) so the direction to `tip` becomes `dir`
function aimWorld(bone, tip, dir) {
  const cur = tip.getWorldPosition(_fh).sub(bone.getWorldPosition(_ff)).normalize();
  _fq3.setFromUnitVectors(cur, dir);
  const pw = bone.parent.getWorldQuaternion(_fq4);
  const w = _fq3.multiply(pw.clone().multiply(bone.quaternion));
  bone.quaternion.copy(pw.invert().multiply(w));
  bone.updateMatrixWorld(true);
}
function setWorldQ(bone, q) {
  const pw = bone.parent.getWorldQuaternion(_fq4);
  bone.quaternion.copy(pw.invert().multiply(q));
  bone.updateMatrixWorld(true);
}
