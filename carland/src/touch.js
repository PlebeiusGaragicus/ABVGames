// Touch controls for iPads and phones: a thumb stick on the left half of the
// screen to drive, and big buttons on the right to boost, jump and switch the
// camera, plus a Menu button (an iPad has no Esc key). They show up only on
// touch screens, and hide again as soon as a key is pressed. They feed the
// same input as the keyboard (common.js), so online play works the same way.
import { touch, press, coarse, clamp } from './common.js';

const R = 60;   // how far the stick's knob can move from its middle, in CSS pixels

const layer = document.createElement('div');
layer.id = 'touch';
layer.innerHTML = `
  <div id="tZone"></div>
  <div id="tStick"><div id="tKnob"></div><span>drive</span></div>
  <button id="tMenu" aria-label="Menu">☰ Menu</button>
  <button id="tCam" class="tbtn" aria-label="Camera"><b>🎥</b></button>
  <button id="tBoost" class="tbtn" aria-label="Boost"><b>🔥</b><span>BOOST</span></button>
  <button id="tJump" class="tbtn" aria-label="Jump"><b>⬆️</b><span>JUMP</span></button>`;
document.body.append(layer);
const rotate = document.createElement('div');
rotate.id = 'rotate';
rotate.innerHTML = '<div><div class="big">📱↻</div>Turn your device sideways to play!<br><button id="rMenu">☰ Menu</button></div>';
document.body.append(rotate);

const $ = id => document.getElementById(id);
const zone = $('tZone'), stick = $('tStick'), knob = $('tKnob'), boostBtn = $('tBoost');

// ---------- touch mode on and off ----------
function setTouchMode(on) {
  if (document.body.classList.contains('touch') === on) return;
  document.body.classList.toggle('touch', on);
  if (!on) release();
}
if (coarse) setTouchMode(true);
addEventListener('touchstart', () => setTouchMode(true), { capture: true, passive: true });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouchMode(true); }, true);
addEventListener('keydown', () => setTouchMode(false), true);
// No pinch zoom on iPads, and no long-press menus anywhere.
addEventListener('gesturestart', e => e.preventDefault());
addEventListener('contextmenu', e => { if (document.body.classList.contains('touch')) e.preventDefault(); });

// ---------- the thumb stick ----------
let stickId = null, cx = 0, cy = 0;
function placeStick(x, y) { stick.style.left = x + 'px'; stick.style.top = y + 'px'; }
function restStick() {
  stick.classList.remove('held');
  stick.style.left = stick.style.top = '';
  knob.style.transform = '';
}
// Stick to car: up is gas, down (within 50 degrees of straight down) is reverse,
// and sideways steers. Pushing only sideways still drives forward, so a car
// turns where the thumb points.
function aim(dx, dy) {
  const len = Math.hypot(dx, dy), k = len > R ? R / len : 1;
  knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  const sx = dx * k / R, sy = -dy * k / R, m = Math.hypot(sx, sy);
  const q = v => Math.round(v * 20) / 20;   // in small steps, so a guest does not send every wobble
  if (m < 0.18) { touch.x = 0; touch.y = 0; return; }
  const back = sy < 0 && Math.abs(sx) < -sy * 1.19;
  touch.y = q(back ? -Math.min(1, m * 1.2) : Math.min(1, m * 1.25));
  touch.x = q(clamp(sx * 1.4, -1, 1));
}
zone.addEventListener('pointerdown', e => {
  e.preventDefault();
  if (stickId !== null) return;
  stickId = e.pointerId;
  zone.setPointerCapture?.(e.pointerId);
  const pad = R + 12;
  cx = clamp(e.clientX, pad, innerWidth - pad); cy = clamp(e.clientY, pad, innerHeight - pad);
  placeStick(cx, cy);
  stick.classList.add('held');
  aim(e.clientX - cx, e.clientY - cy);
});
zone.addEventListener('pointermove', e => { if (e.pointerId === stickId) { e.preventDefault(); aim(e.clientX - cx, e.clientY - cy); } });
function stickUp(e) {
  if (e.pointerId !== stickId) return;
  stickId = null; touch.x = 0; touch.y = 0;
  restStick();
}
zone.addEventListener('pointerup', stickUp);
zone.addEventListener('pointercancel', stickUp);
zone.addEventListener('lostpointercapture', stickUp);

// ---------- buttons ----------
function tap(btn, fn) {
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    btn.classList.add('down');
    fn();
  });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => btn.classList.remove('down'));
  btn.addEventListener('click', e => e.preventDefault());
}
tap($('tJump'), () => press('Space'));       // tap again in the air for the double jump
tap($('tCam'), () => press('KeyC'));
// Menu waits for the finger to lift (a click). Otherwise the menu would open under the finger, and the
// lift would land on whatever card or button is there.
for (const id of ['tMenu', 'rMenu']) $(id).addEventListener('click', () => press('Escape'));
// No mouse-style click after a tap on the driving buttons, so a tap never lands on a menu that just opened.
for (const id of ['tJump', 'tCam', 'tBoost']) $(id).addEventListener('touchstart', e => e.preventDefault(), { passive: false });
// Boost is held down, like Shift.
let boostId = null;
boostBtn.addEventListener('pointerdown', e => {
  e.preventDefault(); e.stopPropagation();
  boostId = e.pointerId;
  boostBtn.setPointerCapture?.(e.pointerId);
  boostBtn.classList.add('down');
  touch.boost = true;
});
function boostUp(e) {
  if (e.pointerId !== boostId) return;
  boostId = null; touch.boost = false;
  boostBtn.classList.remove('down');
}
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) boostBtn.addEventListener(ev, boostUp);

/** Let go of everything (a menu came up, or the keyboard took over). */
export function release() {
  stickId = null; boostId = null;
  touch.x = 0; touch.y = 0; touch.boost = false;
  restStick();
  layer.querySelectorAll('.down').forEach(b => b.classList.remove('down'));
}

/** The boost button doubles as the boost meter: a ring that fills up. */
let lastBoost = -1;
export function showBoost(v) {
  const b = Math.round(v);
  if (b !== lastBoost) { lastBoost = b; boostBtn.style.setProperty('--boost', b + '%'); boostBtn.classList.toggle('empty', b < 1); }
}

/** main.js says when a match is on the screen (and no menu covers it). */
let shown = false;
export function setPlaying(on) {
  if (on === shown) return;
  shown = on;
  document.body.classList.toggle('ingame', on);
  if (!on) release();
}
