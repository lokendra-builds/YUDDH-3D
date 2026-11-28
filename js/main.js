import * as THREE from 'three';
import { Fighter, DT, NO_INPUT } from './fighter.js';
import { AI } from './ai.js';
import { MOVE_LIST } from './moves.js';
import { ROSTER } from './character.js';
import { buildArena, disposeArena, ARENAS } from './arena.js';
import { Effects } from './effects.js';
import { Sfx } from './audio.js';
import { Post, QUALITY, QUALITY_ORDER } from './post.js';
import { loadModels } from './model.js';
import { loadAvatars } from './realistic.js';
import { OUTFITS, defaultOutfit, normalizeOutfit, setOutfit, setPreferredOutfit } from './costume.js';
import { initTouch } from './touch.js';

// ------------------------------------------------------------------ saved outfits (wardrobe)
// per character id, applied through def.look.outfitSpec whenever that fighter is created
const OUTFIT_KEY = 'yuddh.outfits';
const outfits = (() => { try { return JSON.parse(localStorage.getItem(OUTFIT_KEY)) || {}; } catch { return {}; } })();
const outfitFor = cid => normalizeOutfit(ROSTER[cid].avatar, outfits[cid]);
function syncOutfit(cid) {
  const r = ROSTER[cid];
  if (!r?.avatar || !OUTFITS[r.avatar]) return;
  const s = outfitFor(cid);
  r.look.outfitSpec = s;
  setPreferredOutfit(r.avatar, s);
}
function saveOutfit(cid, spec) {
  outfits[cid] = spec;
  try { localStorage.setItem(OUTFIT_KEY, JSON.stringify(outfits)); } catch { /* private mode */ }
  syncOutfit(cid);
}
Object.keys(ROSTER).forEach(syncOutfit);

const ROUND_TIME = 60;
const WINS_NEEDED = 2;
const $ = id => document.getElementById(id);

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
$('app').appendChild(renderer.domElement);
// ?quality=high|medium|low forces a preset (disables the auto-drop)
const forcedQuality = new URLSearchParams(location.search).get('quality');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.2, 200);
camera.position.set(0, 1.6, 7);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post?.setSize(window.innerWidth, window.innerHeight);
});

// arena theme is switchable at runtime (main menu / pause menu) and remembered
const ARENA_KEY = 'yuddh.arena';
let arenaTheme = (() => { try { return localStorage.getItem(ARENA_KEY); } catch { return null; } })();
if (!ARENAS[arenaTheme]) arenaTheme = 'storm';
let arena = buildArena(scene, renderer, arenaTheme);
function setArena(theme) {
  if (!ARENAS[theme]) return;
  try { localStorage.setItem(ARENA_KEY, theme); } catch {}
  if (theme === arena.theme) return;
  disposeArena(scene, arena);
  arena = buildArena(scene, renderer, theme);
  arenaTheme = theme;
  if (window.__game) window.__game.arena = arena;
}
const RING = arena.ringRadius ?? 6.8;
const effects = new Effects(scene);
const post = new Post(renderer, scene, camera);
// soft shadow filtering (arena owns the light + bias settings)
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
post.setQuality(QUALITY[forcedQuality] ? forcedQuality : 'high');
window.__quality = post.quality;
const perf = { t: 0, frames: 0, done: !!QUALITY[forcedQuality] };
function cycleQuality() {
  const next = QUALITY_ORDER[(QUALITY_ORDER.indexOf(post.quality) + 1) % QUALITY_ORDER.length];
  post.setQuality(next); window.__quality = next; perf.done = true;
  post.toast(`Graphics: ${next}`);
}
const audio = new Sfx();

// load the skinned character models first (falls back to procedural bodies on failure)
{
  // js/boot.js usually put this overlay up already
  let msg = document.getElementById('loading');
  if (!msg) {
    msg = document.createElement('div');
    msg.id = 'loading';
    msg.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font:700 22px sans-serif;color:#ffd27a;background:#000c;z-index:99;letter-spacing:3px';
    msg.textContent = 'LOADING FIGHTERS…';
    document.body.appendChild(msg);
  }
  try { await loadModels(p => { msg.textContent = `LOADING FIGHTERS… ${Math.round(p * 100)}%`; }); }
  catch (e) { console.warn('model load failed, using procedural fighters', e); }
  try {
    await loadAvatars(Object.values(ROSTER).map(r => r.avatar).filter(Boolean),
      p => { msg.textContent = `LOADING REALISTIC FIGHTERS… ${Math.round(p * 100)}%`; });
  }
  catch (e) { console.warn('model load failed, using procedural fighters', e); }
  msg.remove();
}
let p1 = new Fighter(scene, ROSTER.veer);
let p2 = new Fighter(scene, ROSTER.kaal);
let playerPick = 'veer';
let cpuPick = 'kaal';
let ai = new AI(p2, p1, 'normal');
const projectiles = [];

// ------------------------------------------------------------------ input
const held = new Set();
const pressed = new Set();
const GAME_KEYS = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyQ', 'KeyE', 'KeyJ', 'KeyK', 'KeyL', 'KeyU',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);
window.addEventListener('keydown', e => {
  // let Space / arrows work on visible menu buttons; everywhere else they are game keys
  const onUi = e.target.closest?.('button, input, summary') && e.target.offsetParent !== null;
  if (game.paused) {
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (e.code === 'Escape' && pm.view !== 'main') pauseView('main'); else togglePause();
    } else pauseKeys(e);
    return;
  }
  if (GAME_KEYS.has(e.code) && !onUi) e.preventDefault();
  if (!e.repeat) pressed.add(e.code);
  held.add(e.code);
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'Enter') {
    if (!$('menu').classList.contains('hidden')) startMatch();
    else if (!$('result').classList.contains('hidden')) startMatch();
  }
  if (e.code === 'KeyM') { muted = !muted; audio.setMuted(muted); }
  if (e.code === 'KeyG') cycleQuality();
});
window.addEventListener('keyup', e => held.delete(e.code));
window.addEventListener('blur', () => held.clear());
// on-screen joystick/buttons feed the same held/pressed key sets (touch devices only)
initTouch({ held, pressed, pause: () => togglePause() });
let muted = false;

const camRight = new THREE.Vector3();
const camFwd = new THREE.Vector3();
function readPlayerInput() {
  const h = c => held.has(c), p = c => pressed.has(c);
  camera.getWorldDirection(camFwd); camFwd.y = 0; camFwd.normalize();
  camRight.set(-camFwd.z, 0, camFwd.x);
  const toOpp = new THREE.Vector3().subVectors(p2.pos, p1.pos);
  const oppOnRight = toOpp.dot(camRight) >= 0;
  const right = h('KeyD') || h('ArrowRight'), leftK = h('KeyA') || h('ArrowLeft');
  // fighter's own left vector, to map Q (into screen) / E (out of screen)
  const f = toOpp.setY(0).normalize();
  const fLeft = new THREE.Vector3(f.z, 0, -f.x);
  const intoScreenIsLeft = fLeft.dot(camFwd) > 0 ? 1 : -1;
  let side = 0;
  if (p('KeyQ')) side = intoScreenIsLeft;
  else if (p('KeyE')) side = -intoScreenIsLeft;
  return {
    fwd: oppOnRight ? right : leftK,
    back: oppOnRight ? leftK : right,
    up: p('KeyW') || p('ArrowUp') || p('Space'),
    down: h('KeyS') || h('ArrowDown'),
    side,
    block: h('KeyL'),
    punch: p('KeyJ'),
    kick: p('KeyK'),
    special: p('KeyU'),
  };
}

// ------------------------------------------------------------------ game state
const game = {
  state: 'menu', t: 0, round: 1, wins: [0, 0], timer: ROUND_TIME, timerFrames: 0,
  hitstop: 0, shake: 0, timeScale: 1, paused: false, difficulty: 'normal', winner: null,
  audio,
  ringRadius: RING,
  fx(name, ...args) { if (typeof effects[name] === 'function') effects[name](...args); },
  spawnProjectile(owner, from, dir, data) {
    const orb = typeof effects.makeOrb === 'function' ? effects.makeOrb(new THREE.Color(owner.def.accent).getHex()) : null;
    if (orb) { orb.object3d.position.copy(from); }
    projectiles.push({ owner, pos: from.clone(), dir: dir.setY(0).normalize(), data, life: data.life * 60, orb });
    audio.whoosh();
  },
  onSpecial(f) {
    const id = f === p1 ? 'special-p1' : 'special-p2';
    const el = $(id);
    if (!el) return;
    el.style.setProperty('--sc', f.def.accent);
    el.textContent = f.def.power + '!';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(comboTimers[id]);
    comboTimers[id] = setTimeout(() => el.classList.remove('show'), 1300);
    audio.announce(f.def.power.toLowerCase());
    this.hitstop = Math.max(this.hitstop, 6);
  },
  onHit(att, def, point, dmg, move) {
    const heavy = dmg >= 11 || move.launch || move.knockdown || move.special;
    effects.spark(point, heavy ? 1 : 0.6);
    if (move.special) this.fx('powerFlash', point, att.def.accent);
    audio.hit(heavy ? 1 : 0.55);
    this.hitstop = heavy ? 8 : 5;
    this.shake = Math.max(this.shake, heavy ? 0.12 : 0.05);
    post.hit(move.special ? 1 : heavy ? 0.6 : 0.25);
    showCombo(att, def.comboHits);
    if (def.hp <= 0 && this.state === 'fight') {
      this.state = 'ko'; this.t = 0; this.timeScale = 0.35; this.hitstop = 14;
      this.winner = att;
      audio.ko(); announce('K.O.', 2200); audio.announce('K O');
    }
  },
  onBlock(att, def, point) {
    effects.blockSpark(point);
    audio.block();
    this.hitstop = 3;
  },
  onLand(f) {
    effects.dust(f.pos.clone());
    audio.thud();
    this.shake = Math.max(this.shake, 0.06);
  },
};

// ------------------------------------------------------------------ HUD
const hud = {
  dmg: [100, 100],
  aria: [{}, {}],
  update() {
    [p1, p2].forEach((f, i) => {
      const id = i ? 'p2' : 'p1';
      const hp = f.hpPct;
      $(`${id}-hp-fill`).style.width = hp + '%';
      if (this.dmg[i] > hp) this.dmg[i] = Math.max(hp, this.dmg[i] - 0.35);
      else this.dmg[i] = hp;
      $(`${id}-hp-dmg`).style.width = this.dmg[i] + '%';
      $(`${id}-hp-fill`).classList.toggle('low', hp <= 25);
      // screen-reader values, only touched when the rounded number changes
      const a = this.aria[i], hpR = Math.round(hp), mR = Math.round(f.meter);
      if (a.hp !== hpR) { a.hp = hpR; $(`${id}-hp`)?.setAttribute('aria-valuenow', hpR); }
      if (a.m !== mR) { a.m = mR; $(`${id}-power`)?.setAttribute('aria-valuenow', mR); }
      const pf = $(`${id}-power-fill`);
      if (pf) {
        pf.style.width = f.meter + '%';
        $(`${id}-power`).classList.toggle('ready', f.meter >= 50);
        $(`${id}-power`).classList.toggle('full', f.meter >= 100);
      }
    });
    $('timer').textContent = Math.ceil(game.timer);
  },
  wins() {
    ['p1', 'p2'].forEach((id, i) => {
      $(`${id}-wins`).setAttribute('aria-label', `${i ? 'CPU' : 'Player'} rounds won: ${game.wins[i]}`);
      [...$(`${id}-wins`).querySelectorAll('.win-pip')].forEach((pip, k) => pip.classList.toggle('on', k < game.wins[i]));
    });
  },
};

let announceTimer = null;
function announce(text, ms = 1200) {
  const el = $('announce');
  el.textContent = text;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(announceTimer);
  if (ms) announceTimer = setTimeout(() => el.classList.remove('show'), ms);
}
const comboTimers = {};
function showCombo(att, hits) {
  if (hits < 2) return;
  const id = att === p1 ? 'combo-p1' : 'combo-p2';
  const el = $(id);
  el.textContent = `${hits} HITS`;
  el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  clearTimeout(comboTimers[id]);
  comboTimers[id] = setTimeout(() => el.classList.remove('show'), 1100);
}

// ------------------------------------------------------------------ flow
function clearProjectiles() {
  for (const pr of projectiles) pr.orb?.dispose();
  projectiles.length = 0;
}

function resetRound() {
  clearProjectiles();
  p1.reset(-1.4, Math.PI / 2);
  p2.reset(1.4, -Math.PI / 2);
  ai.reset();
  hud.dmg = [100, 100];
  game.timer = ROUND_TIME; game.timerFrames = 0;
  game.hitstop = 0; game.timeScale = 1; game.winner = null;
  game.state = 'intro'; game.t = 0;
  camN.set(0, 0, 1);
}

function createFighters() {
  p1.dispose(); p2.dispose();
  p1 = new Fighter(scene, ROSTER[playerPick]);
  p2 = new Fighter(scene, ROSTER[cpuPick]);
  ai = new AI(p2, p1, game.difficulty);
  $('p1-name').textContent = p1.name;
  $('p2-name').textContent = p2.name;
  window.__game.p1 = p1; window.__game.p2 = p2; window.__game.ai = ai;
}

function startMatch() {
  audio.init();
  if (p1.def.id !== playerPick || p2.def.id !== cpuPick) createFighters();
  p1.meter = 0; p2.meter = 0;
  ai.setLevel(game.difficulty);
  game.round = 1; game.wins = [0, 0];
  hud.wins();
  $('menu').classList.add('hidden');
  $('result').classList.add('hidden');
  $('hud').classList.remove('hidden');
  resetRound();
}

function endRound(winner) {
  // winner: p1, p2, or null (draw)
  if (winner === p1 || winner === null) game.wins[0]++;
  if (winner === p2 || winner === null) game.wins[1]++;
  hud.wins();
  game.state = 'roundEnd'; game.t = 0;
}

function togglePause() {
  if (!['intro', 'fight', 'ko', 'timeup', 'roundEnd'].includes(game.state)) return;
  game.paused = !game.paused;
  $('pause').classList.toggle('hidden', !game.paused);
  // inputs pressed while the menu was open must not leak into the fight
  held.clear(); pressed.clear();
  if (game.paused) pauseView('main');
}

function separate() {
  const dx = p2.pos.x - p1.pos.x, dz = p2.pos.z - p1.pos.z;
  const d = Math.hypot(dx, dz);
  const min = 0.76;
  const lying = s => s === 'down' || s === 'ko' || s === 'air';
  if (d < min && d > 1e-5 && !lying(p1.state) && !lying(p2.state)) {
    const push = (min - d) / 2;
    p1.pos.x -= dx / d * push; p1.pos.z -= dz / d * push;
    p2.pos.x += dx / d * push; p2.pos.z += dz / d * push;
  }
  for (const f of [p1, p2]) {
    const r = Math.hypot(f.pos.x, f.pos.z);
    if (r > RING) { f.pos.x *= RING / r; f.pos.z *= RING / r; }
  }
}

function updateProjectiles() {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.pos.addScaledVector(pr.dir, pr.data.speed * DT);
    pr.orb?.object3d.position.copy(pr.pos);
    const tgt = pr.owner === p1 ? p2 : p1;
    const dx = tgt.pos.x - pr.pos.x, dz = tgt.pos.z - pr.pos.z;
    let done = --pr.life <= 0 || Math.hypot(pr.pos.x, pr.pos.z) > RING + 2;
    const blocked = tgt.state === 'down' || tgt.state === 'ko' || tgt.state === 'getup' || tgt.invuln > 0 || tgt.pos.y > 0.9;
    if (!done && !blocked && Math.hypot(dx, dz) < 0.5) {
      tgt.receive(pr.owner, pr.data, game, pr.dir);
      done = true;
    }
    if (done) { pr.orb?.dispose(); projectiles.splice(i, 1); }
  }
}

function step() {
  game.t++;
  switch (game.state) {
    case 'intro': {
      if (game.t === 1) { announce(`ROUND ${game.round}`, 1300); audio.bell(); audio.announce(`Round ${game.round}`); }
      if (game.t === 85) { announce('FIGHT!', 900); audio.announce('Fight!'); }
      p1.update(NO_INPUT, p2, game); p2.update(NO_INPUT, p1, game);
      if (game.t >= 100) { game.state = 'fight'; game.t = 0; }
      break;
    }
    case 'fight': {
      if (game.hitstop > 0) { game.hitstop--; p1.updatePose(p2, 0); p2.updatePose(p1, 0); break; }
      const i1 = readPlayerInput();
      const i2 = ai.update();
      p1.update(i1, p2, game);
      p2.update(i2, p1, game);
      separate();
      updateProjectiles();
      if (game.state !== 'fight') break;
      if (++game.timerFrames >= 60) { game.timerFrames = 0; game.timer = Math.max(0, game.timer - 1); }
      if (game.timer <= 0) {
        game.state = 'timeup'; game.t = 0;
        announce('TIME UP', 1800); audio.announce('Time up');
        game.winner = p1.hp > p2.hp ? p1 : p2.hp > p1.hp ? p2 : null;
      }
      break;
    }
    case 'ko': case 'timeup': {
      if (game.hitstop > 0) { game.hitstop--; break; }
      p1.update(NO_INPUT, p2, game); p2.update(NO_INPUT, p1, game);
      separate();
      if (game.state === 'ko' && game.t > 70) game.timeScale = 1;
      if (game.t === 130) {
        const w = game.winner;
        if (w && !w.busy) w.setState('win');
        if (w && w.hp >= w.maxHp) { announce('PERFECT', 1400); audio.announce('Perfect'); }
      }
      if (game.t > 130 && game.winner && !game.winner.busy && game.winner.state !== 'win') game.winner.setState('win');
      if (game.t >= 230) endRound(game.winner);
      break;
    }
    case 'roundEnd': {
      p1.update(NO_INPUT, p2, game); p2.update(NO_INPUT, p1, game);
      if (game.t === 20) {
        if (game.wins[0] >= WINS_NEEDED || game.wins[1] >= WINS_NEEDED) {
          const text = game.wins[0] === game.wins[1] ? 'DRAW' : game.wins[0] >= WINS_NEEDED ? 'YOU WIN' : 'YOU LOSE';
          announce(text, 1600); audio.announce(text === 'DRAW' ? 'Draw' : text === 'YOU WIN' ? 'You win' : 'You lose');
          game.matchText = text;
        } else {
          game.round++;
          resetRound();
        }
      }
      if (game.t === 120) {
        game.state = 'matchEnd';
        $('result-text').textContent = game.matchText;
        $('result').classList.remove('hidden');
      }
      break;
    }
    case 'matchEnd': case 'menu': case 'wardrobe': {
      p1.update(NO_INPUT, p2, game); p2.update(NO_INPUT, p1, game);
      break;
    }
  }
}

// ------------------------------------------------------------------ camera
const camN = new THREE.Vector3(0, 0, 1);
const camTarget = new THREE.Vector3();
const lookAt = new THREE.Vector3(0, 1, 0);
let menuAngle = 0;
function updateCamera(dt) {
  if (game.state === 'wardrobe') { wardrobeCamera(dt); return; }
  if (game.state === 'menu') {
    menuAngle += dt * 0.15;
    camera.position.set(Math.sin(menuAngle) * 6.5, 2.0, Math.cos(menuAngle) * 6.5);
    camera.lookAt(0, 1, 0);
    return;
  }
  const mid = new THREE.Vector3().addVectors(p1.pos, p2.pos).multiplyScalar(0.5);
  const ax = new THREE.Vector3(p2.pos.x - p1.pos.x, 0, p2.pos.z - p1.pos.z);
  const sep = ax.length();
  if (sep > 0.05) {
    ax.divideScalar(sep);
    const n = new THREE.Vector3(-ax.z, 0, ax.x); // keeps P1 on screen-left
    camN.lerp(n, 1 - Math.exp(-dt * 4)).normalize();
  }
  // tight fighting-game framing (feet ~ lower third, heads ~ upper third); widen as needed so
  // both fighters stay in frame horizontally on any aspect ratio
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const needW = (sep + 1.9) / (2 * tanH * camera.aspect);
  const dist = THREE.MathUtils.clamp(Math.max(sep * 0.85 + 3.0, needW), 4.0, 11);
  const y = Math.max(p1.pos.y, p2.pos.y) * 0.55;
  // subtle handheld sway (layered low-frequency sines), added to the targets so it stays smooth
  const t = performance.now() / 1000;
  const swX = Math.sin(t * 0.63) * 0.035 + Math.sin(t * 1.37 + 1.3) * 0.015;
  const swY = Math.sin(t * 0.81 + 0.7) * 0.025 + Math.sin(t * 1.91) * 0.01;
  camTarget.copy(mid).addScaledVector(camN, dist); camTarget.y = 1.22 + y + swY;
  camTarget.x += camN.z * swX; camTarget.z -= camN.x * swX;
  const k = 1 - Math.exp(-dt * 6);
  camera.position.lerp(camTarget, k);
  lookAt.lerp(new THREE.Vector3(mid.x, 0.98 + y + swY * 0.4, mid.z), k);
  camera.lookAt(lookAt);
  camera.rotateZ(Math.sin(t * 0.47 + 2.1) * 0.0035);
  if (game.shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * game.shake;
    camera.position.y += (Math.random() - 0.5) * game.shake;
    game.shake *= Math.exp(-dt * 12);
  }
}

// ------------------------------------------------------------------ loop
let last = performance.now(), acc = 0, thunderArmed = false;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.paused) {
    acc += dt * game.timeScale;
    let n = 0;
    while (acc >= DT && n++ < 5) {
      step();
      pressed.clear();
      acc -= DT;
    }
    effects.update(dt * game.timeScale);
  }
  arena.update(now / 1000);
  const fl = arena.lightningFlash ?? 0;
  if (fl > 0.9 && !thunderArmed) { thunderArmed = true; setTimeout(() => audio.thunder?.() ?? audio.ko(), 250 + Math.random() * 500); }
  if (fl < 0.2) thunderArmed = false;
  updateCamera(dt);
  hud.update();
  post.render(dt, now / 1000, arena.lightningFlash ?? 0);
  // auto quality: average frame time over the first ~3s of play; drop high -> medium if > 22ms
  if (!perf.done && game.state !== 'menu' && !game.paused) {
    const raw = now - (perf.prev ?? now);
    if (++perf.frames > 10) { perf.t += raw; perf.n = (perf.n ?? 0) + 1; }
    if (perf.t > 3000) {
      const avg = perf.t / perf.n; window.__frameAvg = avg; perf.done = true;
      if (avg > 22 && post.quality === 'high') { post.setQuality('medium'); window.__quality = 'medium'; post.toast('Graphics: medium (auto)'); }
    }
  }
  perf.prev = now;
}

// ------------------------------------------------------------------ character select
function pickCpu() {
  const others = Object.keys(ROSTER).filter(k => k !== playerPick);
  cpuPick = others[Math.floor(Math.random() * others.length)];
  const el = $('cpu-pick');
  if (el) el.textContent = `Opponent: ${ROSTER[cpuPick].name} (random)`;
}
function buildCharGrid() {
  const grid = $('char-grid');
  if (!grid) return;
  grid.innerHTML = Object.values(ROSTER).map(r => `
    <button class="char-card${r.id === playerPick ? ' selected' : ''}" data-id="${r.id}" style="--c1:${r.c1};--c2:${r.c2}">
      <div class="char-portrait"><span class="char-initial">${r.name[0]}</span></div>
      <div class="char-name">${r.name}</div>
      <div class="char-title">${r.title}</div>
      <div class="char-power"><b>U</b> ${r.power}</div>
      <div class="char-desc">${r.desc}</div>
      <div class="char-stats">
        <div class="stat"><span>POWER</span><i style="--v:${r.stats[0]}"></i></div>
        <div class="stat"><span>SPEED</span><i style="--v:${r.stats[1]}"></i></div>
        <div class="stat"><span>HEALTH</span><i style="--v:${r.stats[2]}"></i></div>
      </div>
    </button>`).join('');
  grid.querySelectorAll('.char-card').forEach(card => card.addEventListener('click', () => {
    playerPick = card.dataset.id;
    grid.querySelectorAll('.char-card').forEach(c => c.classList.toggle('selected', c === card));
    pickCpu();
    createFighters();
    p1.reset(-1.4, Math.PI / 2); p2.reset(1.4, -Math.PI / 2);
  }));
}
buildCharGrid();
pickCpu();

// ------------------------------------------------------------------ wardrobe (character edit)
// live preview = the menu scene itself: camera close on P1 (turntable or drag), P2 hidden
const wd = { angle: 0, spin: true, drag: null, spec: null, timer: 0, tok: 0 };
const _fd = new THREE.Vector3();
function wardrobeCamera(dt) {
  if (wd.spin && !wd.drag) wd.angle += dt * 0.45;
  p1.facingDir(_fd);
  const k = Math.max(1, p1.def.look?.scale ?? 1) ** 1.3;   // frame big fighters (GAJRAJ) head to toe
  const a = Math.atan2(_fd.x, _fd.z) + wd.angle, d = 3.7 * k;
  camera.position.set(p1.pos.x + Math.sin(a) * d, 1.25 * k, p1.pos.z + Math.cos(a) * d);
  camera.lookAt(p1.pos.x, 0.98 * k, p1.pos.z);
  // centre the fighter inside the free stage area (left of the panel)
  const r = $('wd-stage').getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
  const ox = W / 2 - (r.left + r.width / 2), oy = H / 2 - (r.top + r.height / 2);
  if (camera.view?.offsetX !== ox || camera.view?.offsetY !== oy || camera.view?.fullWidth !== W) camera.setViewOffset(W, H, ox, oy, W, H);
}
const wdAvatar = () => ROSTER[playerPick].avatar;
function wdStatus(text, busy = false) {
  const el = $('wd-status');
  el.textContent = text || ' ';
  el.classList.toggle('busy', busy);
}
function wdPreview(delay = 260) {
  clearTimeout(wd.timer);
  if (!p1.skin) { wdStatus('preview unavailable'); return; }
  wdStatus('TAILORING…', true);
  const tok = ++wd.tok;
  wd.timer = setTimeout(() => {
    setOutfit(p1.skin, wdAvatar(), wd.spec).then(ok => {
      if (ok && tok === wd.tok) wdStatus('OUTFIT READY');
    }).catch(e => { console.warn('outfit preview failed', e); if (tok === wd.tok) wdStatus('could not tailor outfit'); });
  }, delay);
}
function wdChange(mut, delay) {
  mut(wd.spec);
  wd.spec = normalizeOutfit(wdAvatar(), wd.spec);
  saveOutfit(playerPick, wd.spec);
  renderWardrobe(false);
  wdPreview(delay);
}
function renderWardrobe(full = true) {
  const r = ROSTER[playerPick], O = OUTFITS[r.avatar];
  if (full) wd.spec = outfitFor(playerPick);
  const S = wd.spec;
  $('wd-tabs').innerHTML = Object.values(ROSTER).map(c =>
    `<button class="wd-tab${c.id === playerPick ? ' selected' : ''}" data-id="${c.id}" style="--c1:${c.c1};--c2:${c.c2}">${c.name}</button>`).join('');
  $('wd-name').textContent = r.name;
  if (!O) { $('wd-variant-name').textContent = ''; $('wd-variants').innerHTML = ''; $('wd-colors').innerHTML = ''; $('wd-toggles').innerHTML = ''; return; }
  $('wd-variant-name').textContent = O.variants[S.variant].name;
  $('wd-variants').innerHTML = Object.entries(O.variants).map(([k, v]) =>
    `<button class="diff-btn${k === S.variant ? ' selected' : ''}" data-variant="${k}">${v.name}</button>`).join('');
  const slots = ['top', 'bottom', 'accent', 'shoes'].map(k =>
    `<label class="wd-color"><span>${O.labels[k]}</span><input type="color" data-slot="${k}" value="${S[k]}"></label>`);
  if (O.hair) slots.push(`<label class="wd-color"><span>Hair</span><button class="wd-natural${S.hairTint ? '' : ' on'}" data-natural="1">Natural</button><input type="color" data-slot="hairTint" value="${S.hairTint ?? '#3a2a1e'}"></label>`);
  // keep open pickers alive: only rebuild colour rows when the set of slots changes
  const sig = r.avatar + slots.length;
  if (full || $('wd-colors').dataset.sig !== sig) { $('wd-colors').innerHTML = slots.join(''); $('wd-colors').dataset.sig = sig; }
  else {
    $('wd-colors').querySelectorAll('input[type=color]').forEach(inp => { const v = S[inp.dataset.slot]; if (v && document.activeElement !== inp) inp.value = v; });
    $('wd-colors').querySelector('.wd-natural')?.classList.toggle('on', !S.hairTint);
  }
  const names = { tattoo: 'Tattoo', tape: r.avatar === 'Male_Adult_05' ? 'Arm Wraps' : 'Hand Tape' };
  $('wd-toggles').innerHTML = O.flags.map(f => `<button class="wd-toggle${S[f] ? ' on' : ''}" data-flag="${f}">${names[f]}</button>`).join('')
    + `<button class="wd-toggle${wd.spin ? ' on' : ''}" data-spin="1">Turntable</button>`;
}
function openWardrobe() {
  game.state = 'wardrobe';
  wd.angle = 0;
  $('menu').classList.add('hidden');
  $('wardrobe').classList.remove('hidden');
  p2.rig.root.visible = false;
  renderWardrobe();
  wdStatus(p1.skin ? '' : 'preview unavailable');
}
function closeWardrobe() {
  clearTimeout(wd.timer);
  game.state = 'menu';
  camera.clearViewOffset();
  $('wardrobe').classList.add('hidden');
  $('menu').classList.remove('hidden');
  p2.rig.root.visible = true;
  for (const f of [p1, p2]) if (f.skin) setOutfit(f.skin, f.def.avatar, f.def.look.outfitSpec).catch(() => {});
}
$('wardrobe-btn').addEventListener('click', openWardrobe);
$('wd-done').addEventListener('click', closeWardrobe);
$('wd-reset').addEventListener('click', () => wdChange(s => Object.assign(s, defaultOutfit(wdAvatar(), 'A')), 0));
$('wd-tabs').addEventListener('click', e => {
  const b = e.target.closest('.wd-tab'); if (!b || b.dataset.id === playerPick) return;
  clearTimeout(wd.timer);
  playerPick = b.dataset.id;
  $('char-grid').querySelectorAll('.char-card').forEach(c => c.classList.toggle('selected', c.dataset.id === playerPick));
  pickCpu();
  createFighters();
  p1.reset(-1.4, Math.PI / 2); p2.reset(1.4, -Math.PI / 2);
  p2.rig.root.visible = false;
  renderWardrobe();
  wdStatus('');
});
$('wd-variants').addEventListener('click', e => {
  const b = e.target.closest('[data-variant]'); if (!b) return;
  wdChange(s => Object.assign(s, defaultOutfit(wdAvatar(), b.dataset.variant), { hairTint: s.hairTint }), 0);
});
$('wd-colors').addEventListener('input', e => {
  const inp = e.target.closest('input[type=color]'); if (!inp) return;
  wdChange(s => { s[inp.dataset.slot] = inp.value; }, 380);
});
$('wd-colors').addEventListener('click', e => {
  const b = e.target.closest('[data-natural]'); if (!b) return;
  e.preventDefault();
  wdChange(s => { s.hairTint = s.hairTint ? null : $('wd-colors').querySelector('[data-slot=hairTint]').value; }, 0);
});
$('wd-toggles').addEventListener('click', e => {
  const b = e.target.closest('.wd-toggle'); if (!b) return;
  if (b.dataset.spin) { wd.spin = !wd.spin; b.classList.toggle('on', wd.spin); return; }
  wdChange(s => { s[b.dataset.flag] = !s[b.dataset.flag]; }, 0);
});
{
  const st = $('wd-stage');
  st.addEventListener('pointerdown', e => { wd.drag = { x: e.clientX }; st.setPointerCapture(e.pointerId); });
  st.addEventListener('pointermove', e => { if (!wd.drag) return; wd.angle += (e.clientX - wd.drag.x) * 0.012; wd.drag.x = e.clientX; });
  const end = () => { wd.drag = null; };
  st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end);
}
window.addEventListener('keydown', e => { if (e.code === 'Escape' && game.state === 'wardrobe') closeWardrobe(); });

// ------------------------------------------------------------------ menu wiring
$('controls-list').innerHTML = MOVE_LIST.map(([k, d]) => `<li><b>${k}</b><span>${d}</span></li>`).join('');
function setDifficulty(d) {
  game.difficulty = d;
  ai.setLevel(d);
  document.querySelectorAll('.diff-btn[data-diff]').forEach(b => {
    const on = b.dataset.diff === d;
    b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on));
  });
}
document.querySelectorAll('.diff-btn[data-diff]').forEach(btn => btn.addEventListener('click', () => setDifficulty(btn.dataset.diff)));

// main-menu location picker
function renderArenaRow() {
  $('arena-row').innerHTML = Object.entries(ARENAS).map(([k, a]) =>
    `<button type="button" class="diff-btn${k === arenaTheme ? ' selected' : ''}" data-arena="${k}" aria-pressed="${k === arenaTheme}" title="${a.desc}">${a.name}</button>`).join('');
}
renderArenaRow();
$('arena-row').addEventListener('click', e => {
  const b = e.target.closest('[data-arena]'); if (!b) return;
  setArena(b.dataset.arena);
  renderArenaRow();
  $('arena-row').querySelector(`[data-arena="${arenaTheme}"]`)?.focus();
});

// ------------------------------------------------------------------ pause menu
// views: main (resume / restart / change… / difficulty / quit), fighter, arena
const pm = { view: 'main', p1: null, p2: null, arena: null };
function pauseView(view) {
  pm.view = view;
  document.querySelectorAll('#pause .pm-view').forEach(v => v.classList.toggle('hidden', v.dataset.view !== view));
  if (view === 'fighter') { pm.p1 = playerPick; pm.p2 = cpuPick; renderPausePicks(); }
  if (view === 'arena') { pm.arena = arenaTheme; renderPausePicks(); }
  const first = document.querySelector(`#pause .pm-view[data-view="${view}"] .selected, #pause .pm-view[data-view="${view}"] button`);
  requestAnimationFrame(() => (view === 'main' ? document.querySelector('#pause [data-act=resume]') : first)?.focus());
}
function renderPausePicks() {
  const card = (r, sel, dis) => `<button type="button" class="pm-card${sel ? ' selected' : ''}" data-id="${r.id}" aria-pressed="${sel}"${dis ? ' disabled' : ''} style="--c1:${r.c1};--c2:${r.c2}"><b>${r.name}</b><small>${r.title}</small></button>`;
  const all = Object.values(ROSTER);
  $('pm-p1').innerHTML = all.map(r => card(r, r.id === pm.p1, false)).join('');
  $('pm-p2').innerHTML = all.map(r => card(r, r.id === pm.p2, r.id === pm.p1)).join('')
    + `<button type="button" class="pm-card${pm.p2 === 'random' ? ' selected' : ''}" data-id="random" aria-pressed="${pm.p2 === 'random'}"><b>RANDOM</b><small>surprise me</small></button>`;
  $('pm-arena').innerHTML = Object.entries(ARENAS).map(([k, a]) =>
    `<button type="button" class="pm-card${k === pm.arena ? ' selected' : ''}" data-id="${k}" aria-pressed="${k === pm.arena}"><b>${a.name}</b><small>${a.desc}</small></button>`).join('');
}
function restartWith() {
  game.paused = false;
  $('pause').classList.add('hidden');
  held.clear(); pressed.clear();
  startMatch();
}
function quitToMenu() {
  game.paused = false;
  $('pause').classList.add('hidden');
  $('menu-btn').click();
}
$('pause').addEventListener('click', e => {
  const pick = e.target.closest('.pm-card');
  if (pick && !pick.disabled) {
    const id = pick.dataset.id, group = pick.parentElement.id;
    if (group === 'pm-p1') { pm.p1 = id; if (pm.p2 === id) pm.p2 = 'random'; }
    else if (group === 'pm-p2') pm.p2 = id;
    else if (group === 'pm-arena') pm.arena = id;
    renderPausePicks();
    $(group).querySelector(`[data-id="${id}"]`)?.focus();
    return;
  }
  const act = e.target.closest('[data-act]')?.dataset.act;
  switch (act) {
    case 'resume': togglePause(); break;
    case 'restart-round': game.paused = false; $('pause').classList.add('hidden'); held.clear(); pressed.clear(); resetRound(); break;
    case 'restart-match': restartWith(); break;
    case 'view-fighter': pauseView('fighter'); break;
    case 'view-arena': pauseView('arena'); break;
    case 'back': pauseView('main'); break;
    case 'quit': quitToMenu(); break;
    case 'apply-fighter':
      playerPick = pm.p1;
      if (pm.p2 === 'random' || pm.p2 === pm.p1) pickCpu(); else cpuPick = pm.p2;
      $('char-grid').querySelectorAll('.char-card').forEach(c => c.classList.toggle('selected', c.dataset.id === playerPick));
      const cp = $('cpu-pick'); if (cp) cp.textContent = `Opponent: ${ROSTER[cpuPick].name}`;
      restartWith();
      break;
    case 'apply-arena':
      setArena(pm.arena); renderArenaRow();
      restartWith();
      break;
  }
});
// keyboard inside the pause menu: arrows move focus, Esc goes back / resumes
function pauseKeys(e) {
  const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.code];
  if (!dir) return;
  e.preventDefault();
  const items = [...document.querySelectorAll(`#pause .pm-view[data-view="${pm.view}"] button:not([disabled])`)];
  const k = items.indexOf(document.activeElement);
  items[(k + dir + items.length) % items.length]?.focus();
}
$('start-btn').addEventListener('click', startMatch);
$('rematch-btn').addEventListener('click', startMatch);
$('menu-btn').addEventListener('click', () => {
  $('result').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  game.state = 'menu';
  clearProjectiles();
  pickCpu();
  createFighters();
  p1.reset(-1.4, Math.PI / 2); p2.reset(1.4, -Math.PI / 2);
});

p1.reset(-1.4, Math.PI / 2);
p2.reset(1.4, -Math.PI / 2);
$('hud')?.classList.add('hidden');
requestAnimationFrame(frame);

// debug handle
window.__game = { game, p1, p2, ai, camera, ROSTER, projectiles, arena, renderer, setArena, held, pressed };
createFighters();
p1.reset(-1.4, Math.PI / 2); p2.reset(1.4, -Math.PI / 2);

// game is ready: drop the FIGHT button's loading state and run a start queued before boot (index.html)
window.__gameReady = true;
$('start-btn').classList.remove('booting', 'queued');
if (window.__pendingStart) { window.__pendingStart = false; startMatch(); }
