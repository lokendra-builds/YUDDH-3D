import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

// Cinematic grade (runs on the tone-mapped sRGB image):
// lens aberration, black point + filmic S-curve, teal/orange split toning,
// vibrance, lightning flash, animated lens dirt/streak, vignette, luma-weighted grain.
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    aberration: { value: 0.0 },
    flash: { value: 0.0 },
    vignette: { value: 1.0 },
    saturation: { value: 1.06 },
    curve: { value: 0.42 },
    blackPoint: { value: 0.018 },
    grain: { value: 0.022 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform float time, aberration, flash, vignette, saturation, curve, blackPoint, grain;
    varying vec2 vUv;
    float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(rand(i), rand(i + vec2(1, 0)), f.x), mix(rand(i + vec2(0, 1)), rand(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      vec2 dir = vUv - 0.5;
      float d = length(dir);
      float ab = (0.0008 + aberration) * d;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + dir * ab).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - dir * ab).b;
      float srcL = dot(col, vec3(0.3333));

      // deeper blacks: black point + toe, then gentle filmic S-curve
      col = max(col - blackPoint, 0.0) / (1.0 - blackPoint);
      vec3 s = col * col * (3.0 - 2.0 * col);
      col = mix(col, s, curve);

      // vibrance: boost less-saturated colours more (keeps skin from going orange)
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b));
      float sat = mx - mn;
      col = mix(vec3(l), col, saturation + (1.0 - sat) * 0.12);

      // split toning: teal shadows, warm highlights (weighted so mids stay neutral)
      float sh = 1.0 - smoothstep(0.0, 0.45, l);
      float hi = smoothstep(0.5, 1.0, l);
      col += vec3(-0.018, 0.010, 0.028) * sh;
      col += vec3(0.030, 0.012, -0.022) * hi;

      // lightning flash (cold)
      col = mix(col, vec3(0.82, 0.88, 1.0), flash * 0.16);
      col *= 1.0 + flash * 0.08;

      // lens dirt: very subtle smudges lit by bright scene + flash, plus a faint horizontal streak
      float bright = max(0.0, srcL - 0.45);
      float dirt = smoothstep(0.55, 0.9, vnoise(vUv * vec2(9.0, 5.0) + 3.1)) * 0.6 + smoothstep(0.7, 1.0, vnoise(vUv * 23.0 + 11.0)) * 0.4;
      col += dirt * (bright * 0.05 + flash * 0.10) * vec3(0.9, 0.95, 1.0);

      // vignette
      col *= mix(1.0, smoothstep(0.9, 0.22, d), 0.5 * vignette);
      // grain (animated, stronger in shadows, weaker in highlights)
      float g = rand(vUv * 731.0 + fract(time * 7.13)) - 0.5;
      col += g * grain * (1.0 - l * 0.6);
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`,
};

// GTAO that (a) runs at half resolution, (b) ignores transparent geometry (rain, fx, glows)
// and (c) multiplies straight into the read buffer instead of copy + blend.
class FastGTAOPass extends GTAOPass {
  constructor(scene, camera, w, h) {
    super(scene, camera, w, h);
    this.needsSwap = false;
    this.resScale = 0.5;
  }
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w * this.resScale)), Math.max(1, Math.round(h * this.resScale))); }
  overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse(o => {
      cache.set(o, o.visible);
      if (o.isPoints || o.isLine || o.isSprite) o.visible = false;
      else if (o.isMesh) {
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        if (m && (m.transparent || m.depthWrite === false || m.blending === THREE.AdditiveBlending)) o.visible = false;
      }
    });
  }
  render(renderer, writeBuffer, readBuffer) {
    if (this._renderGBuffer) {
      this.overrideVisibility();
      this.renderOverride(renderer, this.normalMaterial, this.normalRenderTarget, 0x7777ff, 1.0);
      this.restoreVisibility();
    }
    const gu = this.gtaoMaterial.uniforms, c = this.camera;
    gu.cameraNear.value = c.near; gu.cameraFar.value = c.far;
    gu.cameraProjectionMatrix.value.copy(c.projectionMatrix);
    gu.cameraProjectionMatrixInverse.value.copy(c.projectionMatrixInverse);
    gu.cameraWorldMatrix.value.copy(c.matrixWorld);
    this.renderPass(renderer, this.gtaoMaterial, this.gtaoRenderTarget, 0xffffff, 1.0);
    this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(c.projectionMatrixInverse);
    this.renderPass(renderer, this.pdMaterial, this.pdRenderTarget, 0xffffff, 1.0);
    this.blendMaterial.uniforms.intensity.value = this.blendIntensity;
    this.blendMaterial.uniforms.tDiffuse.value = this.pdRenderTarget.texture;
    this.renderPass(renderer, this.blendMaterial, readBuffer);
  }
}

export const QUALITY = {
  high:   { ao: true,  bloom: true, post: true,  msaa: 4, maxPR: 1.5 },
  medium: { ao: false, bloom: true, post: true,  msaa: 4, maxPR: 1.25 },
  low:    { ao: false, bloom: false, post: false, msaa: 0, maxPR: 1 },
};
export const QUALITY_ORDER = ['high', 'medium', 'low'];

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    // multisampled HDR targets -> clean geometric edges through the whole chain
    const rt = new THREE.WebGLRenderTarget(size.x * pr, size.y * pr, { type: THREE.HalfFloatType, samples: 4 });
    rt.texture.name = 'Post.rt';
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(size.x, size.y);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.ao = new FastGTAOPass(scene, camera, size.x * pr, size.y * pr);
    this.ao.blendIntensity = 0.75;
    this.ao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.6, thickness: 1.0, scale: 1.0, samples: 12, distanceFallOff: 1.0 });
    this.ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    this.composer.addPass(this.ao);

    // threshold > 1 in linear HDR: only emissive lava / sparks / lightning glow, skin stays clean
    this.bloom = new UnrealBloomPass(size, 0.5, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.impact = 0;
    this.enabled = true;
    this.quality = 'high';
    this._size = size;
  }

  setSize(w, h) {
    this._size.set(w, h);
    this.composer.setSize(w, h);
  }

  // apply a preset; returns the pixel ratio the renderer should use
  setQuality(name) {
    const q = QUALITY[name] ?? QUALITY.high;
    this.quality = QUALITY[name] ? name : 'high';
    const pr = Math.min(window.devicePixelRatio || 1, q.maxPR);
    this.renderer.setPixelRatio(pr);
    this.enabled = q.post;
    this.ao.enabled = q.ao;
    this.bloom.enabled = q.bloom;
    this.composer.setPixelRatio(pr);
    this.composer.setSize(this._size.x, this._size.y);
    return pr;
  }

  toast(text) {
    let el = this._toast;
    if (!el) {
      el = this._toast = document.createElement('div');
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);padding:6px 16px;' +
        'background:rgba(8,10,16,.72);color:#ffd27a;font:600 13px/1.4 sans-serif;letter-spacing:2px;' +
        'border:1px solid rgba(255,210,122,.35);border-radius:4px;z-index:200;pointer-events:none;' +
        'transition:opacity .3s;opacity:0;text-transform:uppercase';
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.opacity = '1';
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => { el.style.opacity = '0'; }, 1500);
  }

  hit(strength = 1) { this.impact = Math.max(this.impact, strength); }

  render(dt, time, flash = 0) {
    if (!this.enabled) { this.renderer.render(this.scene, this.camera); return; }
    const u = this.grade.uniforms;
    u.time.value = time % 100;
    u.aberration.value = this.impact * 0.010;
    u.flash.value = flash;
    this.bloom.strength = 0.5 + this.impact * 0.45 + flash * 0.2;
    this.impact *= Math.exp(-dt * 8);
    this.composer.render(dt);
  }
}
