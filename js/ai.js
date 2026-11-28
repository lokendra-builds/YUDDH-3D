import { MOVES } from './moves.js';

const LEVELS = {
  easy:   { react: 24, block: 0.2,  dodge: 0.05, aggression: 0.35, combo: 0.3,  punish: 0.2 },
  normal: { react: 14, block: 0.45, dodge: 0.12, aggression: 0.5,  combo: 0.6,  punish: 0.5 },
  hard:   { react: 7,  block: 0.72, dodge: 0.18, aggression: 0.65, combo: 0.9,  punish: 0.85 },
};

// Produces the same input struct a keyboard player would, one frame at a time.
export class AI {
  constructor(self, opp, level = 'normal') {
    this.self = self; this.opp = opp;
    this.setLevel(level);
    this.reset();
  }

  setLevel(level) { this.cfg = LEVELS[level] ?? LEVELS.normal; }

  reset() {
    this.hold = null;      // { fwd, back, down, block, side, frames }
    this.presses = [];     // [{ at, b, down }] scheduled button presses (combo strings)
    this.clock = 0;
    this.think = 30;
    this.seenAttack = null;
    this.blockHeat = 0;    // how much the opponent has been blocking lately (throw bait)
  }

  dist() {
    const a = this.self.pos, b = this.opp.pos;
    return Math.hypot(a.x - b.x, a.z - b.z);
  }

  plan(seq) {
    // seq: [[delayFrames, 'punch'|'kick', down?], ...]
    let at = this.clock;
    this.presses = seq.map(([d, b, down]) => ({ at: (at += d), b, down: !!down }));
  }

  update() {
    const me = this.self, op = this.opp, cfg = this.cfg;
    this.clock++;
    const inp = { fwd: false, back: false, up: false, down: false, side: 0, block: false, punch: false, kick: false, special: false };
    const d = this.dist();

    // ---- defence: decide once per opponent attack whether to read it
    if (op.state === 'attack' && op.move && this.seenAttack !== op.move) {
      this.seenAttack = op.move;
      const m = op.move;
      if (!me.busy && d < m.range + 0.6) {
        const r = Math.random();
        if (r < cfg.block) {
          this.presses = [];
          this.hold = { back: true, block: true, down: m.height === 'low', frames: m.startup + m.active + 6 };
        } else if (r < cfg.block + cfg.dodge) {
          this.presses = [];
          this.hold = { side: Math.random() < 0.5 ? 1 : -1, frames: 2 };
        }
      }
    }
    if (op.state !== 'attack') this.seenAttack = null;

    // ---- react to incoming projectile: sidestep or jump
    const pj = window.__game?.projectiles?.find(p => p.owner === op);
    if (pj && !me.busy && !this.dodgedProj?.has(pj)) {
      (this.dodgedProj ??= new WeakSet()).add(pj);
      if (Math.random() < cfg.block + cfg.dodge) {
        this.presses = [];
        this.hold = Math.random() < 0.6 ? { side: Math.random() < 0.5 ? 1 : -1, frames: 2 } : { back: true, block: true, frames: 40 };
      }
    }

    // ---- punish: opponent stuck in recovery right next to us
    if (!me.busy && !this.presses.length && op.state === 'attack' && op.move
        && op.mf > op.move.startup + op.move.active + 3 && d < 1.5 && Math.random() < cfg.punish * 0.15) {
      this.hold = null;
      this.plan(Math.random() < cfg.combo ? [[0, 'punch'], [9, 'punch'], [11, 'punch']] : [[0, 'punch'], [9, 'punch']]);
    }

    // ---- scheduled button presses
    while (this.presses.length && this.presses[0].at <= this.clock) {
      const p = this.presses.shift();
      if (p.b === 'throw') { inp.punch = inp.kick = true; } else inp[p.b] = true;
      inp.down = p.down;
    }

    // ---- held directions
    if (this.hold) {
      Object.assign(inp, { ...this.hold, frames: undefined });
      delete inp.frames;
      if (--this.hold.frames <= 0) this.hold = null;
      return inp;
    }

    // ---- opponent turtling: remember how much they block; at grab range occasionally throw
    if (op.state === 'block' || op.state === 'blockstun' || (op.wantsBlock?.() && !op.busy)) this.blockHeat = Math.min(1, this.blockHeat + 0.02);
    else this.blockHeat *= 0.995;
    if (!me.busy && !this.presses.length && d < MOVES.throw.range - 0.05 && !op.busy && !op.isCrouching()
        && Math.random() < 0.001 + 0.02 * this.blockHeat * cfg.aggression) {
      this.hold = null;
      this.plan([[0, 'throw']]);
    }

    // ---- neutral decisions
    if (me.busy || this.presses.length) return inp;
    if (op.state === 'down' || op.state === 'getup' || op.state === 'ko') {
      if (d > 2.2) inp.fwd = true;
      return inp;
    }
    if (--this.think > 0) {
      if (this.wander) inp[this.wander] = true;
      return inp;
    }
    this.think = cfg.react + Math.floor(Math.random() * cfg.react * 1.5);
    this.wander = null;

    // ---- special power when the bar allows it
    if (me.meter >= 50 && Math.random() < 0.25 + cfg.aggression * 0.3) {
      const sp = me.def.special;
      const good = sp === 'vajraBaan' ? d > 2.0
        : sp === 'agniMukka' ? d < 3.8
        : sp === 'bhookamp' ? d < 3.0
        : true;
      if (good) { this.plan([[0, 'special']]); return inp; }
    }

    const r = Math.random();
    if (d > 2.3) {
      if (r < 0.8) { this.hold = { fwd: true, frames: 10 + Math.floor(Math.random() * 25) }; }
      else if (r < 0.9) { this.hold = { side: Math.random() < 0.5 ? 1 : -1, frames: 2 }; }
      else { this.wander = 'block'; }
    } else if (d > MOVES.kick.range - 0.05) {
      if (r < cfg.aggression * 0.6) this.plan(Math.random() < cfg.combo ? [[0, 'kick'], [14, 'kick']] : [[0, 'kick']]);
      else if (r < 0.75) this.hold = { fwd: true, frames: 8 + Math.floor(Math.random() * 10) };
      else this.wander = 'block';
    } else {
      if (r < cfg.aggression) {
        const pick = Math.random();
        const combo = Math.random() < cfg.combo;
        if (d > MOVES.jab.range) {
          this.plan(pick < 0.5 ? (combo ? [[0, 'kick'], [14, 'kick']] : [[0, 'kick']]) : [[0, 'kick', true]]);
        } else if (pick < 0.45) {
          this.plan(combo ? [[0, 'punch'], [8, 'punch'], [10, 'punch']] : [[0, 'punch'], [8, 'punch']]);
        } else if (pick < 0.6) {
          this.plan(combo ? [[0, 'punch'], [8, 'kick']] : [[0, 'punch']]);
        } else if (pick < 0.75) {
          this.plan([[0, 'kick', true]]);
        } else if (pick < 0.88) {
          this.plan([[0, 'punch', true], [12, 'punch', true]]);
        } else {
          this.plan(combo ? [[0, 'kick'], [14, 'kick']] : [[0, 'kick']]);
        }
      } else if (r < cfg.aggression + 0.15) {
        this.hold = { back: true, block: true, frames: 15 + Math.floor(Math.random() * 20) };
      } else if (r < cfg.aggression + 0.25) {
        this.hold = { side: Math.random() < 0.5 ? 1 : -1, frames: 2 };
      } else {
        this.hold = { back: true, frames: 10 + Math.floor(Math.random() * 15) };
      }
    }
    return inp;
  }
}
