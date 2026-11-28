// Pooled hit / block / dust particle effects. Everything is allocated once in
// the constructor; spark()/blockSpark()/dust() only recycle pool slots.
import * as THREE from 'three';

const ADD_N = 384;  // additive particles (sparks)
const DUST_N = 128; // normal-blended particles (dust)
const SPRITE_N = 12; // flash + ring sprites (each)

const VERT = /* glsl */`
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aSize;
  uniform float uViewH;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    // world-space size -> pixels
    gl_PointSize = aAlpha <= 0.0 ? 0.0 : aSize * projectionMatrix[1][1] * 0.5 * uViewH / max(0.05, -mv.z);
  }
`;
const FRAG = /* glsl */`
  uniform float uSoft;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float a = pow(1.0 - r, uSoft) * vAlpha;
    gl_FragColor = vec4(vColor, a);
  }
`;

function radialTexture(stops) {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class ParticlePool {
  constructor(n, blending, soft, lerpColor = false) {
    this.n = n;
    this.flick = new Float32Array(n); // 0 = steady, 1 = strong per-frame flicker
    // optional colour-over-life: col goes from c0 (birth) to c1 (death)
    this.c0 = lerpColor ? new Float32Array(n * 3) : null;
    this.c1 = lerpColor ? new Float32Array(n * 3) : null;
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.alpha = new Float32Array(n);
    this.size = new Float32Array(n);
    this.size0 = new Float32Array(n);
    this.grow = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.gravity = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.cursor = 0;
    this.active = 0;

    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('aColor', this.aCol);
    geo.setAttribute('aAlpha', this.aAlpha);
    geo.setAttribute('aSize', this.aSize);

    this.uniforms = { uViewH: { value: 800 }, uSoft: { value: soft } };
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 10;
    const tmp = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      renderer.getDrawingBufferSize(tmp);
      this.uniforms.uViewH.value = tmp.y;
    };
  }

  emit(x, y, z, vx, vy, vz, r, g, b, size, grow, life, gravity, drag) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.n;
    const j = i * 3;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[j] = r; this.col[j + 1] = g; this.col[j + 2] = b;
    this.size[i] = this.size0[i] = size;
    this.grow[i] = grow;
    this.life[i] = this.maxLife[i] = life;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
    this.alpha[i] = 1;
    this.flick[i] = 0;
    if (this.c0) {
      this.c0[j] = this.c1[j] = r;
      this.c0[j + 1] = this.c1[j + 1] = g;
      this.c0[j + 2] = this.c1[j + 2] = b;
    }
    this.dirtyCol = true;
    return i;
  }

  /** Set the end-of-life colour of particle i (lerp pools only). */
  endColor(i, r, g, b) {
    if (!this.c0) return;
    const j = i * 3;
    this.c1[j] = r; this.c1[j + 1] = g; this.c1[j + 2] = b;
  }

  update(dt) {
    let any = false;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      const j = i * 3;
      const k = Math.max(0, 1 - this.drag[i] * dt);
      this.vel[j] *= k; this.vel[j + 1] *= k; this.vel[j + 2] *= k;
      this.vel[j + 1] -= this.gravity[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      if (this.pos[j + 1] < 0.01 && this.vel[j + 1] < 0) {
        // bounce softly off the floor
        this.pos[j + 1] = 0.01;
        this.vel[j + 1] *= -0.3;
        this.vel[j] *= 0.6; this.vel[j + 2] *= 0.6;
      }
      const t = this.life[i] / this.maxLife[i]; // 1 -> 0
      this.alpha[i] = t * t * (3 - 2 * t) * Math.min(1, (1 - t) * 12 + 0.3);
      if (this.flick[i] > 0) this.alpha[i] *= 1 - this.flick[i] * Math.random();
      this.size[i] = this.size0[i] * (1 + this.grow[i] * (1 - t));
      if (this.c0) {
        const u = 1 - t;
        this.col[j] = this.c0[j] + (this.c1[j] - this.c0[j]) * u;
        this.col[j + 1] = this.c0[j + 1] + (this.c1[j + 1] - this.c0[j + 1]) * u;
        this.col[j + 2] = this.c0[j + 2] + (this.c1[j + 2] - this.c0[j + 2]) * u;
      }
    }
    if (this.c0 && (any || this.wasActive)) this.dirtyCol = true;
    if (any || this.wasActive) {
      this.aPos.needsUpdate = true;
      this.aAlpha.needsUpdate = true;
      this.aSize.needsUpdate = true;
    }
    if (this.dirtyCol) {
      this.aCol.needsUpdate = true;
      this.dirtyCol = false;
    }
    this.wasActive = any;
  }
}

class SpritePool {
  constructor(n, texture, blending) {
    this.items = [];
    this.cursor = 0;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({
        map: texture, transparent: true, depthWrite: false, depthTest: true,
        blending, opacity: 0, fog: false,
      });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 11;
      this.items.push({ sprite: s, life: 0, maxLife: 1, s0: 1, s1: 1, a0: 1 });
    }
  }

  emit(position, color, life, s0, s1, alpha, rotation = 0) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.life = it.maxLife = life;
    it.s0 = s0; it.s1 = s1; it.a0 = alpha;
    it.sprite.position.copy(position);
    it.sprite.material.color.copy(color);
    it.sprite.material.rotation = rotation;
    it.sprite.material.opacity = alpha;
    it.sprite.scale.setScalar(s0);
    it.sprite.visible = true;
  }

  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) {
        it.sprite.visible = false;
        continue;
      }
      const t = 1 - it.life / it.maxLife; // 0 -> 1
      const e = 1 - (1 - t) * (1 - t) * (1 - t); // ease-out
      it.sprite.scale.setScalar(it.s0 + (it.s1 - it.s0) * e);
      it.sprite.material.opacity = it.a0 * (1 - t) * (1 - t);
    }
  }
}

// Sprites that also move (vertical energy streaks for powerFlash). Non-uniform
// scale: sx wide, sy tall, so a vertical streak texture stays a thin line.
class StreakPool {
  constructor(n, texture) {
    this.items = [];
    this.cursor = 0;
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({
        map: texture, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, opacity: 0, fog: false,
      });
      const s = new THREE.Sprite(mat);
      s.visible = false;
      s.renderOrder = 11;
      this.items.push({ sprite: s, life: 0, maxLife: 1, vy: 0, sx: 1, sy: 1, a0: 1 });
    }
  }

  emit(x, y, z, vy, sx, sy, color, life, alpha = 1) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.life = it.maxLife = life;
    it.vy = vy; it.sx = sx; it.sy = sy; it.a0 = alpha;
    it.sprite.position.set(x, y, z);
    it.sprite.material.color.copy(color);
    it.sprite.material.opacity = 0;
    it.sprite.scale.set(sx, sy * 0.3, 1);
    it.sprite.visible = true;
  }

  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.sprite.visible = false; continue; }
      const t = 1 - it.life / it.maxLife;
      it.sprite.position.y += it.vy * dt;
      it.sprite.scale.set(it.sx * (1 - 0.6 * t), it.sy * Math.min(1, 0.3 + t * 3), 1);
      it.sprite.material.opacity = it.a0 * Math.min(1, t * 8) * (1 - t);
    }
  }
}

// Flat glowing ring decal lying on the ground (shockwave / charge-up).
const DECAL_VERT = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const DECAL_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uWidth;
  varying vec2 vUv;
  void main() {
    float r = length(vUv - 0.5) * 2.0;
    if (r > 1.0) discard;
    float x = (r - 0.86) / uWidth;
    float ring = exp(-x * x);
    float fill = r < 0.86 ? pow(r / 0.86, 4.0) * 0.45 : 0.0;
    vec3 col = uColor * (ring + fill) + vec3(1.0) * pow(ring, 6.0) * 0.5;
    gl_FragColor = vec4(col, uOpacity * clamp(ring + fill, 0.0, 1.0));
  }
`;

class DecalPool {
  constructor(n) {
    this.items = [];
    this.cursor = 0;
    const geo = new THREE.PlaneGeometry(2, 2);
    geo.rotateX(-Math.PI / 2);
    for (let i = 0; i < n; i++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: DECAL_VERT, fragmentShader: DECAL_FRAG,
        uniforms: {
          uColor: { value: new THREE.Color() },
          uOpacity: { value: 0 },
          uWidth: { value: 0.06 },
        },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.renderOrder = 9;
      m.frustumCulled = false;
      this.items.push({ mesh: m, life: 0, maxLife: 1, delay: 0, r0: 0, r1: 1, a0: 1, w0: 0.06 });
    }
  }

  emit(x, y, z, color, life, r0, r1, alpha, width = 0.06, delay = 0) {
    const it = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    it.life = it.maxLife = life;
    it.delay = delay;
    it.r0 = r0; it.r1 = r1; it.a0 = alpha; it.w0 = width;
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.y = Math.random() * Math.PI;
    it.mesh.material.uniforms.uColor.value.copy(color);
    it.mesh.material.uniforms.uOpacity.value = 0;
    it.mesh.scale.setScalar(Math.max(0.001, r0 / 0.86));
    it.mesh.visible = delay <= 0;
  }

  update(dt) {
    for (const it of this.items) {
      if (it.life <= 0) continue;
      if (it.delay > 0) {
        it.delay -= dt;
        if (it.delay > 0) continue;
        it.mesh.visible = true;
      }
      it.life -= dt;
      if (it.life <= 0) { it.mesh.visible = false; continue; }
      const t = 1 - it.life / it.maxLife;
      const e = 1 - (1 - t) * (1 - t) * (1 - t);
      it.mesh.scale.setScalar(Math.max(0.001, (it.r0 + (it.r1 - it.r0) * e) / 0.86));
      const u = it.mesh.material.uniforms;
      u.uOpacity.value = it.a0 * Math.pow(1 - t, 1.4) * Math.min(1, t * 15 + 0.2);
      u.uWidth.value = it.w0 * (1 + t * 1.5);
    }
  }
}

// Lightning ribbon: each segment is two crossed quads (so it reads from any
// view angle) with a white-hot core and coloured glow across its width.
const BOLT_VERT = /* glsl */`
  attribute float aAcross;
  varying float vAcross;
  void main() { vAcross = aAcross; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const BOLT_FRAG = /* glsl */`
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vAcross;
  void main() {
    float d = abs(vAcross * 2.0 - 1.0);
    float core = 1.0 - smoothstep(0.0, 0.16, d);
    float glow = pow(1.0 - d, 3.0);
    vec3 col = uColor * glow * 1.4 + vec3(1.0) * core;
    gl_FragColor = vec4(col, uOpacity * max(glow, core));
  }
`;

const _ba = new THREE.Vector3();
const _bb = new THREE.Vector3();
const _bd = new THREE.Vector3();
const _bu = new THREE.Vector3();
const _bv = new THREE.Vector3();
const _bp = new THREE.Vector3();
const _bq = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0);
const _X = new THREE.Vector3(1, 0, 0);

class Bolt {
  constructor(maxSeg) {
    this.maxSeg = maxSeg;
    this.count = 0;
    const nv = maxSeg * 8;
    this.pos = new Float32Array(nv * 3);
    const across = new Float32Array(nv);
    const idx = new Uint16Array(maxSeg * 12);
    for (let s = 0; s < maxSeg; s++) {
      for (let r = 0; r < 2; r++) {
        const v = s * 8 + r * 4;
        // verts: a-, a+, b-, b+
        across[v] = 0; across[v + 1] = 1; across[v + 2] = 0; across[v + 3] = 1;
        const k = s * 12 + r * 6;
        idx[k] = v; idx[k + 1] = v + 1; idx[k + 2] = v + 2;
        idx[k + 3] = v + 2; idx[k + 4] = v + 1; idx[k + 5] = v + 3;
      }
    }
    const geo = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.aPos);
    geo.setAttribute('aAcross', new THREE.BufferAttribute(across, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);
    this.uniforms = { uColor: { value: new THREE.Color(0x66ddff) }, uOpacity: { value: 1 } };
    this.material = new THREE.ShaderMaterial({
      vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG, uniforms: this.uniforms,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    this.mesh.visible = false;
  }

  begin() { this.count = 0; }

  /** Append one straight segment a->b of total width w. */
  seg(a, b, w) {
    if (this.count >= this.maxSeg) return;
    _bd.subVectors(b, a);
    const len = _bd.length();
    if (len < 1e-5) return;
    _bd.divideScalar(len);
    _bu.crossVectors(_bd, Math.abs(_bd.y) > 0.9 ? _X : _UP).normalize();
    _bv.crossVectors(_bd, _bu);
    const h = w * 0.5;
    let o = this.count * 24;
    for (const n of [_bu, _bv]) {
      this.pos[o++] = a.x - n.x * h; this.pos[o++] = a.y - n.y * h; this.pos[o++] = a.z - n.z * h;
      this.pos[o++] = a.x + n.x * h; this.pos[o++] = a.y + n.y * h; this.pos[o++] = a.z + n.z * h;
      this.pos[o++] = b.x - n.x * h; this.pos[o++] = b.y - n.y * h; this.pos[o++] = b.z - n.z * h;
      this.pos[o++] = b.x + n.x * h; this.pos[o++] = b.y + n.y * h; this.pos[o++] = b.z + n.z * h;
    }
    this.count++;
  }

  /** Append a jagged path from a to b in n segments; amp = max sideways offset. */
  jagged(a, b, n, amp, w, taper = 0) {
    _bd.subVectors(b, a);
    _bu.crossVectors(_bd, Math.abs(_bd.y) > 0.9 * _bd.length() ? _X : _UP).normalize();
    _bv.crossVectors(_bd, _bu).normalize();
    const ux = _bu.x, uy = _bu.y, uz = _bu.z, vx = _bv.x, vy = _bv.y, vz = _bv.z;
    const dx = _bd.x, dy = _bd.y, dz = _bd.z;
    _bp.copy(a);
    let ou = 0, ov = 0;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (i < n) {
        const env = Math.sin(Math.PI * t);
        ou = ou * 0.35 + (Math.random() * 2 - 1) * amp * env;
        ov = ov * 0.35 + (Math.random() * 2 - 1) * amp * env;
      } else { ou = 0; ov = 0; }
      _bq.set(
        a.x + dx * t + ux * ou + vx * ov,
        a.y + dy * t + uy * ou + vy * ov,
        a.z + dz * t + uz * ou + vz * ov,
      );
      this.seg(_bp, _bq, w * (1 - taper * t));
      if (this._pts && this._ptsN < this._pts.length) this._pts[this._ptsN++].copy(_bq);
      _bp.copy(_bq);
    }
  }

  end() {
    this.mesh.geometry.setDrawRange(0, this.count * 12);
    this.aPos.needsUpdate = true;
  }
}

const ORB_N = 3;
const BOLT_N = 4;

const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _WHITE = new THREE.Color(1, 1, 1);
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();

export class Effects {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'effects';
    scene.add(this.group);

    this.additive = new ParticlePool(ADD_N, THREE.AdditiveBlending, 1.6);
    this.dustPool = new ParticlePool(DUST_N, THREE.NormalBlending, 1.2);
    this.group.add(this.dustPool.points, this.additive.points);

    const flashTex = radialTexture([
      [0, 'rgba(255,255,255,1)'],
      [0.18, 'rgba(255,255,255,0.85)'],
      [0.45, 'rgba(255,255,255,0.25)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    const ringTex = radialTexture([
      [0, 'rgba(255,255,255,0)'],
      [0.62, 'rgba(255,255,255,0)'],
      [0.8, 'rgba(255,255,255,1)'],
      [0.9, 'rgba(255,255,255,0.35)'],
      [1, 'rgba(255,255,255,0)'],
    ]);
    // a 4-point star burst for extra punch
    const starTex = (() => {
      const S = 128;
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const ctx = c.getContext('2d');
      ctx.translate(S / 2, S / 2);
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 2);
        const g = ctx.createLinearGradient(0, 0, S / 2, 0);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -5); ctx.lineTo(S / 2, 0); ctx.lineTo(0, 5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();

    this.flashes = new SpritePool(SPRITE_N, flashTex, THREE.AdditiveBlending);
    this.rings = new SpritePool(SPRITE_N, ringTex, THREE.AdditiveBlending);
    this.stars = new SpritePool(SPRITE_N, starTex, THREE.AdditiveBlending);
    for (const pool of [this.flashes, this.rings, this.stars]) {
      for (const it of pool.items) this.group.add(it.sprite);
    }

    this._tmp = new THREE.Vector3();

    // ---- special-power resources (all allocated once) ----
    this.fire = new ParticlePool(320, THREE.AdditiveBlending, 1.0, true);
    this.smoke = new ParticlePool(96, THREE.NormalBlending, 0.9);
    this.group.add(this.smoke.points, this.fire.points);
    this._flashTex = flashTex;

    const streakTex = (() => {
      const W = 16, H = 128;
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.25, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      const img = ctx.getImageData(0, 0, W, H);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = 1 - Math.abs((x + 0.5) / W * 2 - 1);
        img.data[(y * W + x) * 4 + 3] *= k * k;
      }
      ctx.putImageData(img, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    this.streaks = new StreakPool(24, streakTex);
    for (const it of this.streaks.items) this.group.add(it.sprite);

    this.decals = new DecalPool(8);
    for (const it of this.decals.items) this.group.add(it.mesh);

    // rock chunks for ground slams
    this.rockN = 40;
    this.rocks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: 0x7a5f44, roughness: 0.95, metalness: 0 }),
      this.rockN,
    );
    this.rocks.castShadow = true;
    this.rocks.frustumCulled = false;
    this.rocks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.rockState = [];
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.rockN; i++) {
      this.rocks.setMatrixAt(i, zero);
      this.rockState.push({
        life: 0, maxLife: 1, s: 0.1,
        p: new THREE.Vector3(), v: new THREE.Vector3(),
        q: new THREE.Quaternion(), w: new THREE.Vector3(),
      });
    }
    this.rockCursor = 0;
    this._rocksActive = false;
    this.group.add(this.rocks);

    // lightning bolts
    this.bolts = [];
    for (let i = 0; i < BOLT_N; i++) {
      const b = new Bolt(36);
      this.group.add(b.mesh);
      this.bolts.push({ bolt: b, life: 0, maxLife: 0.2, regen: 0, from: new THREE.Vector3(), to: new THREE.Vector3() });
    }
    this.boltCursor = 0;
    this._boltPts = Array.from({ length: 16 }, () => new THREE.Vector3());

    // projectile orbs (built lazily on first makeOrb, then reused)
    this.orbs = [];
    this._orbSerial = 0;
  }

  _burst(pool, p, count, speed, colors, size, life, gravity, drag, upBias = 0) {
    for (let i = 0; i < count; i++) {
      // random direction on a sphere, slightly biased upward
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const sp = speed * (0.45 + Math.random() * 0.75);
      const c = colors[(Math.random() * colors.length) | 0];
      pool.emit(
        p.x, p.y, p.z,
        s * Math.cos(th) * sp, (u + upBias) * sp, s * Math.sin(th) * sp,
        c[0], c[1], c[2],
        size * (0.6 + Math.random() * 0.8), 0,
        life * (0.7 + Math.random() * 0.6), gravity, drag,
      );
    }
  }

  /** Orange/yellow hit burst. strength 0..1 scales count, speed and flash size. */
  spark(position, strength = 1) {
    const k = Math.max(0, Math.min(1, strength));
    const count = Math.round(12 + 8 * k);
    this._burst(this.additive, position, count, 4 + 4 * k,
      [[1, 0.85, 0.4], [1, 0.6, 0.15], [1, 0.95, 0.75], [1, 0.45, 0.1]],
      0.09 + 0.05 * k, 0.32 + 0.12 * k, 9, 2.5, 0.3);
    // a few slow embers that linger
    this._burst(this.additive, position, 4, 1.2, [[1, 0.5, 0.15]], 0.09, 0.5, 2, 1.5, 0.5);

    this.flashes.emit(position, _c.setRGB(1, 0.75, 0.35), 0.14, 0.3, 0.9 + 0.6 * k, 1);
    this.stars.emit(position, _c.setRGB(1, 0.9, 0.6), 0.16, 0.5, 1.1 + 0.6 * k, 1, Math.random() * Math.PI);
    this.rings.emit(position, _c.setRGB(1, 0.55, 0.2), 0.28, 0.2, 1.3 + 0.9 * k, 0.9);
  }

  /** Smaller blue/white guard burst. */
  blockSpark(position) {
    this._burst(this.additive, position, 10, 3.2,
      [[0.6, 0.8, 1], [0.85, 0.95, 1], [0.35, 0.6, 1]],
      0.06, 0.25, 6, 3, 0.2);
    this.flashes.emit(position, _c.setRGB(0.5, 0.75, 1), 0.12, 0.25, 0.7, 0.9);
    this.rings.emit(position, _c.setRGB(0.55, 0.8, 1), 0.22, 0.15, 0.9, 0.8);
  }

  /** Brownish puff at ground level (e.g. knockdown). */
  dust(position) {
    const pool = this.dustPool;
    const y = Math.max(0.05, position.y);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 1.4;
      const shade = 0.75 + Math.random() * 0.25;
      pool.emit(
        position.x + Math.cos(a) * 0.15, y + Math.random() * 0.1, position.z + Math.sin(a) * 0.15,
        Math.cos(a) * sp, 0.3 + Math.random() * 0.6, Math.sin(a) * sp,
        0.58 * shade, 0.44 * shade, 0.3 * shade,
        0.35 + Math.random() * 0.25, 1.8,
        0.4 + Math.random() * 0.15, -0.4, 3.5,
      );
    }
  }

  // =========================================================== specials

  /**
   * Flickery flame burst. strength ~1 for a big fireball impact, ~0.3 for a
   * cheap per-few-frames flame trail on a fist.
   */
  fireBurst(position, strength = 1) {
    const k = Math.max(0.05, Math.min(1.5, strength));
    const pool = this.fire;
    const n = Math.round(3 + 16 * k);
    const spread = 0.05 + 0.12 * k;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const th = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const sp = (0.6 + 2.6 * k) * (0.3 + Math.random() * 0.7);
      const hot = Math.random();
      const idx = pool.emit(
        position.x + s * Math.cos(th) * spread, position.y + u * spread, position.z + s * Math.sin(th) * spread,
        s * Math.cos(th) * sp, u * sp * 0.7 + 0.6 + Math.random() * 1.2 * k, s * Math.sin(th) * sp,
        hot < 0.3 ? 1 : 0.9, hot < 0.3 ? 0.62 : 0.3, hot < 0.3 ? 0.18 : 0.04,
        (0.2 + 0.32 * k) * (0.6 + Math.random() * 0.7), 0.5,
        (0.28 + 0.3 * k) * (0.6 + Math.random() * 0.7), -3.5 - 2 * k, 3.2,
      );
      pool.endColor(idx, 0.45, 0.03, 0.0);
      pool.flick[idx] = 0.45;
    }
    // bright white-yellow core licks
    const nc = Math.round(1 + 3 * k);
    for (let i = 0; i < nc; i++) {
      const idx = pool.emit(
        position.x + (Math.random() - 0.5) * spread, position.y + (Math.random() - 0.5) * spread, position.z + (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * 1.2 * k, 0.8 + Math.random() * 1.5 * k, (Math.random() - 0.5) * 1.2 * k,
        1, 0.9, 0.55, (0.1 + 0.14 * k) * (0.7 + Math.random() * 0.5), -0.3,
        0.12 + 0.12 * k, -2, 3,
      );
      pool.endColor(idx, 1, 0.4, 0.05);
      pool.flick[idx] = 0.3;
    }
    if (k >= 0.5) {
      // embers + flash for big bursts
      this._burst(this.additive, position, Math.round(6 * k), 3.5 * k,
        [[1, 0.8, 0.3], [1, 0.55, 0.12]], 0.06, 0.6, -1.5, 2, 0.6);
      this.flashes.emit(position, _c.setRGB(1, 0.4, 0.08), 0.2, 0.4, 1.2 + 0.8 * k, 0.8);
    }
  }

  /** Dark violet smoke puff with a violet glow core (teleport vanish/appear). */
  shadowPuff(position) {
    const p = position;
    this.flashes.emit(p, _c.setRGB(0.6, 0.25, 1), 0.3, 0.5, 2.0, 1);
    _v.set(p.x, p.y - 0.1, p.z);
    this.flashes.emit(_v, _c.setRGB(0.95, 0.8, 1), 0.14, 0.3, 0.9, 1);
    this.rings.emit(p, _c.setRGB(0.7, 0.35, 1), 0.32, 0.3, 2.2, 1);
    // violet glow wisps (behind / through the smoke)
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.3;
      const sp = 0.4 + Math.random() * 1.2;
      const idx = this.fire.emit(
        p.x + Math.cos(a) * r, p.y + (Math.random() - 0.5) * 1.3, p.z + Math.sin(a) * r,
        Math.cos(a) * sp, 0.3 + Math.random() * 0.8, Math.sin(a) * sp,
        0.8, 0.5, 1, 0.3 + Math.random() * 0.25, 1.2, 0.35 + Math.random() * 0.2, -1, 3,
      );
      this.fire.endColor(idx, 0.3, 0.05, 0.55);
      this.fire.flick[idx] = 0.3;
    }
    // dark smoke column
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.3 + Math.random() * 0.25;
      const sp = 0.6 + Math.random() * 1.4;
      const dk = Math.random();
      this.smoke.emit(
        p.x + Math.cos(a) * r, p.y + (Math.random() - 0.5) * 1.5, p.z + Math.sin(a) * r,
        Math.cos(a) * sp, 0.2 + Math.random() * 0.7, Math.sin(a) * sp,
        dk < 0.5 ? 0.06 : 0.16, dk < 0.5 ? 0.02 : 0.06, dk < 0.5 ? 0.1 : 0.24,
        0.5 + Math.random() * 0.4, 1.3, 0.6 + Math.random() * 0.3, -0.6, 3,
      );
    }
    // violet sparks
    this._burst(this.additive, p, 14, 4,
      [[0.85, 0.55, 1], [0.6, 0.3, 1], [1, 0.85, 1]], 0.07, 0.35, 2, 3, 0.2);
  }

  /** Ground slam: expanding ring on the floor, dust and flying rock chunks. */
  shockwave(position, radius = 3) {
    const x = position.x, z = position.z;
    const R = Math.max(0.5, radius);
    this.decals.emit(x, 0.03, z, _c.setRGB(1, 0.62, 0.2), 0.45, 0.2, R, 1.2, 0.07);
    this.decals.emit(x, 0.035, z, _c.setRGB(1, 0.85, 0.45), 0.35, 0.1, R * 0.6, 0.9, 0.05, 0.06);
    _v.set(x, 0.25, z);
    this.flashes.emit(_v, _c.setRGB(1, 0.7, 0.3), 0.2, 0.6, 1.4 + R * 0.3, 1);
    // dust ring rolling outward
    const nd = 30;
    for (let i = 0; i < nd; i++) {
      const a = (i / nd) * Math.PI * 2 + Math.random() * 0.2;
      const sp = R * (2.2 + Math.random() * 1.6);
      const shade = 0.7 + Math.random() * 0.3;
      this.dustPool.emit(
        x + Math.cos(a) * 0.3, 0.08 + Math.random() * 0.15, z + Math.sin(a) * 0.3,
        Math.cos(a) * sp, 0.4 + Math.random() * 0.8, Math.sin(a) * sp,
        0.62 * shade, 0.47 * shade, 0.3 * shade,
        0.4 + Math.random() * 0.3, 1.8, 0.55 + Math.random() * 0.25, -0.3, 4.5,
      );
    }
    // golden sparks skimming the floor
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = R * (1.5 + Math.random() * 2);
      const c = Math.random() < 0.5 ? [1, 0.75, 0.3] : [1, 0.55, 0.15];
      this.additive.emit(x, 0.1, z, Math.cos(a) * sp, 1 + Math.random() * 3, Math.sin(a) * sp,
        c[0], c[1], c[2], 0.07, 0, 0.35 + Math.random() * 0.25, 9, 2);
    }
    // rock chunks
    const nr = 14;
    for (let i = 0; i < nr; i++) {
      const st = this.rockState[this.rockCursor];
      this.rockCursor = (this.rockCursor + 1) % this.rockN;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.6;
      const sp = 1.2 + Math.random() * 2.2;
      st.p.set(x + Math.cos(a) * r, 0.05, z + Math.sin(a) * r);
      st.v.set(Math.cos(a) * sp, 3 + Math.random() * 3.5, Math.sin(a) * sp);
      st.q.setFromAxisAngle(_v.set(Math.random(), Math.random(), Math.random()).normalize(), Math.random() * 6);
      st.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(18);
      st.s = 0.06 + Math.random() * 0.1;
      st.life = st.maxLife = 0.9 + Math.random() * 0.5;
    }
    this._rocksActive = true;
  }

  _updateRocks(dt) {
    if (!this._rocksActive) return;
    let any = false;
    const m = _m4, q = _q, s = _v;
    for (let i = 0; i < this.rockN; i++) {
      const st = this.rockState[i];
      if (st.life <= 0) continue;
      st.life -= dt;
      if (st.life <= 0) {
        this.rocks.setMatrixAt(i, m.makeScale(0, 0, 0));
        any = true;
        continue;
      }
      any = true;
      st.v.y -= 16 * dt;
      st.p.addScaledVector(st.v, dt);
      const half = st.s * 0.5;
      if (st.p.y < half && st.v.y < 0) {
        st.p.y = half;
        st.v.y *= -0.35;
        st.v.x *= 0.5; st.v.z *= 0.5;
        st.w.multiplyScalar(0.5);
      }
      const wl = st.w.length();
      if (wl > 1e-4) {
        q.setFromAxisAngle(_v2.copy(st.w).divideScalar(wl), wl * dt);
        st.q.premultiply(q);
      }
      const sc = st.s * Math.min(1, st.life / 0.25);
      m.compose(st.p, st.q, s.set(sc, sc * 0.8, sc * 1.1));
      this.rocks.setMatrixAt(i, m);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
    this._rocksActive = any;
  }

  /** Jagged cyan-white lightning bolt between two points (~0.2s). */
  lightning(from, to) {
    const it = this.bolts[this.boltCursor];
    this.boltCursor = (this.boltCursor + 1) % this.bolts.length;
    it.from.copy(from);
    it.to.copy(to);
    it.life = it.maxLife = 0.22;
    it.regen = 0.07;
    it.bolt.uniforms.uColor.value.setRGB(0.35, 0.8, 1);
    it.bolt.mesh.visible = true;
    this._buildBolt(it);
    this.flashes.emit(to, _c.setRGB(0.55, 0.85, 1), 0.18, 0.4, 1.3, 1);
    this.stars.emit(to, _c.setRGB(0.8, 0.95, 1), 0.16, 0.4, 1.2, 1, Math.random() * Math.PI);
    this._burst(this.additive, to, 12, 4.5, [[0.6, 0.9, 1], [0.9, 1, 1], [0.4, 0.7, 1]], 0.06, 0.25, 6, 3, 0.2);
    this.flashes.emit(from, _c.setRGB(0.5, 0.8, 1), 0.12, 0.3, 0.7, 0.8);
  }

  _buildBolt(it) {
    const b = it.bolt;
    const len = it.from.distanceTo(it.to);
    const n = Math.max(4, Math.min(14, Math.round(len * 5)));
    b.begin();
    b._pts = this._boltPts; b._ptsN = 0;
    b.jagged(it.from, it.to, n, Math.min(0.45, len * 0.09), 0.38, 0.2);
    const pts = b._pts, pn = b._ptsN;
    b._pts = null;
    // a couple of forks
    for (let f = 0; f < 2 && pn > 2; f++) {
      const start = pts[1 + ((Math.random() * (pn - 2)) | 0)];
      _ba.copy(start);
      _bb.subVectors(it.to, it.from).multiplyScalar(0.18 + Math.random() * 0.2);
      _bb.x += (Math.random() - 0.5) * len * 0.35;
      _bb.y += (Math.random() - 0.5) * len * 0.35;
      _bb.z += (Math.random() - 0.5) * len * 0.35;
      _bb.add(_ba);
      b.jagged(_ba, _bb, 4, len * 0.04, 0.16, 0.7);
    }
    b.end();
  }

  _updateBolts(dt) {
    for (const it of this.bolts) {
      if (it.life <= 0) continue;
      it.life -= dt;
      if (it.life <= 0) { it.bolt.mesh.visible = false; continue; }
      it.regen -= dt;
      if (it.regen <= 0) { it.regen = 0.07; this._buildBolt(it); }
      const t = 1 - it.life / it.maxLife;
      it.bolt.uniforms.uOpacity.value = (1 - t * t) * (0.65 + 0.35 * Math.random());
    }
  }

  /** Charge-up flash at a fighter's chest: rings, ground ring and upward streaks. */
  powerFlash(position, color = 0xffffff) {
    _c2.set(color);
    const p = position;
    this.flashes.emit(p, _c2, 0.25, 0.5, 1.8, 0.9);
    this.rings.emit(p, _c2, 0.35, 0.3, 2.4, 1);
    this.rings.emit(p, _c.copy(_c2).lerp(_WHITE, 0.5), 0.22, 0.2, 1.3, 0.8);
    const fy = Math.max(0.02, p.y - 1.15);
    this.decals.emit(p.x, fy + 0.02, p.z, _c2, 0.45, 0.3, 1.3, 1, 0.08);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.35;
      this.streaks.emit(
        p.x + Math.cos(a) * r, fy + 0.2 + Math.random() * 1.2, p.z + Math.sin(a) * r,
        3 + Math.random() * 3, 0.07 + Math.random() * 0.05, 0.5 + Math.random() * 0.5,
        Math.random() < 0.3 ? _c.copy(_c2).lerp(_WHITE, 0.6) : _c2,
        0.3 + Math.random() * 0.2, 1,
      );
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.4;
      const idx = this.fire.emit(
        p.x + Math.cos(a) * r, fy + Math.random() * 1.6, p.z + Math.sin(a) * r,
        -Math.cos(a) * 0.3, 1.5 + Math.random() * 2, -Math.sin(a) * 0.3,
        Math.min(1, _c2.r * 0.6 + 0.4), Math.min(1, _c2.g * 0.6 + 0.4), Math.min(1, _c2.b * 0.6 + 0.4),
        0.06 + Math.random() * 0.05, 0, 0.35 + Math.random() * 0.2, -2, 1,
      );
      this.fire.endColor(idx, _c2.r, _c2.g, _c2.b);
    }
  }

  // ------------------------------------------------------------- orbs

  _createOrb() {
    const object3d = new THREE.Group();
    object3d.name = 'orb';
    const mk = (s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this._flashTex, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
      }));
      sp.scale.setScalar(s);
      sp.renderOrder = 11;
      object3d.add(sp);
      return sp;
    };
    const halo = mk(1.4);
    const mid = mk(0.7);
    const core = mk(0.26);
    const bolt = new Bolt(16);
    bolt.mesh.visible = true;
    object3d.add(bolt.mesh);
    object3d.visible = false;
    this.group.add(object3d);
    return {
      object3d, halo, mid, core, bolt, color: new THREE.Color(),
      alive: false, owner: 0, age: 0, arcT: 0, trailT: 0,
      last: new THREE.Vector3(), started: false,
    };
  }

  /**
   * Energy-orb projectile. Returns { object3d, update(dt), dispose() }.
   * object3d is already in the scene; move object3d.position each frame.
   * Animation + trail run from Effects.update; handle.update is a safe no-op.
   */
  makeOrb(color = 0x4fc3f7) {
    let orb = this.orbs.find((o) => !o.alive);
    if (!orb) {
      if (this.orbs.length < ORB_N) {
        orb = this._createOrb();
        this.orbs.push(orb);
      } else {
        // recycle the oldest live orb
        orb = this.orbs.reduce((a, b) => (a.age >= b.age ? a : b));
        this._releaseOrb(orb, true);
      }
    }
    const serial = ++this._orbSerial;
    orb.owner = serial;
    orb.alive = true;
    orb.age = 0; orb.arcT = 0; orb.trailT = 0; orb.started = false;
    orb.color.set(color);
    orb.halo.material.color.copy(orb.color);
    orb.mid.material.color.copy(orb.color);
    orb.core.material.color.copy(orb.color).lerp(_WHITE, 0.6);
    orb.bolt.uniforms.uColor.value.copy(orb.color);
    orb.object3d.position.set(0, -100, 0);
    orb.object3d.visible = true;
    const fx = this;
    return {
      object3d: orb.object3d,
      update() { /* animated by Effects.update */ },
      dispose() {
        if (orb.owner !== serial || !orb.alive) return;
        fx._releaseOrb(orb, true);
      },
      get alive() { return orb.owner === serial && orb.alive; },
    };
  }

  _releaseOrb(orb, burst) {
    orb.alive = false;
    orb.owner = 0;
    orb.object3d.visible = false;
    if (burst && orb.object3d.position.y > -50) {
      const p = orb.object3d.getWorldPosition(_v);
      const c = orb.color;
      this._burst(this.additive, p, 16, 3.5,
        [[c.r, c.g, c.b], [Math.min(1, c.r + 0.4), Math.min(1, c.g + 0.4), Math.min(1, c.b + 0.4)], [1, 1, 1]],
        0.08, 0.3, 3, 3, 0.1);
      this.flashes.emit(p, c, 0.18, 0.4, 1.4, 1);
      this.rings.emit(p, c, 0.25, 0.2, 1.4, 0.9);
    }
  }

  _updateOrbs(dt) {
    for (const orb of this.orbs) {
      if (!orb.alive) continue;
      orb.age += dt;
      const o = orb.object3d;
      const p = o.getWorldPosition(_v3);
      if (!orb.started) { orb.last.copy(p); orb.started = true; }
      // flicker / pulse
      const f = 0.85 + 0.15 * Math.random();
      orb.halo.scale.setScalar(1.3 * f + 0.1 * Math.sin(orb.age * 30));
      orb.halo.material.opacity = 0.7 * f;
      orb.mid.scale.setScalar(0.66 + 0.08 * Math.random());
      orb.mid.material.opacity = 0.8;
      orb.core.scale.setScalar(0.24 + 0.05 * Math.random());
      // crackling arcs (local space)
      orb.arcT -= dt;
      if (orb.arcT <= 0) {
        orb.arcT = 0.045;
        const b = orb.bolt;
        b.begin();
        for (let i = 0; i < 3; i++) {
          _bb.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
            .multiplyScalar(0.25 + Math.random() * 0.2);
          _ba.copy(_bb).multiplyScalar(0.25);
          b.jagged(_ba, _bb, 4, 0.07, 0.06, 0.6);
        }
        b.end();
        b.uniforms.uOpacity.value = 0.7 + 0.3 * Math.random();
      }
      // trail: emit along the path travelled since last frame
      const c = orb.color;
      const d = p.distanceTo(orb.last);
      if (d > 1.5) orb.last.copy(p); // teleported / first placement: no streak
      const steps = d > 1.5 ? 0 : Math.min(6, Math.floor(d / 0.07));
      orb.trailT -= dt;
      const n = steps > 0 ? steps : (orb.trailT <= 0 ? 1 : 0);
      if (orb.trailT <= 0) orb.trailT = 0.03;
      for (let i = 0; i < n; i++) {
        const t = steps > 0 ? (i + 1) / steps : 1;
        const idx = this.fire.emit(
          orb.last.x + (p.x - orb.last.x) * t + (Math.random() - 0.5) * 0.12,
          orb.last.y + (p.y - orb.last.y) * t + (Math.random() - 0.5) * 0.12,
          orb.last.z + (p.z - orb.last.z) * t + (Math.random() - 0.5) * 0.12,
          (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4,
          c.r * 0.8 + 0.15, c.g * 0.8 + 0.15, c.b * 0.8 + 0.15,
          0.3 + Math.random() * 0.1, -0.75, 0.3 + Math.random() * 0.1, 0, 1,
        );
        this.fire.endColor(idx, c.r * 0.4, c.g * 0.4, c.b * 0.4);
        this.fire.flick[idx] = 0.25;
      }
      if (steps > 0) orb.last.copy(p);
      if (Math.random() < 0.25) {
        this.additive.emit(p.x, p.y, p.z,
          (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3,
          Math.min(1, c.r + 0.4), Math.min(1, c.g + 0.4), Math.min(1, c.b + 0.4), 0.05, 0, 0.18, 0, 2);
      }
    }
  }

  update(dt) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.additive.update(dt);
    this.dustPool.update(dt);
    this.flashes.update(dt);
    this.rings.update(dt);
    this.stars.update(dt);
    this.fire.update(dt);
    this.smoke.update(dt);
    this.streaks.update(dt);
    this.decals.update(dt);
    this._updateRocks(dt);
    this._updateBolts(dt);
    this._updateOrbs(dt);
  }
}
