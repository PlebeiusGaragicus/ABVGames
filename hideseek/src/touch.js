// Touch controls for iPads and phones: a thumb stick on the left half of the
// screen, round buttons on the right, and tappable "keys" anywhere in the page
// (any element with data-key="KeyR" etc). They only show on touch screens and
// hide again as soon as someone uses a real keyboard.
import { touchStick, pressKey, unlockAudio, IS_TOUCH, clamp } from './common.js';

const body = document.body;
const $ = id => document.getElementById(id);

export function setupTouch() {
  const setTouch = on => body.classList.toggle('touch', on);
  setTouch(IS_TOUCH);
  addEventListener('touchstart', () => setTouch(true), { passive: true, capture: true });
  addEventListener('keydown', () => setTouch(false), { capture: true });

  // sound on iOS starts inside a tap
  addEventListener('touchend', unlockAudio, { passive: true, capture: true });
  addEventListener('pointerup', unlockAudio, { capture: true });

  // no pinch zoom, double-tap zoom, page dragging or long-press menus
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'])
    document.addEventListener(ev, e => e.preventDefault());
  document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  // anything with data-key acts like pressing that key (game-over buttons, Menu, Restart)
  // (the key fires on click, after the finger lifts, so the same tap can't also hit the menu that appears)
  document.addEventListener('pointerdown', e => e.target.closest?.('[data-key]')?.classList.add('down'));
  document.addEventListener('click', e => {
    const b = e.target.closest?.('[data-key]');
    if (b) { e.preventDefault(); pressKey(b.dataset.key); }
  });
  const lift = () => document.querySelectorAll('[data-key].down').forEach(b => b.classList.remove('down'));
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);

  // ----- thumb stick: appears where your thumb lands, springs back when you let go -----
  const zone = $('stickZone'), base = $('stick'), knob = $('knob');
  const R = 56;   // how far the knob can move
  let id = null, ox = 0, oy = 0;
  const rest = () => {
    id = null; touchStick.x = touchStick.y = 0;
    base.classList.remove('active'); base.style.left = base.style.top = '';
    knob.style.transform = '';
  };
  zone.addEventListener('pointerdown', e => {
    if (id !== null) return;
    e.preventDefault();
    id = e.pointerId;
    zone.setPointerCapture?.(id);
    ox = clamp(e.clientX, R + 14, innerWidth - R - 14);
    oy = clamp(e.clientY, R + 14, innerHeight - R - 14);
    base.classList.add('active');
    base.style.left = ox + 'px'; base.style.top = oy + 'px';
    drag(e);
  });
  const drag = e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx *= R / d; dy *= R / d; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const k = Math.min(1, d / R), dead = 0.15;
    const m = k < dead ? 0 : (k - dead) / (1 - dead) / (k || 1);   // keep the direction, remove the wobble
    touchStick.x = dx / R * m;
    touchStick.y = -dy / R * m;
  };
  zone.addEventListener('pointermove', drag);
  const up = e => { if (e.pointerId === id) rest(); };
  zone.addEventListener('pointerup', up);
  zone.addEventListener('pointercancel', up);
  zone.addEventListener('lostpointercapture', up);
  addEventListener('blur', rest);
  return { reset: rest };
}
