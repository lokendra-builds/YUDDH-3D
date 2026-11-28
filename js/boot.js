// Tiny entry point: lets the static menu paint first, then pulls in the game (three.js, arena,
// fighters, ~2 MB of modules plus models/textures) once the visitor interacts or the page has been
// idle for a few seconds. Nothing here imports three.js.
let started = false;
const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'];
function start() {
  if (started) return;
  started = true;
  for (const e of EVENTS) window.removeEventListener(e, start, true);
  // same overlay js/main.js updates with progress
  if (!document.getElementById('loading')) {
    const msg = document.createElement('div');
    msg.id = 'loading';
    msg.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;font:700 22px sans-serif;color:#ffd27a;background:#000c;z-index:99;letter-spacing:3px';
    msg.textContent = 'LOADING FIGHTERS…';
    document.body.appendChild(msg);
  }
  // warm the HTTP cache for the big binaries while the modules download and the arena is built
  // (js/model.js + js/realistic.js request the same URLs later)
  for (const u of ['assets/models/UAL1_Standard.glb', 'assets/models/UAL2_Standard.glb', 'assets/models/Mannequin_F.glb',
    ...['Sports_Male_01', 'Male_Adult_05', 'Sports_Female_02', 'Male_Adult_18'].map(id => `assets/avatars/${id}/${id}.fbx`)])
    fetch(u, { priority: 'low' }).catch(() => {});
  import('./main.js').catch(e => {
    console.error('game failed to load', e);
    const m = document.getElementById('loading');
    if (m) m.textContent = 'FAILED TO LOAD – PLEASE RELOAD';
  });
}
for (const e of EVENTS) window.addEventListener(e, start, { capture: true, passive: true });
const idle = () => setTimeout(() => (window.requestIdleCallback ?? (f => f()))(start, { timeout: 1500 }), 5000);
if (document.readyState === 'complete') idle(); else window.addEventListener('load', idle, { once: true });
