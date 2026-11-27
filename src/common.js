import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- math ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = list => list[Math.floor(Math.random() * list.length)];
export const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// ---------- sound ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};
export const sound = {
  on: store.get('pocketchess.sound') !== 'off',
  toggle() { this.on = !this.on; store.set('pocketchess.sound', this.on ? 'on' : 'off'); return this.on; },
};
let ac;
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
export function jingle(notes, step = 0.11, type = 'square') {
  notes.forEach((f, i) => setTimeout(() => sfx(f, step * 1.6, type, 0.06), i * step * 1000));
}
export const sounds = {
  select: () => sfx(880, 0.05, 'triangle', 0.05),
  move: () => { sfx(330, 0.07, 'triangle', 0.1); setTimeout(() => sfx(220, 0.06, 'sine', 0.1), 40); },
  capture: () => { sfx(240, 0.18, 'sawtooth', 0.07, -150); setTimeout(() => sfx(720, 0.06, 'square', 0.04), 30); },
  check: () => jingle([880, 1175], 0.09),
  nope: () => sfx(150, 0.1, 'square', 0.04),
  start: () => jingle([523, 784], 0.09, 'triangle'),
  win: () => jingle([523, 659, 784, 1047, 1319], 0.11),
  lose: () => jingle([392, 330, 262, 196], 0.17, 'triangle'),
  draw: () => jingle([440, 440, 392], 0.15, 'triangle'),
  click: () => sfx(660, 0.08, 'triangle', 0.06),
};
