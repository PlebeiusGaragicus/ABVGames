import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- input ----------
export const keys = new Set();
const pressed = new Set();
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
addEventListener('keydown', e => {
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
export const wasPressed = code => pressed.has(code);
const down = (...codes) => codes.some(c => keys.has(c));
export const axisX = () => (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
export const axisY = () => (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0);

// Mouse look only counts while the pointer is locked to the game.
export const mouse = { dx: 0, dy: 0, clicked: false };
addEventListener('mousemove', e => {
  if (!document.pointerLockElement) return;
  mouse.dx += e.movementX; mouse.dy += e.movementY;
});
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
