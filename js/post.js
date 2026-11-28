import*as r from"three";import{EffectComposer as n}from"three/addons/postprocessing/EffectComposer.js";import{RenderPass as c}from"three/addons/postprocessing/RenderPass.js";import{UnrealBloomPass as h}from"three/addons/postprocessing/UnrealBloomPass.js";import{OutputPass as m}from"three/addons/postprocessing/OutputPass.js";import{ShaderPass as d}from"three/addons/postprocessing/ShaderPass.js";import{GTAOPass as f}from"three/addons/postprocessing/GTAOPass.js";const p={uniforms:{tDiffuse:{value:null},time:{value:0},aberration:{value:0},flash:{value:0},vignette:{value:1},saturation:{value:1.06},curve:{value:.42},blackPoint:{value:.018},grain:{value:.022}},vertexShader:`
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,fragmentShader:`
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
    }`};class v extends f{constructor(e,t,s,i){super(e,t,s,i),this.needsSwap=!1,this.resScale=.5}setSize(e,t){super.setSize(Math.max(1,Math.round(e*this.resScale)),Math.max(1,Math.round(t*this.resScale)))}overrideVisibility(){const e=this._visibilityCache;this.scene.traverse(t=>{if(e.set(t,t.visible),t.isPoints||t.isLine||t.isSprite)t.visible=!1;else if(t.isMesh){const s=Array.isArray(t.material)?t.material[0]:t.material;s&&(s.transparent||s.depthWrite===!1||s.blending===r.AdditiveBlending)&&(t.visible=!1)}})}render(e,t,s){this._renderGBuffer&&(this.overrideVisibility(),this.renderOverride(e,this.normalMaterial,this.normalRenderTarget,7829503,1),this.restoreVisibility());const i=this.gtaoMaterial.uniforms,a=this.camera;i.cameraNear.value=a.near,i.cameraFar.value=a.far,i.cameraProjectionMatrix.value.copy(a.projectionMatrix),i.cameraProjectionMatrixInverse.value.copy(a.projectionMatrixInverse),i.cameraWorldMatrix.value.copy(a.matrixWorld),this.renderPass(e,this.gtaoMaterial,this.gtaoRenderTarget,16777215,1),this.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(a.projectionMatrixInverse),this.renderPass(e,this.pdMaterial,this.pdRenderTarget,16777215,1),this.blendMaterial.uniforms.intensity.value=this.blendIntensity,this.blendMaterial.uniforms.tDiffuse.value=this.pdRenderTarget.texture,this.renderPass(e,this.blendMaterial,s)}}export const QUALITY={high:{ao:!0,bloom:!0,post:!0,msaa:4,maxPR:1.5},medium:{ao:!1,bloom:!0,post:!0,msaa:4,maxPR:1.25},low:{ao:!1,bloom:!1,post:!1,msaa:0,maxPR:1}},QUALITY_ORDER=["high","medium","low"];export class Post{constructor(e,t,s){this.renderer=e,this.scene=t,this.camera=s;const i=e.getSize(new r.Vector2),a=e.getPixelRatio(),o=new r.WebGLRenderTarget(i.x*a,i.y*a,{type:r.HalfFloatType,samples:4});o.texture.name="Post.rt",this.composer=new n(e,o),this.composer.setPixelRatio(a),this.composer.setSize(i.x,i.y),this.renderPass=new c(t,s),this.composer.addPass(this.renderPass),this.ao=new v(t,s,i.x*a,i.y*a),this.ao.blendIntensity=.75,this.ao.updateGtaoMaterial({radius:.45,distanceExponent:1.6,thickness:1,scale:1,samples:12,distanceFallOff:1}),this.ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12}),this.composer.addPass(this.ao),this.bloom=new h(i,.5,.55,1),this.composer.addPass(this.bloom),this.composer.addPass(new m),this.grade=new d(p),this.composer.addPass(this.grade),this.impact=0,this.enabled=!0,this.quality="high",this._size=i}setSize(e,t){this._size.set(e,t),this.composer.setSize(e,t)}setQuality(e){const t=QUALITY[e]??QUALITY.high;this.quality=QUALITY[e]?e:"high";const s=Math.min(window.devicePixelRatio||1,t.maxPR);return this.renderer.setPixelRatio(s),this.enabled=t.post,this.ao.enabled=t.ao,this.bloom.enabled=t.bloom,this.composer.setPixelRatio(s),this.composer.setSize(this._size.x,this._size.y),s}toast(e){let t=this._toast;t||(t=this._toast=document.createElement("div"),t.setAttribute("role","status"),t.style.cssText="position:fixed;left:50%;bottom:64px;transform:translateX(-50%);padding:6px 16px;background:rgba(8,10,16,.72);color:#ffd27a;font:600 13px/1.4 sans-serif;letter-spacing:2px;border:1px solid rgba(255,210,122,.35);border-radius:4px;z-index:200;pointer-events:none;transition:opacity .3s;opacity:0;text-transform:uppercase",document.body.appendChild(t)),t.textContent=e,t.style.opacity="1",clearTimeout(this._toastT),this._toastT=setTimeout(()=>{t.style.opacity="0"},1500)}hit(e=1){this.impact=Math.max(this.impact,e)}render(e,t,s=0){if(!this.enabled){this.renderer.render(this.scene,this.camera);return}const i=this.grade.uniforms;i.time.value=t%100,i.aberration.value=this.impact*.01,i.flash.value=s,this.bloom.strength=.5+this.impact*.45+s*.2,this.impact*=Math.exp(-e*8),this.composer.render(e)}}
