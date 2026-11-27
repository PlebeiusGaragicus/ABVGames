import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- input ----------
export const keys = new Set();
const pressed = new Set();
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Tab'];
addEventListener('keydown', e => {
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
export const wasPressed = (...codes) => codes.some(c => pressed.has(c));
export const endFrame = () => pressed.clear();
const down = (...codes) => codes.some(c => keys.has(c));
// The on-screen buttons (touch.js) press and let go of the same keys as the keyboard, so the game never needs to know.
export const pressKey = code => { pressed.add(code); keys.add(code); };
export const releaseKey = code => keys.delete(code);
// The touch thumb stick, from -1 to 1 (y = 1 is pushed up). It only counts when no walking key is held.
export const stick = { x: 0, y: 0 };
export const axisX = () => (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0) || stick.x;
export const axisY = () => (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0) || stick.y;

// ---------- math ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];
export const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

// ---------- sound ----------
let ac, noiseBuf;
// One sound engine for everything: blips, music and the villagers' voices (voice.js).
export const audio = () => (ac ??= new AudioContext());
export function sfx(freq = 440, dur = 0.12, type = 'square', vol = 0.06, slide = 0) {
  try {
    ac ??= new AudioContext();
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
// A short burst of filtered hiss: sweeping, cutting, splashing.
export function noise(dur = 0.15, vol = 0.08, freq = 1800) {
  try {
    ac ??= new AudioContext();
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(ac.destination);
    s.start(t, Math.random() * 0.5, dur);
  } catch { /* audio is optional */ }
}
export function jingle(notes, step = 0.11, type = 'triangle', vol = 0.07) {
  notes.forEach((f, i) => setTimeout(() => sfx(f, step * 1.8, type, vol), i * step * 1000));
}

// ---------- music ----------
// The background song loops quietly under the game. M turns it off and on.
// Browsers only let sound start after a key press or click, so we keep trying until one lands.
const MUSIC_KEY = 'cobbler1500.music';
const song = new Audio(new URL('../music/theme.mp3', import.meta.url).href);
song.loop = true; song.volume = 0.3;
let musicOn = true;
try { musicOn = localStorage.getItem(MUSIC_KEY) !== 'off'; } catch { /* no storage, music stays on */ }
const playSong = () => { if (musicOn && song.paused) song.play().catch(() => { /* waits for the first click */ }); };
function showMusic() { const el = document.getElementById('musicState'); if (el) el.textContent = musicOn ? 'on' : 'off'; }
export function toggleMusic() {
  musicOn = !musicOn;
  try { localStorage.setItem(MUSIC_KEY, musicOn ? 'on' : 'off'); } catch { /* fine */ }
  if (musicOn) playSong(); else song.pause();
  showMusic();
}
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat) toggleMusic(); else playSong(); });
addEventListener('pointerdown', playSong);
// iPads and iPhones only let sound start inside a tap, so the first tap wakes the sound engine up.
const unlock = () => {
  playSong();
  try { const a = audio(); if (a.state === 'running') return; a.resume(); const s = a.createBufferSource(); s.buffer = a.createBuffer(1, 1, 22050); s.connect(a.destination); s.start(0); } catch { /* no sound */ }
};
for (const ev of ['touchend', 'pointerup', 'click', 'keydown']) addEventListener(ev, unlock, { passive: true });
playSong(); showMusic();

// ---------- blocky bits ----------
const matCache = new Map();
export function mat(color, opts) {
  if (opts) return new THREE.MeshLambertMaterial({ color, ...opts });
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
export function box(w, h, d, color, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), color?.isMaterial ? color : mat(color, opts));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
export function cyl(r, h, color, seg = 12, r2 = r) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, seg), color?.isMaterial ? color : mat(color));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
// Put a mesh somewhere and return it, so building things reads as one line each.
export function put(parent, m, x = 0, y = 0, z = 0) { m.position.set(x, y, z); parent.add(m); return m; }

// Many little boxes melted into one mesh. Every box keeps its own colour, so one material paints them all.
// parts: [w, h, d, colour, x, y, z]
const PAINT = new THREE.MeshLambertMaterial({ vertexColors: true });
export function partsMesh(parts) {
  const P = [], N = [], K = [], c = new THREE.Color();
  for (const [w, h, d, color, x = 0, y = 0, z = 0] of parts) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), p = g.attributes.position, n = g.attributes.normal; c.set(color);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z); N.push(n.getX(i), n.getY(i), n.getZ(i)); K.push(c.r, c.g, c.b); }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(K, 3));
  const m = new THREE.Mesh(geo, PAINT); m.castShadow = true; m.receiveShadow = true;
  return m;
}

// A little blocky person from the 1500s. Origin at the feet, facing +z, about 1.9 tall.
// The body is one mesh and every arm and leg is one mesh, so a busy street stays quick to draw.
export function makePerson(o = {}) {
  const { tunic = 0x8a5a3a, legs = 0x4a3b2a, skin = 0xffcf9e, hair = 0x5b3a1a,
    hat = null, hatColor = 0x7a3b2e, skirt = false, apron = null } = o;
  const g = new THREE.Group();
  const limb = (x, y, w, h, d, color, tip) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    pivot.add(partsMesh([[w, h, d, color, 0, -h / 2, 0], ...(tip !== undefined ? [[w + 0.01, 0.14, d + 0.01, tip, 0, -h + 0.07, 0]] : [])]));
    g.add(pivot);
    return pivot;
  };
  const legL = limb(-0.15, 0.7, 0.27, 0.7, 0.3, legs, 0x3a2a1c);
  const legR = limb(0.15, 0.7, 0.27, 0.7, 0.3, legs, 0x3a2a1c);
  const armL = limb(-0.41, 1.33, 0.2, 0.62, 0.24, tunic, skin);
  const armR = limb(0.41, 1.33, 0.2, 0.62, 0.24, tunic, skin);
  const b = [skirt ? [0.68, 0.62, 0.44, tunic, 0, 0.48, 0] : [0.62, 0.2, 0.36, tunic, 0, 0.66, 0],
    [0.6, 0.65, 0.34, tunic, 0, 1.025, 0], [0.62, 0.08, 0.36, 0x3a2a1c, 0, 0.76, 0],           // belt
    [0.5, 0.5, 0.5, skin, 0, 1.6, 0], [0.54, 0.16, 0.54, hair, 0, 1.88, 0], [0.54, 0.3, 0.12, hair, 0, 1.7, -0.22],
    [0.09, 0.11, 0.02, 0x222233, -0.11, 1.64, 0.255], [0.09, 0.11, 0.02, 0x222233, 0.11, 1.64, 0.255], [0.2, 0.05, 0.02, 0x7a2e2e, 0, 1.48, 0.255]];
  if (hat === 'cap') b.push([0.6, 0.14, 0.6, hatColor, 0, 1.97, 0], [0.3, 0.1, 0.3, hatColor, 0.1, 2.08, 0]);
  if (hat === 'straw') b.push([0.95, 0.05, 0.95, 0xdcc36a, 0, 1.95, 0], [0.5, 0.2, 0.5, 0xdcc36a, 0, 2.06, 0]);
  if (hat === 'hood') b.push([0.6, 0.6, 0.5, hatColor, 0, 1.66, -0.08], [0.7, 0.16, 0.4, hatColor, 0, 1.36, 0]);
  if (hat === 'coif') b.push([0.58, 0.3, 0.58, 0xf4efe2, 0, 1.86, -0.02], [0.58, 0.4, 0.14, 0xf4efe2, 0, 1.6, -0.24]);
  if (hat === 'tall') b.push([0.66, 0.06, 0.66, hatColor, 0, 1.97, 0], [0.44, 0.34, 0.44, hatColor, 0, 2.15, 0]);
  if (hat === 'veil') b.push([0.6, 0.2, 0.6, hatColor, 0, 1.9, 0], [0.6, 0.7, 0.14, hatColor, 0, 1.55, -0.26], [0.3, 0.3, 0.3, hatColor, 0, 2.12, -0.05]);
  if (apron !== null) b.push([0.5, 0.78, 0.04, apron, 0, 0.82, 0.2]);
  g.add(partsMesh(b));
  const hold = new THREE.Group(); hold.position.set(0, 1.0, 0.5); g.add(hold);
  g.userData = { legL, legR, armL, armR, hold };
  return g;
}

// pose: 'carry' holds both arms out, 'work' swings the right arm by `swing` (0..1).
export function animPerson(g, phase, amt, pose, swing = 0) {
  const { legL, legR, armL, armR } = g.userData;
  const s = Math.sin(phase) * 0.9 * amt;
  legL.rotation.x = s; legR.rotation.x = -s;
  if (pose === 'carry') { armL.rotation.x = armR.rotation.x = -1.15; }
  else if (pose === 'work') { armL.rotation.x = -0.9; armR.rotation.x = -0.5 - swing * 1.6; }
  else { armL.rotation.x = -s; armR.rotation.x = s; }
}

export const LOOKS = [
  { tunic: 0x7d8f3c, legs: 0x4a3b2a, hair: 0x3b2413, hat: 'straw' },
  { tunic: 0xa0453a, legs: 0x2f2a3a, hair: 0x1d1410, hat: 'cap', hatColor: 0x2f3e6b },
  { tunic: 0x3f6aa8, legs: 0x3b3024, hair: 0xb9862f, skirt: true, hat: 'coif', skin: 0xf3c9a0 },
  { tunic: 0x6b4a8a, legs: 0x2a2a2a, hair: 0x5a2f18, skirt: true, skin: 0xe5b48a },
  { tunic: 0x6e5a48, legs: 0x3a3028, hair: 0x888888, hat: 'hood', hatColor: 0x6e5a48, skirt: true },
  { tunic: 0xc98a2b, legs: 0x4a2f1b, hair: 0x2a1a10, hat: 'cap', hatColor: 0x8a2f2f, skin: 0xc68e5e },
  { tunic: 0x2f7d6b, legs: 0x33281e, hair: 0xd9a441, skirt: true, hat: 'straw', skin: 0xf3c9a0 },
  { tunic: 0x8a2f4f, legs: 0x2b2233, hair: 0x111111, hat: 'cap', hatColor: 0x222222, skin: 0x8d5a3b },
];
