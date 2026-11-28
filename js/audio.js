// YUDDH 3D — synthesized sound effects (Web Audio API only, no files).

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.muted = false;
    this._noiseBuf = null;
    this._reverbBuf = null;
  }

  /** Create / resume the AudioContext. Call from a user gesture. Safe to call repeatedly. */
  init() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        this.ctx = ctx;

        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14;
        this.comp.knee.value = 10;
        this.comp.ratio.value = 8;
        this.comp.attack.value = 0.003;
        this.comp.release.value = 0.2;

        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.comp);
        this.comp.connect(ctx.destination);

        this._noiseBuf = this._makeNoise(2);
        this._reverbBuf = this._makeImpulse(2.8, 2.5);
      }
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, t, 0.02);
    }
    if (this.muted) {
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    }
  }

  _ready() {
    return !!(this.ctx && this.master && !this.muted && this.ctx.state !== 'closed');
  }

  // ---------- building blocks ----------
  _makeNoise(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  /** Envelope gain node: quick attack then exponential decay. */
  _env(t, peak, attack, decay, dest = this.master) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  _osc(type, t, f0, f1, dur, peak, attack = 0.004, dest = this.master) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = this._env(t, peak, attack, dur, dest);
    o.connect(g);
    o.start(t);
    o.stop(t + attack + dur + 0.05);
    return o;
  }

  _noise(t, dur, peak, filterType, freq, q = 1, attack = 0.002, dest = this.master) {
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    const g = this._env(t, peak, attack, dur, dest);
    src.connect(f);
    f.connect(g);
    const offset = Math.random() * 1.0;
    src.start(t, offset);
    src.stop(t + attack + dur + 0.05);
    return { src, filter: f, gain: g };
  }

  _reverbSend(wet) {
    const conv = this.ctx.createConvolver();
    conv.buffer = this._reverbBuf;
    const g = this.ctx.createGain();
    g.gain.value = wet;
    g.connect(conv);
    conv.connect(this.master);
    return g;
  }

  // ---------- public sounds ----------
  hit(strength = 1) {
    if (!this._ready()) return;
    const s = Math.min(1, Math.max(0, Number(strength) || 0));
    const t = this.ctx.currentTime + 0.001;
    const len = 0.12 + 0.18 * s;
    const vol = 0.45 + 0.55 * s;
    // low thump with pitch drop
    this._osc('sine', t, 140 + 30 * s, 45, len, 0.9 * vol);
    this._osc('triangle', t, 220, 60, len * 0.6, 0.35 * vol);
    // crack
    this._noise(t, 0.05 + 0.08 * s, 0.7 * vol, 'highpass', 1800 - 600 * s, 0.7);
    this._noise(t, 0.08 + 0.1 * s, 0.5 * vol, 'bandpass', 900, 1.2);
    if (s > 0.6) {
      const send = this._reverbSend(0.12 * s);
      this._osc('sine', t, 90, 35, 0.25, 0.5 * s, 0.004, send);
    }
  }

  block() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + 0.001;
    this._noise(t, 0.05, 0.55, 'bandpass', 3200, 4);
    this._osc('square', t, 1400, 900, 0.06, 0.12);
    this._osc('triangle', t, 2600, 2000, 0.08, 0.15);
    this._osc('sine', t, 300, 180, 0.05, 0.25);
  }

  whoosh() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + 0.001;
    const dur = 0.18;
    const n = this._noise(t, dur, 0.22, 'bandpass', 500, 2.5, 0.05);
    n.filter.frequency.exponentialRampToValueAtTime(2400 + Math.random() * 600, t + dur);
  }

  thud() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + 0.001;
    this._osc('sine', t, 95, 32, 0.35, 0.9, 0.003);
    this._noise(t, 0.18, 0.45, 'lowpass', 400, 0.8);
    // small bounce
    this._osc('sine', t + 0.16, 70, 30, 0.18, 0.35, 0.003);
    this._noise(t + 0.16, 0.08, 0.18, 'lowpass', 350, 0.8);
  }

  ko() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + 0.001;
    const send = this._reverbSend(0.6);
    // giant boom
    this._osc('sine', t, 120, 25, 1.4, 1.0, 0.005);
    this._osc('sine', t, 120, 25, 1.4, 0.6, 0.005, send);
    this._osc('sawtooth', t, 70, 30, 0.6, 0.18, 0.005);
    this._noise(t, 0.25, 0.8, 'lowpass', 1200, 0.7);
    this._noise(t, 0.12, 0.6, 'highpass', 1500, 0.7, 0.002, send);
    // low rumble tail
    const r = this._noise(t + 0.05, 1.8, 0.35, 'lowpass', 220, 1, 0.08, send);
    r.filter.frequency.exponentialRampToValueAtTime(60, t + 1.9);
  }

  thunder() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + 0.001;
    const send = this._reverbSend(0.7);
    this._noise(t, 0.15, 0.35, 'highpass', 900, 0.7, 0.002, send); // crack
    const r = this._noise(t + 0.05, 3.2, 0.4, 'lowpass', 300, 0.9, 0.15, send); // rolling rumble
    r.filter.frequency.exponentialRampToValueAtTime(45, t + 3.2);
    this._osc('sine', t, 60, 30, 2.0, 0.25, 0.1);
  }

  bell() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime + 0.001;
    const send = this._reverbSend(0.35);
    const base = 220;
    // inharmonic partials for a gong/bell timbre
    const partials = [
      [1.0, 0.45, 2.6],
      [2.0, 0.22, 1.8],
      [2.76, 0.18, 1.4],
      [5.4, 0.1, 0.9],
      [8.93, 0.05, 0.5],
    ];
    for (const [ratio, amp, dur] of partials) {
      this._osc('sine', t, base * ratio, base * ratio * 0.995, dur, amp, 0.003);
      this._osc('sine', t, base * ratio * 1.003, base * ratio, dur, amp * 0.4, 0.003, send);
    }
    this._noise(t, 0.03, 0.3, 'highpass', 3000, 0.8);
  }

  announce(text) {
    if (this.muted || !this.ctx) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth || typeof window.SpeechSynthesisUtterance === 'undefined') return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.pitch = 0.5;
      u.rate = 0.9;
      u.volume = 1;
      const voices = synth.getVoices ? synth.getVoices() : [];
      const en = voices.find((v) => /^en/i.test(v.lang) && /male|daniel|david|fred|alex/i.test(v.name))
        || voices.find((v) => /^en/i.test(v.lang));
      if (en) u.voice = en;
      synth.speak(u);
    } catch (e) {
      /* speech not available */
    }
  }
}

export default Sfx;
