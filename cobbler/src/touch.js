// Playing on an iPad or a phone. The thumb stick and the big buttons only show up on touch screens, and they
// press the same keys as the keyboard (common.js), so the rest of the game works just the same.
//   walk:  thumb stick, ✋ Use (E), 🏃 Run (Shift), ☰ Menu (Esc), 🎵 music (M)
//   fight: thumb stick, ⚔️ Swing (Space), 🛡️ Shield (Shift), ☰ Menu (Esc)
//   mini:  🔨 Work (Space). The finger works right on the little picture too.
import { pressKey, releaseKey, stick, toggleMusic } from './common.js';

const $ = id => document.getElementById(id);
export const touch = { on: false, ctx: '' };
const held = new Map();            // pointerId -> key code it is holding down

function setOn(on) {
  if (touch.on === on) return;
  touch.on = on; document.body.classList.toggle('touch', on);
  if (!on) letGo();
}
function letGo() {
  for (const code of held.values()) releaseKey(code);
  held.clear(); stick.x = stick.y = 0; stickId = null; knob(0, 0);
  for (const b of document.querySelectorAll('#touch .tb')) b.classList.remove('down');
}

let stickId = null, sx = 0, sy = 0;
const STICK_R = 52;
function knob(dx, dy) { const k = $('stickKnob'); if (k) k.style.transform = `translate(${dx}px, ${dy}px)`; }
function moveStick(e) {
  let dx = e.clientX - sx, dy = e.clientY - sy;
  const d = Math.hypot(dx, dy); if (d > STICK_R) { dx *= STICK_R / d; dy *= STICK_R / d; }
  knob(dx, dy);
  const m = Math.min(1, d / STICK_R);
  if (m < 0.22) { stick.x = stick.y = 0; return; }       // a little dead spot in the middle, so resting your thumb does nothing
  stick.x = dx / STICK_R; stick.y = -dy / STICK_R;
}

export function initTouch() {
  const coarse = matchMedia('(pointer: coarse)');
  setOn(coarse.matches || navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches);
  addEventListener('touchstart', () => setOn(true), { passive: true, capture: true });
  addEventListener('keydown', e => { if (!e.repeat) setOn(false); }, true);         // a keyboard: hide the buttons again
  addEventListener('blur', letGo);
  // no pinch zoom, no double-tap zoom, no page dragging (Safari ignores user-scalable=no)
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, e => e.preventDefault());
  document.addEventListener('touchmove', e => { if (!e.target.closest?.('.scroll')) e.preventDefault(); }, { passive: false });

  const zone = $('stickZone');
  zone.addEventListener('pointerdown', e => {
    e.stopPropagation(); e.preventDefault();
    if (stickId !== null) return;
    stickId = e.pointerId; zone.setPointerCapture?.(e.pointerId);
    const r = $('stickBase').getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2;
    moveStick(e);
  });
  zone.addEventListener('pointermove', e => { if (e.pointerId === stickId) moveStick(e); });
  const end = e => { if (e.pointerId !== stickId) return; stickId = null; stick.x = stick.y = 0; knob(0, 0); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);

  for (const b of document.querySelectorAll('#touch .tb')) {
    b.addEventListener('pointerdown', e => {
      e.stopPropagation(); e.preventDefault(); b.classList.add('down');
      if (b.id === 'tbMusic') { toggleMusic(); return; }
      const code = b.dataset.key; if (!code) return;
      pressKey(code); held.set(e.pointerId, code); b.setPointerCapture?.(e.pointerId);
    });
    const up = e => { b.classList.remove('down'); const code = held.get(e.pointerId); if (code) { held.delete(e.pointerId); releaseKey(code); } };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
}

// Which buttons to show: 'walk', 'fight', 'mini' or '' (nothing: menus, talking, sleeping).
export function touchContext(ctx) {
  if (ctx === touch.ctx) return;
  touch.ctx = ctx; letGo();
  document.body.dataset.tctx = ctx;
  $('touch').dataset.ctx = ctx;
  for (const b of document.querySelectorAll('#touch [data-ctx]')) b.hidden = !b.dataset.ctx.split(' ').includes(ctx);
}
// The Use button lights up when there is something to use or somebody to talk to.
let lastUse = null;
export function touchUse(can) { if (can === lastUse) return; lastUse = can; $('tbUse')?.classList.toggle('ready', !!can); }
// Little-game help texts talk about keys and the mouse. On a touch screen, talk about fingers instead.
export function touchText(html) {
  if (!touch.on) return html;
  return html
    .replace(/Tap <kbd>A<\/kbd> and <kbd>D<\/kbd> in turn, or wiggle the mouse/g, 'Wiggle your finger to and fro on the picture')
    .replace(/with (<kbd>\w+<\/kbd>\s*)+or the mouse/g, 'with your finger on the picture')
    .replace(/Hold <kbd>Space<\/kbd>/g, 'Hold your finger on the picture (or 🔨)')
    .replace(/Press <kbd>Space<\/kbd>/g, 'Tap (or press 🔨)');
}
