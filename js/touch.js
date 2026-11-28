// On-screen touch controls (virtual joystick + action buttons).
// They don't have their own input path: every touch just adds/removes the same
// KeyboardEvent.code values in the `held` / `pressed` sets that the keyboard uses,
// so readPlayerInput() in main.js handles touch and keys the same way.
//
// Shown only on touch devices: primary pointer is coarse, the first real touch
// happens, or ?touch=1 is in the URL (handy for desktop testing).

const STICK_RADIUS = 52;      // px of thumb travel for full deflection
const DEAD_X = 0.38;          // horizontal deadzone (fraction of radius)
const DOWN_Y = 0.5;           // push down past this = crouch (S)
const UP_Y = 0.55;            // push up past this = jump (W, edge-triggered)

export function initTouch({ held, pressed, pause }) {
  const root = document.documentElement;
  const enable = () => root.classList.add('touch');
  const forced = new URLSearchParams(location.search).get('touch');
  if (forced === '1' || matchMedia('(pointer: coarse)').matches) enable();
  if (forced !== '0') window.addEventListener('touchstart', enable, { once: true, passive: true });

  const press = code => { if (!held.has(code)) pressed.add(code); held.add(code); };
  const release = code => held.delete(code);

  // ---------------------------------------------------------------- action buttons
  // data-key may list several codes ("KeyJ KeyK" = throw)
  document.querySelectorAll('#touch-controls [data-key]').forEach(btn => {
    const codes = btn.dataset.key.split(' ');
    const ids = new Set();
    const up = e => {
      if (!ids.delete(e.pointerId)) return;
      if (!ids.size) { codes.forEach(release); btn.classList.remove('on'); }
    };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      ids.add(e.pointerId);
      btn.setPointerCapture?.(e.pointerId);
      codes.forEach(press);
      btn.classList.add('on');
      navigator.vibrate?.(8);
    });
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });

  const pauseBtn = document.getElementById('tc-pause');
  pauseBtn?.addEventListener('pointerdown', e => { e.preventDefault(); pause(); });
  // keyboard / screen-reader activation (pointerdown already handled real taps)
  pauseBtn?.addEventListener('click', e => { if (e.detail === 0) pause(); });

  // ---------------------------------------------------------------- floating joystick
  // touch anywhere in the left zone: the stick base jumps under the thumb
  const zone = document.getElementById('tc-stick-zone');
  const stick = document.getElementById('tc-stick');
  const knob = stick?.querySelector('.tc-knob');
  if (zone && stick && knob) {
    let active = null, ox = 0, oy = 0;
    const dirs = { KeyA: false, KeyD: false, KeyW: false, KeyS: false };
    const set = (code, on) => {
      if (dirs[code] === on) return;
      dirs[code] = on;
      on ? press(code) : release(code);
    };
    const move = (x, y) => {
      let dx = x - ox, dy = y - oy;
      const d = Math.hypot(dx, dy);
      if (d > STICK_RADIUS) { dx *= STICK_RADIUS / d; dy *= STICK_RADIUS / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      const nx = dx / STICK_RADIUS, ny = dy / STICK_RADIUS;
      set('KeyD', nx > DEAD_X);
      set('KeyA', nx < -DEAD_X);
      set('KeyS', ny > DOWN_Y);
      set('KeyW', ny < -UP_Y);
    };
    const end = e => {
      if (active !== e.pointerId) return;
      active = null;
      Object.keys(dirs).forEach(c => set(c, false));
      knob.style.transform = '';
      stick.classList.remove('on');
      stick.style.left = stick.style.top = '';
    };
    zone.addEventListener('pointerdown', e => {
      if (active !== null) return;
      e.preventDefault();
      active = e.pointerId;
      zone.setPointerCapture?.(e.pointerId);
      const r = zone.getBoundingClientRect();
      ox = e.clientX; oy = e.clientY;
      stick.style.left = (ox - r.left) + 'px';
      stick.style.top = (oy - r.top) + 'px';
      stick.classList.add('on');
      move(e.clientX, e.clientY);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === active) move(e.clientX, e.clientY); });
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    zone.addEventListener('lostpointercapture', end);
  }

  // ---------------------------------------------------------------- fullscreen + landscape
  // phones lose a lot of height to browser chrome; go fullscreen when a match starts
  const goFull = () => {
    if (!root.classList.contains('touch') || document.fullscreenElement || !root.requestFullscreen) return;
    root.requestFullscreen({ navigationUI: 'hide' })
      .then(() => screen.orientation?.lock?.('landscape'))
      .catch(() => {});
  };
  ['start-btn', 'rematch-btn'].forEach(id => document.getElementById(id)?.addEventListener('click', goFull));

  // ---------------------------------------------------------------- portrait prompt
  document.getElementById('rotate-dismiss')?.addEventListener('click', () => root.classList.add('rotate-ok'));
}
