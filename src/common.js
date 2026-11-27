import * as THREE from '../vendor/three.module.min.js';
export { THREE };

// ---------- input ----------
export const keys = new Set();
const pressed = new Set();
const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', e => {
  if (!e.repeat) pressed.add(e.code);
  keys.add(e.code);
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
export const wasPressed = code => pressed.has(code);
export const endFrame = () => pressed.clear();
// on-screen touch buttons "press" a key for one frame, just like the keyboard
export const pressKey = code => pressed.add(code);
// the touch thumb stick: x right, y up, each -1..1 (0,0 when nobody touches it)
export const touchStick = { x: 0, y: 0 };
const down = (...codes) => codes.some(c => keys.has(c));
export const axisX = () => clamp((down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0) + touchStick.x, -1, 1);
export const axisY = () => clamp((down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0) + touchStick.y, -1, 1);

// touch screens (iPads, phones) get on-screen controls and lighter graphics
export const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
export const IS_PHONE = IS_TOUCH && Math.min(screen.width, screen.height) < 600;

// ---------- math ----------
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrapAngle = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ---------- sound ----------
let ac;
// iPads only play sound once the AudioContext is made or resumed inside a tap
export function unlockAudio() {
  try {
    ac ??= new AudioContext();
    if (ac.state !== 'running') ac.resume();
    const b = ac.createBufferSource();
    b.buffer = ac.createBuffer(1, 1, 22050);
    b.connect(ac.destination); b.start(0);
  } catch { /* audio is optional */ }
}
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

// A little blocky person. Origin at the feet, facing +z, about 1.9 tall.
export function makeBlocky({ shirt = 0x3b82f6, pants = 0x24306b, skin = 0xffcf9e, hair = 0x5b3a1a } = {}) {
  const g = new THREE.Group();
  const limb = (x, y, w, h, d, color) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const m = box(w, h, d, color);
    m.position.y = -h / 2;
    pivot.add(m);
    g.add(pivot);
    return pivot;
  };
  const legL = limb(-0.15, 0.7, 0.27, 0.7, 0.3, pants);
  const legR = limb(0.15, 0.7, 0.27, 0.7, 0.3, pants);
  const torso = box(0.6, 0.65, 0.34, shirt); torso.position.y = 1.025; g.add(torso);
  const armL = limb(-0.41, 1.33, 0.2, 0.62, 0.24, shirt);
  const armR = limb(0.41, 1.33, 0.2, 0.62, 0.24, shirt);
  const head = box(0.5, 0.5, 0.5, skin); head.position.y = 1.6; g.add(head);
  const hairM = box(0.54, 0.16, 0.54, hair); hairM.position.y = 1.88; g.add(hairM);
  for (const x of [-0.11, 0.11]) {
    const eye = box(0.09, 0.11, 0.02, 0x222233); eye.position.set(x, 1.64, 0.255); eye.castShadow = false; g.add(eye);
  }
  const mouth = box(0.2, 0.05, 0.02, 0x7a2e2e); mouth.position.set(0, 1.48, 0.255); mouth.castShadow = false; g.add(mouth);
  g.userData = { legL, legR, armL, armR, torso };
  return g;
}

export function animBlocky(g, phase, amt) {
  const { legL, legR, armL, armR } = g.userData;
  const s = Math.sin(phase) * 0.9 * amt;
  legL.rotation.x = s; legR.rotation.x = -s;
  armL.rotation.x = -s; armR.rotation.x = s;
}

export const KID_LOOKS = [
  { shirt: 0xff5d5d, pants: 0x3a3a55, hair: 0x2b1b10 },
  { shirt: 0xffc93c, pants: 0x355070, hair: 0xd9a441, skin: 0xf3c9a0 },
  { shirt: 0x4cd97b, pants: 0x4a3b2a, hair: 0x111111, skin: 0xc68e5e },
  { shirt: 0xb07cff, pants: 0x22223b, hair: 0xb5432b },
  { shirt: 0xff8fc7, pants: 0x3d5a80, hair: 0x4a2c17, skin: 0x8d5a3b },
  { shirt: 0x46c9e5, pants: 0x513b56, hair: 0xeeeeee },
];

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
  sun.shadow.mapSize.setScalar(IS_TOUCH ? 1024 : 2048);
  const c = sun.shadow.camera;
  c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 1; c.far = size * 3;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  return sun;
}
