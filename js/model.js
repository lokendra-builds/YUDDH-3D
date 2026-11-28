import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { detailMaps } from './textures.js';
import { Tail } from './character.js';
import { loadMocap } from './mocap.js';

// Skinned mannequin bodies (Quaternius Universal Animation Library, CC0) dressed per character,
// driven by motion clips + procedural overrides (kicks, breathing, bulk).

let ASSETS = null;
export const modelsReady = () => !!ASSETS;

const UPPER = /^(spine_0[123]|neck_01|Head|clavicle_|upperarm_|lowerarm_|hand_|index_|middle_|ring_|pinky_|thumb_)/;
const LOWER = /^(root|pelvis|thigh_|calf_|foot_|ball_)/;

function cleanClip(clip) {
  const c = clip.clone();
  c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale'));
  for (const t of c.tracks) {
    // remove horizontal drift of the pelvis (its local Z is up); our game moves the root itself
    if (t.name === 'pelvis.position') {
      const v = t.values, x0 = v[0], y0 = v[1];
      for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 1] = y0; }
    }
    if (t.name === 'root.position') {
      const v = t.values;
      for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 1] = v[1]; v[i + 2] = v[2]; }
    }
  }
  return c;
}
function part(clip, re, name) {
  const c = clip.clone();
  c.name = name;
  c.tracks = c.tracks.filter(t => re.test(t.name.split('.')[0]));
  return c;
}

export async function loadModels(onProgress) {
  if (ASSETS) return ASSETS;
  // the GLBs are trimmed to the clips the game uses and meshopt-compressed (gltf-transform)
  const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = ['UAL1_Standard', 'UAL2_Standard', 'Mannequin_F'];
  let done = 0;
  const [u1, u2, fem] = await Promise.all(files.map(f => L.loadAsync(`assets/models/${f}.glb`).then(g => {
    onProgress?.(++done / files.length); return g;
  })));
  const raw = {};
  for (const c of [...u1.animations, ...u2.animations]) raw[c.name] = cleanClip(c);
  const clips = { ...raw };
  // layered parts
  clips.guardUp = part(raw.Punch_Cross, UPPER, 'guardUp');
  clips.stanceLegs = part(raw.Punch_Cross, LOWER, 'stanceLegs');
  clips.walkLegs = part(raw.Walk_Loop, LOWER, 'walkLegs');
  clips.crouchLegs = part(raw.Crouch_Idle_Loop, LOWER, 'crouchLegs');
  clips.blockUp = part(raw.Idle_Shield_Loop, UPPER, 'blockUp');
  clips.jabUp = part(raw.Punch_Jab, UPPER, 'jabUp');
  // motion-captured kicks (CMU mocap, retargeted onto this skeleton); kicks fall back to procedural if missing
  try { await loadMocap(clips, u1.scene); } catch (e) { console.warn('mocap kicks unavailable', e); }
  ASSETS = { male: u1.scene, female: fem.scene, clips };
  return ASSETS;
}

// ---------------------------------------------------------------- outfit shader
function outfitMaterial(colors, skinMask) {
  const D = detailMaps();
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.75, roughnessMap: D.skinRough, normalMap: D.skinNormal,
    normalScale: new THREE.Vector2(0.22, 0.22), clearcoat: 0.55, clearcoatRoughness: 0.3,
    sheen: 0.3, sheenColor: new THREE.Color(0xffc9a8),
  });
  m.userData.uniforms = {
    uBoneCol: { value: colors },
    uBoneSkin: { value: skinMask },
  };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uBoneCol[65]; uniform float uBoneSkin[65];
        varying vec3 vRegionCol; varying float vRegionSkin;`)
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
        vec4 sw = pow(skinWeight, vec4(3.0)); sw /= max(1e-4, sw.x + sw.y + sw.z + sw.w);
        vRegionCol = uBoneCol[int(skinIndex.x)] * sw.x + uBoneCol[int(skinIndex.y)] * sw.y
                   + uBoneCol[int(skinIndex.z)] * sw.z + uBoneCol[int(skinIndex.w)] * sw.w;
        vRegionSkin = uBoneSkin[int(skinIndex.x)] * sw.x + uBoneSkin[int(skinIndex.y)] * sw.y
                    + uBoneSkin[int(skinIndex.z)] * sw.z + uBoneSkin[int(skinIndex.w)] * sw.w;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vRegionCol; varying float vRegionSkin;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= vRegionCol;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.88, roughnessFactor * 0.85, vRegionSkin);`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.clearcoat *= vRegionSkin; material.sheenColor *= vRegionSkin;`)
      // fake subsurface scattering + rim: warm light bleeding at grazing angles on skin,
      // cool fabric rim on clothes, so bodies separate from the dark background
      .replace('#include <opaque_fragment>', `
        float ndv = saturate(dot(normalize(normal), normalize(vViewPosition)));
        float rim = pow(1.0 - ndv, 3.0);
        vec3 sss = diffuseColor.rgb * vec3(1.0, 0.42, 0.28) * (0.05 + 0.3 * rim);
        outgoingLight += vRegionSkin * sss;
        outgoingLight += (1.0 - vRegionSkin) * rim * vec3(0.35, 0.45, 0.6) * 0.12;
        #include <opaque_fragment>`);
  };
  return m;
}

// anisotropic strand material for hair caps / tufts
export function hairMaterial(color) {
  const D = detailMaps();
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.42, normalMap: D.hairNormal, normalScale: new THREE.Vector2(1.2, 1.2),
    roughnessMap: D.hairRough, anisotropy: 0.85, anisotropyRotation: Math.PI / 2,
    sheen: 0.6, sheenRoughness: 0.4, sheenColor: new THREE.Color(color).lerp(new THREE.Color(0x8899aa), 0.5),
  });
}

const BONES = ['root', 'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l'];
// region per joint index (skin joint order of the UAL rig)
function regionOf(name) {
  if (/^(index|middle|ring|pinky|thumb)_/.test(name)) return 'fingers';
  if (/^hand_/.test(name)) return 'hand';
  if (/^lowerarm_/.test(name)) return 'forearm';
  if (/^upperarm_/.test(name)) return 'upperarm';
  if (/^clavicle_/.test(name)) return 'shoulder';
  if (/^(neck_01|Head)$/.test(name)) return 'head';
  if (name === 'spine_03') return 'chest';
  if (name === 'spine_02') return 'belly';
  if (name === 'spine_01') return 'waist';
  if (/^(root|pelvis)$/.test(name)) return 'pelvis';
  if (/^thigh_/.test(name)) return 'thigh';
  if (/^calf_/.test(name)) return 'calf';
  if (/^(foot|ball)_/.test(name)) return 'foot';
  return 'pelvis';
}

// ---------------------------------------------------------------- body
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _ax = new THREE.Vector3();

export class Body {
  constructor(def) {
    const c = def.look;
    this.c = c;
    const src = c.female ? ASSETS.female : ASSETS.male;
    this.root = new THREE.Group();          // positioned/rotated by the Fighter
    this.model = SkeletonUtils.clone(src);
    this.root.add(this.model);
    this.root.scale.setScalar(c.scale ?? 1);
    this.tails = [];
    this.mats = [];

    // ---- outfit colours per joint
    const skinned = [];
    this.model.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
    const joints = skinned[0].skeleton.bones.map(b => b.name);
    const outfit = c.outfit;
    const col = new THREE.Color();
    const colors = joints.map(n => {
      const region = regionOf(n);
      col.set(outfit[region] ?? c.skin);
      return col.clone();
    });
    const skinMask = joints.map(n => ((outfit[regionOf(n)] ?? c.skin) === c.skin ? 1 : 0));
    this.material = outfitMaterial(colors, skinMask);
    this.mats.push(this.material);
    for (const m of skinned) {
      m.material = this.material;
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
    }

    this.bones = {};
    this.model.traverse(o => { if (o.isBone) this.bones[o.name] = o; });
    this.rest = {};
    for (const [n, b] of Object.entries(this.bones)) this.rest[n] = b.quaternion.clone();

    this.model.updateMatrixWorld(true);
    // model-space rest pose (T-pose) for retargeting realistic avatars
    this.model.updateMatrixWorld(true);
    const invM = this.model.getWorldQuaternion(new THREE.Quaternion()).invert();
    this._restPose = {};
    for (const [n, b] of Object.entries(this.bones)) {
      this._restPose[n] = {
        q: invM.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion())),
        p: this.model.worldToLocal(b.getWorldPosition(new THREE.Vector3())),
      };
    }
    { const bb = new THREE.Box3().setFromObject(this.model, true); this.restHeight = bb.max.y - bb.min.y; }
    this.accessories = [];
    this.buildAccessories(skinned, joints);

    // ---- animation
    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const [k, clip] of Object.entries(ASSETS.clips)) {
      const a = this.mixer.clipAction(clip);
      a.enabled = true; a.setEffectiveWeight(0); a.play();
      this.actions[k] = a;
    }
    this.weights = {};
    this.driven = new Set();
    this.kick = 0; this.kickYaw = 0;
  }

  // ------------------------------------------------------------ accessories
  boneBox(skinned, joints, names) {
    const box = new THREE.Box3();
    const want = new Set(names.map(n => joints.indexOf(n)));
    for (const m of skinned) {
      const pos = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight;
      for (let i = 0; i < pos.count; i++) {
        let best = 0, bi = -1;
        for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > best) { best = w; bi = si.getComponent(i, k); } }
        if (want.has(bi)) box.expandByPoint(_v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
      }
    }
    return box;
  }

  // group attached to a bone whose axes match the model's axes at rest
  attach(boneName, modelPos) {
    const bone = this.bones[boneName];
    const g = new THREE.Group();
    bone.updateWorldMatrix(true, false);
    const bw = bone.getWorldQuaternion(new THREE.Quaternion());
    const mw = this.model.getWorldQuaternion(new THREE.Quaternion());
    g.quaternion.copy(bw.invert().multiply(mw));
    g.position.copy(bone.worldToLocal(this.model.localToWorld(modelPos.clone())));
    // undo the model scale so accessory units are model units
    bone.add(g);
    this.accessories?.push(g);
    return g;
  }

  buildAccessories(skinned, joints) {
    const c = this.c;
    const std = (color, rough = 0.75, metal = 0, extra = {}) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
      this.mats.push(m); return m;
    };
    const M = {
      hair: (() => { const m = hairMaterial(c.hair); this.mats.push(m); return m; })(), dark: std(0x120a08, 0.5), eyeW: (() => { const m = new THREE.MeshPhysicalMaterial({ color: 0xf2ede6, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 }); this.mats.push(m); return m; })(),
      eye: (() => { const m = new THREE.MeshPhysicalMaterial({ color: c.eyes ?? 0x201510, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 }); this.mats.push(m); return m; })(), band: std(c.band ?? c.belt, 0.85), belt: std(c.belt, 0.8),
      trim: std(c.topTrim ?? 0xc9a227, 0.3, 0.8), armor: std(c.armor ?? 0x8c7a56, 0.3, 0.85),
      paint: std(c.warPaint ?? 0xaa0000, 0.6), lip: std(new THREE.Color(c.skin).multiplyScalar(0.7), 0.5),
      skin: (() => { const m = new THREE.MeshPhysicalMaterial({ color: c.skin, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.3 }); this.mats.push(m); return m; })(), top: std(c.outfit.chest ?? 0x222222, 0.85),
    };
    const mk = (geo, mat, parent, pos, scale, rot) => {
      const o = new THREE.Mesh(geo, mat);
      if (pos) o.position.set(...pos);
      if (scale) o.scale.set(...scale);
      if (rot) o.rotation.set(...rot);
      o.castShadow = true;
      parent.add(o); return o;
    };
    const sph = (r, w = 14, h = 10, ...rest) => new THREE.SphereGeometry(r, w, h, ...rest);

    // ---- head
    const hb = this.boneBox(skinned, joints, ['Head']);
    const hc = hb.getCenter(new THREE.Vector3()), hs = hb.getSize(new THREE.Vector3());
    const H = this.attach('Head', this.model.worldToLocal(hc.clone()));
    const R = hs.x / 2;                       // head half-width
    const fz = hs.z / 2;                       // face front
    const ty = hs.y / 2;                       // top of head
    const tails = this.tails;

    for (const s of [1, -1]) {
      mk(sph(R * 0.17, 12, 8), M.eyeW, H, [R * 0.36 * s, R * 0.12, fz * 0.86], [1.25, 0.72, 0.5]);
      mk(sph(R * 0.09, 10, 8), M.eye, H, [R * 0.36 * s, R * 0.12, fz * 0.93]);
      mk(new THREE.BoxGeometry(R * 0.42, R * 0.08, R * 0.1), M.hair, H, [R * 0.38 * s, R * 0.34, fz * 0.9], null, [0, 0.2 * s, -0.22 * s]);
      if (c.warPaint) for (let k = 0; k < 1; k++)
        mk(new THREE.BoxGeometry(R * 0.32, R * 0.06, R * 0.06), M.paint, H, [R * 0.52 * s, -R * 0.05 - k * R * 0.14, fz * 0.83], null, [0, 0.45 * s, 0.25 * s]);
    }
    if (!c.female) { // squarer jaw + chin and ears so the mannequin head reads as a face
      mk(sph(R * 0.78, 16, 12), M.skin, H, [0, -ty * 0.42, fz * 0.18], [1.02, 0.7, 1.0]);
      mk(sph(R * 0.3, 10, 8), M.skin, H, [0, -ty * 0.68, fz * 0.62], [1.2, 0.8, 0.9]);
    }
    for (const s of [1, -1]) mk(sph(R * 0.2, 10, 8), M.skin, H, [R * 0.98 * s, R * 0.0, -fz * 0.05], [0.45, 1.1, 0.8]);
    mk(new THREE.ConeGeometry(R * 0.13, R * 0.38, 6), M.skin, H, [0, -R * 0.08, fz * 0.98], null, [Math.PI / 2 + 0.3, 0, 0]); // nose
    mk(new THREE.BoxGeometry(R * 0.4, R * 0.055, R * 0.06), M.lip, H, [0, -R * 0.45, fz * 0.88]); // mouth

    // strand tufts hanging from the hairline (breaks the helmet silhouette)
    const tufts = (n, len, from = -0.85, to = 0.85, back = 0) => {
      const g = new THREE.ConeGeometry(R * 0.14, R * len, 5);
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (from + (to - from) * (i / (n - 1))) + Math.PI; // around the back
        const x = Math.sin(a) * R * 1.0, z = Math.cos(a) * fz * 1.0 - back;
        const t = mk(g, M.hair, H, [x, R * 0.15 - (Math.abs(Math.cos(a)) * 0.1 + 0.05) * R, z], [1, 1, 0.5]);
        t.lookAt(new THREE.Vector3(x * 1.6, -R * 2.2, z * 1.6).add(H.position).applyMatrix4(new THREE.Matrix4()));
        t.rotation.set(Math.PI + (Math.cos(a) < 0 ? -0.35 : 0.35) * Math.abs(Math.cos(a)), a, 0, 'YXZ');
      }
    };
    if (c.hairStyle === 'spiky') {
      mk(sph(R * 1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hair, H, [0, R * 0.22, -R * 0.12], [1, hs.y / hs.x * 0.9, hs.z / hs.x * 1.06], [-0.55, 0, 0]);
      const spikes = [[0, 1.05, 0.35, -0.5, 0], [0.4, 1.0, 0.1, -0.3, -0.45], [-0.4, 1.0, 0.1, -0.3, 0.45], [0, 1.0, -0.35, 0.5, 0],
        [0.6, 0.8, -0.4, 0.6, -0.8], [-0.6, 0.8, -0.4, 0.6, 0.8], [0, 0.75, -0.85, 1.2, 0], [0.75, 0.6, 0.15, 0, -1.2], [-0.75, 0.6, 0.15, 0, 1.2]];
      for (const [x, y, z, rx, rz] of spikes) mk(new THREE.ConeGeometry(R * 0.36, R * 1.0, 6), M.hair, H, [x * R * 1.05, y * ty * 1.02, z * fz * 1.05], null, [rx, 0, rz]);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; mk(new THREE.ConeGeometry(R * 0.22, R * 0.8, 5), M.hair, H, [Math.sin(a) * R * 0.55, ty * 0.92, Math.cos(a) * fz * 0.55 - fz * 0.1], null, [Math.cos(a) * 0.7 - 0.2, 0, -Math.sin(a) * 0.7]); }
      tufts(9, 0.7, -0.7, 0.7);
    } else if (c.hairStyle === 'topknot') {
      mk(sph(R * 1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), M.hair, H, [0, R * 0.22, -R * 0.12], [1, hs.y / hs.x * 0.9, hs.z / hs.x * 1.06], [-0.55, 0, 0]);
      mk(new THREE.BoxGeometry(R * 0.4, R * 0.25, hs.z * 0.9), M.hair, H, [0, ty * 0.98, -fz * 0.1]);
      mk(sph(R * 0.38, 12, 10), M.hair, H, [0, ty * 1.02, -fz * 0.75]);
      tufts(7, 0.45, -0.6, 0.6);
      mk(new THREE.TorusGeometry(R * 0.26, R * 0.07, 6, 14), M.trim, H, [0, ty * 0.92, -fz * 0.72], null, [1.2, 0, 0]);
    } else if (c.hairStyle === 'ponytail') {
      mk(sph(R * 1.1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M.hair, H, [0, R * 0.2, -R * 0.12], [1, hs.y / hs.x * 0.9, hs.z / hs.x * 1.06], [-0.55, 0, 0]);
      for (let i = -2; i <= 2; i++) mk(sph(R * 0.26, 8, 6), M.hair, H, [i * R * 0.27, ty * 0.62 - Math.abs(i) * R * 0.08, fz * 0.78 - Math.abs(i) * R * 0.1], [1, 1.3, 0.6], [0, 0, i * 0.3]);
      for (const s of [1, -1]) mk(sph(R * 0.3, 8, 6), M.hair, H, [R * 0.82 * s, -R * 0.1, fz * 0.2], [0.55, 1.8, 0.8]);
      mk(sph(R * 0.3, 10, 8), M.hair, H, [0, ty * 0.75, -fz * 0.95]);
      tufts(11, 0.9, -0.75, 0.75);
      const rib = new THREE.MeshStandardMaterial({ color: c.hair, roughness: 0.55, side: THREE.DoubleSide }); this.mats.push(rib);
      tails.push(new Tail(H, rib, { x: 0, y: ty * 0.7, z: -fz * 1.05, len: 0.5, width: 0.075, segs: 5 }));
    } else if (c.hairStyle === 'bald') {
      mk(sph(R * 1.02, 18, 12, Math.PI * 0.2, Math.PI * 1.6, Math.PI * 0.3, Math.PI * 0.3), M.hair, H, [0, 0, 0], [1, hs.y / hs.x, hs.z / hs.x]);
    }
    if (c.beard) {
      mk(sph(R * 0.62, 14, 10), M.hair, H, [0, -ty * 0.55, fz * 0.42], [1.15, 0.75, 0.95]);
      mk(new THREE.BoxGeometry(R * 0.5, R * 0.1, R * 0.12), M.hair, H, [0, -R * 0.33, fz * 0.9]);
    }
    if (c.headband) {
      mk(new THREE.TorusGeometry(R * 1.02, R * 0.12, 6, 28), M.band, H, [0, R * 0.42, 0], [1, hs.z / hs.x * 1.02, 1], [Math.PI / 2 - 0.15, 0, 0]);
      const rib = new THREE.MeshStandardMaterial({ color: c.band, roughness: 0.85, side: THREE.DoubleSide }); this.mats.push(rib);
      tails.push(new Tail(H, rib, { x: R * 0.15, y: R * 0.5, z: -fz * 0.98, len: 0.45, width: 0.03, segs: 5, yaw: 0.2 }));
      tails.push(new Tail(H, rib, { x: -R * 0.15, y: R * 0.5, z: -fz * 0.98, len: 0.38, width: 0.03, segs: 5, yaw: -0.25 }));
    }

    // ---- belt / sash at the waist
    const pb = this.boneBox(skinned, joints, ['pelvis']);
    const pc = pb.getCenter(new THREE.Vector3()), ps = pb.getSize(new THREE.Vector3());
    const P = this.attach('pelvis', this.model.worldToLocal(new THREE.Vector3(pc.x, pb.max.y - ps.y * 0.12, pc.z)));
    const bw = ps.x / 2 * 1.04;
    mk(new THREE.TorusGeometry(bw, 0.028, 8, 28), M.belt, P, [0, 0, 0], [1, ps.z / ps.x * 1.08, 1], [Math.PI / 2, 0, 0]);
    mk(sph(0.038, 10, 8), M.belt, P, [bw * 0.3, 0, ps.z / 2 * 1.05], [1.2, 0.9, 0.7]);
    if (c.armbands || c.vest) mk(new THREE.CylinderGeometry(0.04, 0.04, 0.016, 16), M.armor, P, [0, 0, ps.z / 2 * 1.1], null, [Math.PI / 2, 0, 0]);
    if (c.beltTails) {
      const rib = new THREE.MeshStandardMaterial({ color: c.belt, roughness: 0.85, side: THREE.DoubleSide }); this.mats.push(rib);
      tails.push(new Tail(P, rib, { x: bw * 0.25, y: -0.01, z: ps.z / 2 * 1.08, len: 0.28, width: 0.04, segs: 3, yaw: 0.15 }));
      tails.push(new Tail(P, rib, { x: bw * 0.45, y: -0.01, z: ps.z / 2 * 1.0, len: 0.23, width: 0.04, segs: 3, yaw: 0.35 }));
    }

    // ---- extras
    if (c.vest && c.collar) {
      const nb = this.boneBox(skinned, joints, ['neck_01']);
      const nc = nb.getCenter(new THREE.Vector3()), ns = nb.getSize(new THREE.Vector3());
      const N = this.attach('neck_01', this.model.worldToLocal(new THREE.Vector3(nc.x, nb.min.y + ns.y * 0.2, nc.z)));
      mk(new THREE.CylinderGeometry(ns.x * 0.75, ns.x * 0.85, 0.07, 18, 1, true), M.top, N, [0, 0, 0]);
      mk(new THREE.TorusGeometry(ns.x * 0.75, 0.01, 6, 20), M.trim, N, [0, 0.035, 0], null, [Math.PI / 2, 0, 0]);
    }
    if (c.shoulderArmor) {
      const ub = this.boneBox(skinned, joints, ['upperarm_l']);
      const A = this.attach('upperarm_l', this.model.worldToLocal(new THREE.Vector3(ub.min.x + 0.07, ub.max.y - 0.02, (ub.min.z + ub.max.z) / 2)));
      mk(sph(0.07, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), M.armor, A, [-0.02, -0.01, 0], [1.05, 0.7, 1.15], [0, 0, -0.3]);
      mk(new THREE.TorusGeometry(0.07, 0.008, 6, 20), M.trim, A, [-0.02, -0.01, 0], [1.05, 1.15, 1], [Math.PI / 2, 0.3, 0]);
    }
    if (c.armbands) {
      for (const side of ['l', 'r']) {
        const ub = this.boneBox(skinned, joints, [`upperarm_${side}`]);
        const ctr = ub.getCenter(new THREE.Vector3());
        const A = this.attach(`upperarm_${side}`, this.model.worldToLocal(ctr));
        // T-pose: upper arm runs along X
        mk(new THREE.TorusGeometry(ub.getSize(new THREE.Vector3()).z * 0.55, 0.012, 6, 18), M.armor, A, [0, 0, 0], null, [0, Math.PI / 2, 0]);
      }
    }
  }

  // ------------------------------------------------------------ animation driving
  // targets: { actionName: { w, time?, rate? } }
  drive(targets, dt, fade = 0.2) {
    // The mixer only writes a bone when its blended value changed since last frame, so procedural
    // offsets (kicks, breathing, block) would accumulate across frames. Restore the last clean
    // mixer pose first so every frame starts from pure animation output.
    if (!this.boneList) this.boneList = Object.values(this.bones);
    if (this.basePose) for (let i = 0; i < this.boneList.length; i++) this.boneList[i].quaternion.copy(this.basePose[i]);
    if (this._pelBase) this.bones.pelvis.position.copy(this._pelBase); // procedural pelvis offsets (bounce, flinch)
    const k = dt > 0 ? Math.min(1, dt / fade) : 0;
    for (const [name, a] of Object.entries(this.actions)) {
      const t = targets[name];
      const cur = this.weights[name] ?? 0;
      const goal = t ? (t.w ?? 1) : 0;
      const w = dt > 0 ? cur + (goal - cur) * (t?.snap ? 1 : k) : cur;
      this.weights[name] = w;
      a.setEffectiveWeight(w < 0.002 ? 0 : w);
      if (t) {
        if (t.time != null) { a.time = Math.max(0, Math.min(a.getClip().duration - 1e-3, t.time)); a.timeScale = 0; }
        else a.timeScale = t.rate ?? 1;
      }
    }
    this.mixer.update(dt);
    if (!this.basePose) this.basePose = this.boneList.map(b => b.quaternion.clone());
    else for (let i = 0; i < this.boneList.length; i++) this.basePose[i].copy(this.boneList[i].quaternion);
    (this._pelBase ??= new THREE.Vector3()).copy(this.bones.pelvis.position);
  }

  // lower-body-only copy of a clip as its own action (e.g. run legs under a punching upper body)
  legsAction(clipName, name = clipName + '_legs') {
    if (this.actions[name]) return name;
    const c = this.actions[clipName].getClip().clone(); c.name = name;
    c.tracks = c.tracks.filter(t => LOWER.test(t.name.split('.')[0]));
    const a = this.mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play();
    this.actions[name] = a;
    return name;
  }

  // upper-body-only copy of a clip (e.g. a mocap punch over run legs)
  upperAction(clipName, name = clipName + '_upper') {
    if (this.actions[name]) return name;
    const c = this.actions[clipName].getClip().clone(); c.name = name;
    c.tracks = c.tracks.filter(t => UPPER.test(t.name.split('.')[0]));
    const a = this.mixer.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); a.play();
    this.actions[name] = a;
    return name;
  }

  // move the pelvis (whole body above the feet) by a world-space offset
  shiftPelvis(off) {
    if (off.lengthSq() < 1e-10) return;
    const p = this.bones.pelvis, K = this._k;
    p.getWorldPosition(K.a).add(off);
    p.parent.updateMatrixWorld(true);
    p.position.copy(p.parent.worldToLocal(K.a));
    p.updateMatrixWorld(true);
  }

  // two-bone leg IK: put the ankle (foot bone) at world `target`, keeping the knee in its current
  // bending plane, then give the foot the world orientation `footQ`; blended by w (0..1)
  legIK(sd, target, footQ, w = 1) {
    if (w <= 0.001) return;
    const th = this.bones[`thigh_${sd}`], ca = this.bones[`calf_${sd}`], ft = this.bones[`foot_${sd}`];
    const L = this._legK ??= { h: new THREE.Vector3(), k: new THREE.Vector3(), a: new THREE.Vector3(), u: new THREE.Vector3(),
      v: new THREE.Vector3(), kn: new THREE.Vector3(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), pq: new THREE.Quaternion() };
    const t0 = L.q0.copy(th.quaternion), c0 = L.q1.copy(ca.quaternion), f0 = ft.quaternion.clone();
    th.getWorldPosition(L.h); ca.getWorldPosition(L.k); ft.getWorldPosition(L.a);
    const l1 = L.k.distanceTo(L.h), l2 = L.a.distanceTo(L.k);
    const d = Math.min(Math.max(L.u.copy(target).sub(L.h).length(), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
    L.u.normalize();
    // pole: current knee offset from the hip->target line
    L.v.copy(L.k).sub(L.h); L.v.addScaledVector(L.u, -L.v.dot(L.u));
    if (L.v.lengthSq() < 1e-8) L.v.set(0, 0, 1).addScaledVector(L.u, -L.u.z);
    L.v.normalize();
    const ca1 = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), sa1 = Math.sqrt(Math.max(0, 1 - ca1 * ca1));
    L.kn.copy(L.h).addScaledVector(L.u, l1 * ca1).addScaledVector(L.v, l1 * sa1);
    this.aimBone(th.name, ca.name, L.kn.clone().sub(L.h).normalize(), 1);
    const tgt = L.h.clone().addScaledVector(L.u, d);
    this.aimBone(ca.name, ft.name, tgt.sub(L.kn).normalize(), 1);
    if (footQ) { ft.parent.getWorldQuaternion(L.pq); ft.quaternion.copy(L.pq.invert().multiply(footQ)); }
    if (w < 0.999) { th.quaternion.copy(t0.slerp(th.quaternion, w)); ca.quaternion.copy(c0.slerp(ca.quaternion, w)); ft.quaternion.copy(f0.slerp(ft.quaternion, w)); }
    th.updateMatrixWorld(true);
  }

  // two-bone arm IK: put the wrist (hand bone) at world `target`, keeping the elbow in its current
  // bending plane (pole = the elbow's current offset from the shoulder->target line); blended by w.
  // Returns the distance the wrist is still short of the target (0 = reached).
  armIK(sd, target, w = 1) {
    if (w <= 0.001) return 0;
    const ua = this.bones[`upperarm_${sd}`], la = this.bones[`lowerarm_${sd}`], hd = this.bones[`hand_${sd}`];
    if (!ua || !la || !hd) return 0;
    const V = THREE.Vector3;
    const A = this._armK ??= { s: new V(), e: new V(), h: new V(), u: new V(), v: new V(), el: new V() };
    const u0 = ua.quaternion.clone(), l0 = la.quaternion.clone();
    ua.getWorldPosition(A.s); la.getWorldPosition(A.e); hd.getWorldPosition(A.h);
    const l1 = A.e.distanceTo(A.s), l2 = A.h.distanceTo(A.e);
    const want = A.u.copy(target).sub(A.s).length();
    const d = Math.min(Math.max(want, Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.999);
    A.u.normalize();
    A.v.copy(A.e).sub(A.s); A.v.addScaledVector(A.u, -A.v.dot(A.u));
    if (A.v.lengthSq() < 1e-8) A.v.set(0, -1, 0).addScaledVector(A.u, -A.u.y);
    A.v.normalize();
    const c1 = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), s1 = Math.sqrt(Math.max(0, 1 - c1 * c1));
    A.el.copy(A.s).addScaledVector(A.u, l1 * c1).addScaledVector(A.v, l1 * s1);
    this.aimBone(ua.name, la.name, A.el.clone().sub(A.s).normalize(), 1);
    const tgt = A.s.clone().addScaledVector(A.u, d);
    this.aimBone(la.name, hd.name, tgt.sub(A.el).normalize(), 1);
    if (w < 0.999) { ua.quaternion.copy(u0.slerp(ua.quaternion, w)); la.quaternion.copy(l0.slerp(la.quaternion, w)); }
    ua.updateMatrixWorld(true);
    return Math.max(0, want - d) * w;
  }

  restPose() { return this._restPose; }

  dur(name) { return this.actions[name].getClip().duration; }

  // rotate a bone by a world-space axis/angle
  rotWorld(name, axis, angle) {
    const b = this.bones[name];
    if (!b || !angle) return;
    b.parent.getWorldQuaternion(_q);
    _q2.setFromAxisAngle(axis, angle);
    const world = _q.clone().multiply(b.quaternion);
    b.quaternion.copy(_q.invert().multiply(_q2.multiply(world)));
    b.updateMatrixWorld(true);
  }
  straighten(name, amt) {
    const b = this.bones[name];
    if (b && amt > 0) b.quaternion.slerp(this.rest[name], amt);
  }

  // rotate bone `name` in world space so the direction from it to bone `tip` turns toward `dir` (blend k)
  get _k() {
    const V = THREE.Vector3, Q = THREE.Quaternion;
    return this.__k ??= { a: new V(), b: new V(), ax: new V(), d: new V(), q: new Q(), q2: new Q(), pq: new Q() };
  }
  aimBone(name, tip, dir, k) {
    const b = this.bones[name], t = this.bones[tip];
    if (!b || !t || k <= 0) return;
    const K = this._k;
    const cur = t.getWorldPosition(K.a).sub(b.getWorldPosition(K.b)).normalize();
    K.q.setFromUnitVectors(cur, dir);
    K.q2.identity().slerp(K.q, Math.min(1, k));
    b.parent.getWorldQuaternion(K.pq);
    const world = K.pq.clone().multiply(b.quaternion);
    b.quaternion.copy(K.pq.invert().multiply(K.q2.multiply(world)));
    b.updateMatrixWorld(true);
  }
  // tilt a bone so its up direction leans toward world direction `dir`
  lean(name, dir, angle) {
    const ax = this._k.ax.set(0, 1, 0).cross(dir);
    if (ax.lengthSq() < 1e-6) return;
    this.rotWorld(name, ax.normalize(), angle);
  }

  // procedural kick on top of the clip pose: kind = 'front' | 'side' | 'sweep' | 'air', side 'r' | 'l',
  // k = 0..1 progress (0 -> 1 during startup, held while active, back to 0 in recovery),
  // aim = world-space horizontal unit vector toward the opponent.
  // The kick knee chambers first (thigh up, shin folded), then the shin snaps out along the aim line.
  applyKick(kind, side, k, aim) {
    if (k <= 0) return;
    const V = THREE.Vector3;
    this.model.updateMatrixWorld(true);
    const up = new V(0, 1, 0);
    const sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const dirAt = (elev, yawOff = 0) => {
      const h = aim.clone().applyAxisAngle(up, yawOff);
      return h.multiplyScalar(Math.cos(elev)).addScaledVector(up, Math.sin(elev)).normalize();
    };
    const thigh = `thigh_${side}`, calf = `calf_${side}`, foot = `foot_${side}`;
    const other = side === 'r' ? 'l' : 'r';
    const lift = sm(k / 0.55), ext = sm((k - 0.4) / 0.6);
    // per kind: final leg elevation, chamber knee elevation, torso counter-lean, shin fold when chambered
    const P = {
      front: { elev: 0.3, knee: 0.95, lean: -0.22, fold: 1.9 },
      side: { elev: 0.62, knee: 0.85, lean: -0.62, fold: 2.1 },
      air: { elev: -0.12, knee: 0.4, lean: -0.15, fold: 1.7 },
      sweep: { elev: -0.5, knee: -0.5, lean: -0.1, fold: 0.15 },
    }[kind];
    if (!P) return;
    const yawOff = kind === 'sweep' ? (side === 'r' ? -0.35 : 0.35) : 0;
    const final = dirAt(P.elev, yawOff);
    // knee path: from chambered (knee high, shin folded) to fully extended along `final`
    const kneeDir = dirAt(P.knee, yawOff).lerp(final, ext).normalize();
    // fold the shin from its rest (straight) by a decreasing hinge angle (+X is knee flexion)
    const cb = this.bones[calf];
    if (cb) {
      cb.quaternion.slerp(this.rest[calf], lift);
      const fold = P.fold * (1 - ext) * lift;
      if (fold > 0) cb.quaternion.multiply(this._k.q.setFromAxisAngle(this._k.ax.set(1, 0, 0), fold));
      cb.updateMatrixWorld(true);
    }
    this.aimBone(thigh, calf, kneeDir, lift);
    // once extended, make the hip->foot line point exactly along the kick (absorbs any residual bend)
    if (ext > 0) this.aimBone(thigh, foot, final, ext);
    // point the foot along the shin a little (plantar flex) for front/air kicks
    if (kind === 'front' || kind === 'air') this.rotWorld(foot, this._k.d.copy(up).cross(aim).normalize(), -0.5 * ext);
    // counter-balance: lean the torso away from the kick
    if (P.lean) this.lean('spine_01', aim, P.lean * lift);
    if (kind === 'air') {
      // tuck the trailing leg under the body
      const ob = this.bones[`calf_${other}`];
      if (ob) { ob.quaternion.multiply(this._k.q.setFromAxisAngle(this._k.ax.set(1, 0, 0), 1.2 * lift)); ob.updateMatrixWorld(true); }
    }
    // never drive the kicking foot through the floor (low sweeps, kicks while landing)
    const K = this._k, floor = this.root.position.y + 0.03;
    for (let it = 0; it < 2; it++) {
      const ball = this.bones[`ball_${side}`].getWorldPosition(K.a);
      const low = Math.min(ball.y, this.bones[foot].getWorldPosition(K.b).y - 0.08);
      if (low >= floor) break;
      const hip = this.bones[thigh].getWorldPosition(K.b);
      const v = K.a.sub(hip), len = v.length();
      const ax = K.ax.copy(v).cross(up);
      if (ax.lengthSq() < 1e-6 || len < 1e-3) break;
      this.rotWorld(thigh, ax.normalize(), Math.asin(Math.min(1, (floor - low) / len)) * 1.05);
    }
  }

  setBulk(b) {
    if (!b || b === 1) return;
    const chest = 1 + (b - 1) * 0.65, arm = b, leg = 1 + (b - 1) * 0.8;
    const set = (n, x, z = x) => { const bone = this.bones[n]; if (bone) bone.scale.set(x, 1, z); };
    // scale a segment, then undo it on its children so it doesn't compound
    set('spine_02', 1 + (b - 1) * 0.5); set('spine_03', chest / (1 + (b - 1) * 0.5));
    set('neck_01', 1 / chest * 1.15); set('Head', 1 / 1.15);
    for (const sd of ['l', 'r']) {
      set(`clavicle_${sd}`, 1 / chest);
      set(`upperarm_${sd}`, arm); set(`hand_${sd}`, 0.95 / arm);
      set(`thigh_${sd}`, leg); set(`foot_${sd}`, 1 / leg);
    }
    this.bulkScales = {};
    for (const [n, bone] of Object.entries(this.bones)) if (bone.scale.x !== 1) this.bulkScales[n] = bone.scale.clone();
  }

  reapplyBulk() {
    if (!this.bulkScales) return;
    for (const [n, sc] of Object.entries(this.bulkScales)) this.bones[n].scale.copy(sc);
  }

  partWorld(name, out) {
    const map = { torso: 'spine_03', rFist: 'hand_r', lFist: 'hand_l', head: 'Head' };
    return (this.bones[map[name] ?? name] ?? this.bones.spine_03).getWorldPosition(out);
  }
}
