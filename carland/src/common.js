import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- input ----------
export const keys = new Set();
const pressed = new Set();
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
// While the online lobby is on top, the keyboard belongs to it (room codes, buttons), not to the game.
const menuOnTop = () => !!document.querySelector('.abvl:not([hidden])');
addEventListener('keydown', e => {
  if (menuOnTop()) return;
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
export const wasPressed = code => pressed.has(code);
export const endFrame = () => pressed.clear();
const down = (...codes) => codes.some(c => keys.has(c));
// The on-screen touch controls (touch.js) write here: the thumb stick (x steer, y gas) and the boost button.
export const touch = { x: 0, y: 0, boost: false };
/** A touch button acts like a quick key press (Space, KeyC, Escape...). */
export const press = code => pressed.add(code);
export const axisX = () => (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) || touch.x;
export const axisY = () => (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0) || touch.y;
export const boostHeld = () => down('ShiftLeft', 'ShiftRight') || touch.boost;
/** True on phones and tablets (a finger is the main pointer). */
export const coarse = matchMedia('(pointer: coarse)').matches;

// ---------- math ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const rand = (a, b) => a + Math.random() * (b - a);

// ---------- sound ----------
let ac;
// iPads and iPhones only play sound after a tap has started (or woken) the audio.
function unlockAudio() {
  try {
    ac ??= new AudioContext();
    if (ac.state !== 'running') ac.resume();
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
  } catch { /* audio is optional */ }
}
for (const ev of ['touchend', 'pointerup']) addEventListener(ev, () => { if (!ac || ac.state !== 'running') unlockAudio(); }, true);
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
export function jingle(notes, step = 0.11, type = 'square') {
  notes.forEach((f, i) => setTimeout(() => sfx(f, step * 1.6, type, 0.06), i * step * 1000));
}

// ---------- blocky bits ----------
export function box(w, h, d, color, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, ...opts }));
  m.castShadow = true;
  return m;
}

export function disposeScene(scene) {
  scene.traverse(o => {
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) { m.map?.dispose(); m.dispose(); }
  });
}

export function addLights(scene, size) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556070, 1.5));
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.0);
  sun.position.set(size * 0.4, size, size * 0.3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarse ? 1024 : 2048);   // smaller on phones and tablets, to keep it smooth
  const c = sun.shadow.camera;
  c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = size * 3;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  return sun;
}
