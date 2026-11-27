import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- input ----------
// Touch screens (iPads and phones). TOUCH_DEVICE is fixed at start-up and only
// picks lighter graphics; touchUI.on says whether the on-screen buttons show.
export const TOUCH_DEVICE = matchMedia('(pointer: coarse)').matches;
export const PHONE = TOUCH_DEVICE && Math.min(screen.width, screen.height) < 600;
export const touchUI = { on: TOUCH_DEVICE, last: -1e9, stickX: 0, stickY: 0 };
// A finger also makes pretend mouse events. Those are not a real mouse.
export const fromTouch = () => performance.now() - touchUI.last < 800;
for (const type of ['touchstart', 'touchmove', 'touchend'])
  addEventListener(type, () => { touchUI.last = performance.now(); }, { capture: true, passive: true });
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') touchUI.last = performance.now(); }, true);
export const keys = new Set();
const pressed = new Set();
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
// Typing in a text box (a level name, a level code) is not playing the game.
export const typing = e => /^(INPUT|TEXTAREA)$/.test(e.target?.tagName ?? '');
addEventListener('keydown', e => {
  if (typing(e)) return;
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
export const wasPressed = code => pressed.has(code);
// The touch buttons press and hold pretend keys, so the game treats them just like the keyboard.
export function holdKey(code, on) {
  if (on && !keys.has(code)) pressed.add(code);
  if (on) keys.add(code); else keys.delete(code);
}
export const tapKey = code => pressed.add(code);
const down = (...codes) => codes.some(c => keys.has(c));
// The thumb stick adds to W A S D, and goes anywhere in between.
export const axisX = () => clamp((down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0) + touchUI.stickX, -1, 1);
export const axisY = () => clamp((down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0) + touchUI.stickY, -1, 1);
// The arrow keys look around, for playing without a mouse.
export const lookX = () => (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0);
export const lookY = () => (down('ArrowDown') ? 1 : 0) - (down('ArrowUp') ? 1 : 0);

// Moving the mouse always looks around, whether or not the game has grabbed
// the pointer. No click needed.
// aim is true while the right mouse button is held down.
export const mouse = { dx: 0, dy: 0, clicked: false, x: 0.5, inside: false, aim: false };
addEventListener('mousedown', e => { if (e.button === 2 && !fromTouch()) mouse.aim = true; });
addEventListener('mouseup', e => { if (e.button === 2) mouse.aim = false; });
addEventListener('blur', () => { mouse.aim = false; });
addEventListener('mousemove', e => {
  if (fromTouch()) return;
  mouse.dx += e.movementX; mouse.dy += e.movementY;
  mouse.x = e.clientX / innerWidth; mouse.inside = true;
});
document.addEventListener('mouseleave', () => { mouse.inside = false; });
// If the pointer is free and sits near the left or right edge, keep turning
// that way, so you can spin all the way round. Gives -1..1.
export function edgeLook() {
  if (document.pointerLockElement || !mouse.inside || touchUI.on) return 0;
  const a = Math.abs(mouse.x * 2 - 1);
  return a > 0.7 ? Math.sign(mouse.x - 0.5) * Math.min(1, (a - 0.7) / 0.3) : 0;
}
export const endFrame = () => { pressed.clear(); mouse.dx = 0; mouse.dy = 0; mouse.clicked = false; };

// ---------- math ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
// A random number maker that gives the same numbers for the same seed,
// so course 3 is always the same course 3.
export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- sound ----------
let ac;
// iPads and iPhones only play sound once a tap has started it, so wake it up on every tap until it runs.
function unlockAudio() {
  try {
    ac ??= new AudioContext();
    if (ac.state !== 'running') {
      ac.resume?.();
      const b = ac.createBufferSource();   // a tiny silent sound, which is what old iPads need
      b.buffer = ac.createBuffer(1, 1, 22050);
      b.connect(ac.destination); b.start(0);
    }
  } catch { /* audio is optional */ }
}
for (const type of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(type, unlockAudio, true);
export function sfx(freq = 440, dur = 0.12, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  try {
    ac ??= new AudioContext();
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + dur);
  } catch { /* audio is optional */ }
}
export function jingle(notes, step = 0.11, type = 'square', vol = 0.06) {
  notes.forEach((f, i) => sfx(f, step * 1.6, type, vol, 0, i * step));
}

export function disposeScene(scene) {
  scene.traverse(o => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) { m.map?.dispose(); m.dispose(); }
  });
}
