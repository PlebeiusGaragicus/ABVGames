import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- math ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** A steady pretend-random number from 0 to 1 for a piece of text (same text, same number). */
export function hash01(text, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---------- sound ----------
let ac;
export const sound = { on: true };
// iPads and iPhones only let a page make sound once it has been tapped, and only when the sound system is
// started (or woken up) right inside that tap. So wake it on every tap until it is running.
function unlockAudio() {
  try {
    ac ??= new AudioContext();
    if (ac.state !== 'running') {
      ac.resume();
      const b = ac.createBufferSource();   // a silent blip: older iPhones need something to play
      b.buffer = ac.createBuffer(1, 1, 22050);
      b.connect(ac.destination);
      b.start(0);
    }
  } catch { /* audio is optional */ }
}
for (const type of ['pointerup', 'touchend', 'keydown']) addEventListener(type, unlockAudio, { capture: true, passive: true });

/** Touch screens get the touch hints. The first key press switches back to the keyboard ones. */
const root = document.documentElement;
if (matchMedia('(pointer: coarse)').matches) root.classList.add('touch');
addEventListener('touchstart', () => root.classList.add('touch'), { capture: true, passive: true });
addEventListener('keydown', e => { if (!e.target?.closest?.('input, textarea')) root.classList.remove('touch'); }, { capture: true, passive: true });
export const isTouch = () => root.classList.contains('touch');
/** A phone (not a tablet): a small touch screen. */
export const isPhone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
export function sfx(freq = 440, dur = 0.12, type = 'square', vol = 0.06, slide = 0) {
  if (!sound.on) return;
  try {
    ac ??= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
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
  notes.forEach((f, i) => setTimeout(() => f && sfx(f, step * 1.6, type, vol), i * step * 1000));
}
/** Every sound the game makes, by name. */
export const sounds = {
  click: () => sfx(620, 0.07, 'triangle', 0.07),
  deal: () => sfx(rand(820, 980), 0.05, 'triangle', 0.05, -400),
  play: () => { sfx(330, 0.09, 'triangle', 0.09, 260); sfx(140, 0.07, 'sine', 0.08); },
  draw: () => sfx(520, 0.12, 'sine', 0.07, -260),
  pass: () => sfx(300, 0.14, 'sine', 0.06, -120),
  nope: () => sfx(160, 0.14, 'square', 0.04, -40),
  eight: () => jingle([523, 659, 784, 1047, 1319], 0.07, 'triangle', 0.08),
  shuffle: () => { for (let i = 0; i < 7; i++) setTimeout(() => sfx(rand(500, 900), 0.04, 'triangle', 0.04, -300), i * 45); },
  turn: () => jingle([784, 1047], 0.12, 'sine', 0.09),
  win: () => jingle([523, 659, 784, 1047, 0, 784, 1047, 1319, 1568], 0.12, 'square', 0.06),
  lose: () => jingle([392, 349, 311, 262], 0.2, 'triangle', 0.07),
};

// ---------- blocky bits ----------
export function box(w, h, d, color, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, ...opts }));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
export function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
