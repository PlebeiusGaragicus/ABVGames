// Everything you can see: the garden, the table, the board and the pieces.
// The view only draws a game state it is given; it knows no chess rules.
import { THREE, rand, pick, lerp, ease, clamp, isPhone } from './common.js';
import { kingSquare } from './chess.js';

const LIGHT_SQ = 0xf3e6c0, DARK_SQ = 0x58a06b;
const SETS = {
  w: { body: 0xfffaf0, trim: 0xffae1f },
  b: { body: 0x343963, trim: 0xff5a7d },
};
const SEG = 14;
const FOV = 27, PITCH_PLAY = 0.86, PITCH_MENU = 0.3;
const TABLE_Y = -0.34, GROUND_Y = -4.6;

export const sqX = sq => (sq & 7) - 3.5;
export const sqZ = sq => 3.5 - (sq >> 3);

// ---------- piece shapes ----------
const lathe = pts => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), SEG);
const BASE = [[0, 0], [0.34, 0], [0.37, 0.06], [0.34, 0.13]];
const shapes = {};
function shape(type) {
  if (shapes[type]) return shapes[type];
  const parts = [];
  const add = (geometry, mat = 'body', x = 0, y = 0, z = 0, rx = 0, ry = 0) => parts.push({ geometry, mat, pos: [x, y, z], rot: [rx, ry, 0] });
  const ball = (r, sy = 1) => { const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, sy, 1); return g; };
  if (type === 'p') {
    add(lathe([[0, 0], [0.3, 0], [0.32, 0.06], [0.3, 0.12], [0.2, 0.19], [0.13, 0.42], [0.21, 0.47], [0.21, 0.53], [0, 0.53]]));
    add(new THREE.CylinderGeometry(0.225, 0.225, 0.05, SEG), 'trim', 0, 0.5, 0);
    add(ball(0.2), 'body', 0, 0.7, 0);
  } else if (type === 'r') {
    add(lathe([...BASE, [0.25, 0.21], [0.22, 0.62], [0.31, 0.7], [0.31, 0.86], [0, 0.86]]));
    add(new THREE.CylinderGeometry(0.265, 0.265, 0.05, SEG), 'trim', 0, 0.3, 0);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(new THREE.BoxGeometry(0.2, 0.16, 0.2), 'trim', x * 0.17, 0.93, z * 0.17);
  } else if (type === 'n') {
    add(lathe([...BASE, [0.25, 0.21], [0.23, 0.32], [0, 0.32]]));
    add(new THREE.CylinderGeometry(0.245, 0.245, 0.05, SEG), 'trim', 0, 0.3, 0);
    add(new THREE.BoxGeometry(0.26, 0.74, 0.36), 'body', 0, 0.62, -0.04, 0.3);      // neck
    add(new THREE.BoxGeometry(0.25, 0.3, 0.42), 'body', 0, 1.0, 0.1, 0.2);          // head
    add(new THREE.BoxGeometry(0.2, 0.22, 0.3), 'body', 0, 0.9, 0.4, 0.5);           // nose
    add(new THREE.BoxGeometry(0.09, 0.7, 0.12), 'trim', 0, 0.74, -0.25, 0.3);       // mane
    for (const x of [-0.08, 0.08]) add(new THREE.ConeGeometry(0.06, 0.2, 4), 'trim', x, 1.22, -0.04);   // ears
    for (const x of [-0.13, 0.13]) add(new THREE.BoxGeometry(0.03, 0.07, 0.07), 'trim', x, 1.05, 0.2);   // eyes
  } else if (type === 'b') {
    add(lathe([...BASE, [0.22, 0.21], [0.12, 0.64], [0.22, 0.7], [0.22, 0.76], [0, 0.76]]));
    add(new THREE.CylinderGeometry(0.235, 0.235, 0.05, SEG), 'trim', 0, 0.73, 0);
    add(ball(0.2, 1.45), 'body', 0, 1.0, 0);
    add(ball(0.08), 'trim', 0, 1.33, 0);
  } else if (type === 'q') {
    add(lathe([[0, 0], [0.38, 0], [0.41, 0.06], [0.38, 0.13], [0.27, 0.23], [0.14, 0.82], [0.25, 0.9], [0.25, 0.96], [0.17, 1.01], [0.28, 1.2], [0, 1.15]]));
    add(new THREE.CylinderGeometry(0.265, 0.265, 0.05, SEG), 'trim', 0, 0.93, 0);
    for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(0.065, 0.2, 5), 'trim', Math.sin(i * Math.PI / 3) * 0.23, 1.28, Math.cos(i * Math.PI / 3) * 0.23);
    add(ball(0.11), 'trim', 0, 1.26, 0);
  } else {
    add(lathe([[0, 0], [0.38, 0], [0.41, 0.06], [0.38, 0.13], [0.27, 0.23], [0.15, 0.88], [0.26, 0.96], [0.26, 1.02], [0.18, 1.07], [0.29, 1.27], [0, 1.31]]));
    add(new THREE.CylinderGeometry(0.275, 0.275, 0.05, SEG), 'trim', 0, 0.99, 0);
    add(new THREE.BoxGeometry(0.11, 0.4, 0.11), 'trim', 0, 1.5, 0);
    add(new THREE.BoxGeometry(0.34, 0.11, 0.11), 'trim', 0, 1.54, 0);
  }
  return (shapes[type] = parts);
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#3f9ff0'); grad.addColorStop(0.45, '#bfe6ff'); grad.addColorStop(1, '#d6f0ff');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function labelTexture(ch) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.font = '900 46px "Baloo 2", "Fredoka", "Nunito", ui-rounded, system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffe9c4';
  g.fillText(ch, 32, 35);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createView(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, isPhone() ? 1.5 : 2));   // phones: fewer pixels, cooler battery
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0xd0ecff, 50, 190);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 2, 500);

  const flat = (color, opts = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts });
  const mesh = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x7fae6a, 1.5));
  const sun = new THREE.DirectionalLight(0xfff1d0, 2.3);
  sun.position.set(7, 17, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(isPhone() ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  // ---------- garden ----------
  // No flat shading on the lawn: flat shading works out its own normals per pixel, and on triangles this huge
  // that goes wrong (black stripes) on some graphics drivers.
  const grass = mesh(new THREE.CircleGeometry(260, 48), new THREE.MeshLambertMaterial({ color: 0x7ed46b }), 0, GROUND_Y, 0);
  grass.rotation.x = -Math.PI / 2;
  const patio = mesh(new THREE.CylinderGeometry(11.5, 11.8, 0.2, 10), flat(0xe6d9bd), 0, GROUND_Y + 0.1, 0);
  patio.receiveShadow = true;
  const wood = flat(0xecc88e), darkWood = flat(0x9a6238);
  const top = mesh(new THREE.CylinderGeometry(7.0, 7.0, 0.36, 32), wood, 0, TABLE_Y - 0.18, 0);
  top.receiveShadow = true; top.castShadow = true;
  mesh(new THREE.CylinderGeometry(7.12, 6.9, 0.2, 32), darkWood, 0, TABLE_Y - 0.44, 0).castShadow = true;
  mesh(new THREE.CylinderGeometry(0.8, 1.1, 3.8, 10), darkWood, 0, GROUND_Y + 2.1, 0).castShadow = true;
  mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.3, 10), darkWood, 0, GROUND_Y + 0.35, 0);
  for (const z of [-9.6, 9.6]) {   // a stool for each player
    mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.4, 12), flat(z > 0 ? 0xff8a3d : 0x4b6cff), 0, GROUND_Y + 2.3, z).castShadow = true;
    mesh(new THREE.CylinderGeometry(0.35, 0.5, 2.1, 8), darkWood, 0, GROUND_Y + 1.05, z);
  }
  const blob = new THREE.MeshBasicMaterial({ color: 0x2c6b33, transparent: true, opacity: 0.3, depthWrite: false });
  const leaf = [flat(0x3fae5a), flat(0x58c46a), flat(0x2f9a52)], trunk = flat(0x8a5a36);
  for (let i = 0; i < 26; i++) {   // trees
    const a = i / 26 * Math.PI * 2 + rand(-0.08, 0.08), r = rand(20, 58), s = rand(0.9, 1.7);
    const x = Math.sin(a) * r, z = Math.cos(a) * r, g = new THREE.Group();
    g.position.set(x, GROUND_Y, z);
    mesh(new THREE.CylinderGeometry(0.35 * s, 0.5 * s, 2.2 * s, 6), trunk, 0, 1.1 * s, 0, g);
    const m = pick(leaf);
    if (i % 3) {
      mesh(new THREE.ConeGeometry(2.0 * s, 3.0 * s, 7), m, 0, 3.2 * s, 0, g);
      mesh(new THREE.ConeGeometry(1.5 * s, 2.4 * s, 7), m, 0, 4.8 * s, 0, g);
    } else mesh(new THREE.IcosahedronGeometry(2.1 * s, 0), m, 0, 3.6 * s, 0, g).rotation.y = rand(0, 3);
    const shade = mesh(new THREE.CircleGeometry(2.3 * s, 12), blob, 0, 0.03, 0, g);
    shade.rotation.x = -Math.PI / 2;
    scene.add(g);
  }
  const petals = [0xff7aa8, 0xffd23f, 0xffffff, 0xb48cff, 0xff8a3d].map(c => flat(c));
  const bud = new THREE.IcosahedronGeometry(0.2, 0), bush = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 70; i++) {
    const a = rand(0, Math.PI * 2), r = rand(12.5, 34);
    mesh(bud, pick(petals), Math.sin(a) * r, GROUND_Y + 0.16, Math.cos(a) * r);
  }
  for (let i = 0; i < 14; i++) {
    const a = rand(0, Math.PI * 2), r = rand(13.5, 30), s = rand(0.7, 1.3);
    mesh(bush, pick(leaf), Math.sin(a) * r, GROUND_Y + 0.5 * s, Math.cos(a) * r).scale.set(s * 1.2, s * 0.8, s * 1.2);
  }
  for (let i = 0; i < 9; i++) {   // far hills
    const a = i / 9 * Math.PI * 2 + rand(-0.2, 0.2), r = rand(95, 130), s = rand(18, 30);
    mesh(bush, leaf[i % 3], Math.sin(a) * r, GROUND_Y - s * 0.25, Math.cos(a) * r).scale.set(s * 1.6, s * 0.7, s * 1.6);
  }
  const clouds = new THREE.Group(), cloudMat = flat(0xffffff, { fog: false });
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2 + rand(-0.2, 0.2), r = rand(75, 120), g = new THREE.Group();
    g.position.set(Math.sin(a) * r, rand(14, 34), Math.cos(a) * r);
    for (let k = 0; k < 4; k++) mesh(bush, cloudMat, (k - 1.5) * 4.2, rand(-0.6, 0.6), rand(-1.5, 1.5), g).scale.set(rand(3.5, 5), rand(2.2, 3), rand(3, 4));
    clouds.add(g);
  }
  scene.add(clouds);

  // ---------- board ----------
  const board = new THREE.Group();
  scene.add(board);
  const sqGeo = new THREE.BoxGeometry(1, 0.12, 1), sqMat = [flat(DARK_SQ), flat(LIGHT_SQ)];
  for (let sq = 0; sq < 64; sq++) mesh(sqGeo, sqMat[((sq & 7) + (sq >> 3)) & 1], sqX(sq), -0.06, sqZ(sq), board).receiveShadow = true;
  const frameMat = flat(0x6a3b22);
  for (const [w, d, x, z] of [[9.2, 0.6, 0, 4.3], [9.2, 0.6, 0, -4.3], [0.6, 8, 4.3, 0], [0.6, 8, -4.3, 0]]) {
    const f = mesh(new THREE.BoxGeometry(w, 0.36, d), frameMat, x, -0.15, z, board);
    f.receiveShadow = true; f.castShadow = true;
  }
  mesh(new THREE.BoxGeometry(8, 0.2, 8), frameMat, 0, -0.22, 0, board);
  const labelGeo = new THREE.PlaneGeometry(0.42, 0.42);
  const labels = { w: new THREE.Group(), b: new THREE.Group() };   // each side reads its own letters and numbers
  board.add(labels.w, labels.b);
  for (let i = 0; i < 8; i++) {
    const letter = new THREE.MeshBasicMaterial({ map: labelTexture('abcdefgh'[i]), transparent: true, depthWrite: false });
    const number = new THREE.MeshBasicMaterial({ map: labelTexture(String(i + 1)), transparent: true, depthWrite: false });
    for (const [mat, x, z, turn] of [[letter, i - 3.5, 4.3, 0], [letter, i - 3.5, -4.3, Math.PI], [number, -4.3, 3.5 - i, 0], [number, 4.3, 3.5 - i, Math.PI]]) {
      const l = mesh(labelGeo, mat, x, 0.035, z, turn ? labels.b : labels.w);
      l.rotation.set(-Math.PI / 2, 0, turn);
    }
  }

  // ---------- highlights ----------
  const marks = new THREE.Group();
  board.add(marks);
  const markGeo = new THREE.PlaneGeometry(0.98, 0.98);
  const overlay = (color, opacity, y) => {
    const m = mesh(markGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), 0, y, 0, marks);
    m.rotation.x = -Math.PI / 2; m.visible = false;
    return m;
  };
  const lastA = overlay(0xffe14d, 0.5, 0.006), lastB = overlay(0xffe14d, 0.62, 0.006);
  const selMark = overlay(0x45c8ff, 0.7, 0.008), checkMark = overlay(0xff3b3b, 0.75, 0.01);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0x14306b, transparent: true, opacity: 0.45, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.8, depthWrite: false });
  const dotGeo = new THREE.CircleGeometry(0.17, 20), ringGeo = new THREE.RingGeometry(0.36, 0.47, 28);
  const dots = [];
  for (let i = 0; i < 28; i++) {
    const d = mesh(dotGeo, dotMat, 0, 0.012, 0, marks);
    d.rotation.x = -Math.PI / 2; d.visible = false;
    dots.push(d);
  }
  const place = (m, sq) => { m.visible = sq >= 0; if (sq >= 0) { m.position.x = sqX(sq); m.position.z = sqZ(sq); } };

  // ---------- pieces ----------
  const mats = {};
  for (const c of 'wb') {
    mats[c] = {
      body: new THREE.MeshStandardMaterial({ color: SETS[c].body, flatShading: true, roughness: 0.55, metalness: 0.05 }),
      trim: new THREE.MeshStandardMaterial({ color: SETS[c].trim, flatShading: true, roughness: 0.4, metalness: 0.25 }),
    };
  }
  const pieces = new THREE.Group(), fx = new THREE.Group();
  board.add(pieces, fx);
  const at = new Array(64).fill(null);   // the piece model standing on each square
  function setModel(g, code) {
    g.clear();
    const color = code < 'a' ? 'w' : 'b';
    for (const part of shape(code.toLowerCase())) {
      const m = new THREE.Mesh(part.geometry, mats[color][part.mat]);
      m.position.set(...part.pos); m.rotation.set(...part.rot);
      m.castShadow = true; m.receiveShadow = true;
      g.add(m);
    }
    // Knights stand side-on so both players see a horse, and lean towards the other side.
    g.rotation.y = code.toLowerCase() === 'n' ? (color === 'w' ? -Math.PI / 2 - 0.5 : Math.PI / 2 - 0.5) : 0;
    g.userData.code = code;
  }
  function spawn(code, sq) {
    const g = new THREE.Group();
    setModel(g, code);
    g.position.set(sqX(sq), 0, sqZ(sq));
    g.scale.setScalar(1.08);
    g.userData.sq = sq;
    pieces.add(g);
    at[sq] = g;
    return g;
  }
  function remove(sq) { const g = at[sq]; if (g) { pieces.remove(g); at[sq] = null; } }
  function slide(g, to, onDone) {
    const type = g.userData.code.toLowerCase();
    g.userData.sq = to;
    g.userData.tween = { x0: g.position.x, z0: g.position.z, x1: sqX(to), z1: sqZ(to), t: 0, dur: 0.36, hop: type === 'n' ? 1.1 : 0.28, onDone };
  }

  // ---------- particles ----------
  const bitGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14), bits = [];
  for (let i = 0; i < 150; i++) {
    const b = mesh(bitGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), 0, 0, 0, fx);
    b.visible = false;
    b.userData = { life: 0, max: 1, v: new THREE.Vector3(), spin: new THREE.Vector3(), g: 9 };
    bits.push(b);
  }
  let bitNext = 0;
  function emit(x, y, z, color, speed, up, life, gravity = 9, size = 1) {
    const b = bits[bitNext++ % bits.length], u = b.userData, a = rand(0, Math.PI * 2);
    b.visible = true;
    b.material.color.set(color);
    b.position.set(x, y, z);
    u.v.set(Math.cos(a) * speed, up, Math.sin(a) * speed);
    u.spin.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
    u.life = u.max = life; u.g = gravity; u.size = size;
  }
  function puff(x, z, code) {
    const set = SETS[code < 'a' ? 'w' : 'b'];
    for (let i = 0; i < 18; i++) emit(x + rand(-0.15, 0.15), rand(0.2, 0.9), z + rand(-0.15, 0.15), i % 3 ? set.body : set.trim, rand(0.8, 2.6), rand(1.5, 4.5), rand(0.45, 0.8));
    for (let i = 0; i < 6; i++) emit(x, 0.3, z, 0xffffff, rand(1.5, 3), rand(0.5, 1.5), 0.35, 2, 1.4);
  }
  const PARTY = [0xff5a7d, 0xffd23f, 0x45c8ff, 0x3ddc84, 0xb48cff, 0xff8a3d];
  let party = 0;
  function confetti() { party = 1.6; }

  // ---------- camera ----------
  const size = { w: 1, h: 1 };
  let safe = { x: 0, y: 0, w: 1, h: 1 };
  const fitTo = { dist: 16, x: 0, y: 0 }, cam = { dist: 16, x: 0, y: 0, angle: 0, mix: 1, first: true };
  let menu = true, wantAngle = 0, sunAngle = 0;
  const probe = new THREE.PerspectiveCamera(FOV, 1, 0.5, 500), v = new THREE.Vector3();
  const BOUNDS = [];
  for (const x of [-4.65, 4.65]) for (const z of [-4.65, 4.65]) BOUNDS.push([x, -0.3, z], [x * 0.82, 1.75, z * 0.82]);
  function fit() {
    // Find how far back the camera must be for the whole board to sit inside the free part of the screen.
    let d = 16, cx = 0, cy = 0;
    probe.aspect = size.w / size.h;
    probe.updateProjectionMatrix();
    for (let pass = 0; pass < 4; pass++) {
      probe.position.set(0, Math.sin(PITCH_PLAY) * d, Math.cos(PITCH_PLAY) * d);
      probe.lookAt(0, 0, 0);
      probe.updateMatrixWorld();
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of BOUNDS) {
        v.set(...p).project(probe);
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
      const k = Math.max((x1 - x0) / 2 * size.w / safe.w, (y1 - y0) / 2 * size.h / safe.h);
      cx = (x0 + x1) / 2 * size.w / 2; cy = -(y0 + y1) / 2 * size.h / 2;
      if (Math.abs(k - 1) < 0.002) break;
      d *= k;
    }
    fitTo.dist = d;
    fitTo.x = safe.x + safe.w / 2 - (size.w / 2 + cx);
    fitTo.y = safe.y + safe.h / 2 - (size.h / 2 + cy);
  }
  function placeCamera() {
    const m = ease(clamp(cam.mix, 0, 1));
    const pitch = lerp(PITCH_PLAY, PITCH_MENU, m), d = lerp(cam.dist, Math.max(17, cam.dist * 1.05), m), ty = lerp(0, 1.2, m);
    camera.position.set(Math.sin(cam.angle) * Math.cos(pitch) * d, ty + Math.sin(pitch) * d, Math.cos(cam.angle) * Math.cos(pitch) * d);
    camera.lookAt(0, ty, 0);
    camera.aspect = size.w / size.h;
    camera.setViewOffset(size.w, size.h, -cam.x * (1 - m), -cam.y * (1 - m), size.w, size.h);
    camera.updateMatrixWorld();
  }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  let checkPulse = 0;

  const view = {
    scene, camera, renderer,

    /** Draws a game state. With `animate`, the last move slides into place and a capture goes puff. */
    setState(state, animate = false) {
      const last = state.last;
      if (animate && last && at[last.from] && at[last.from].userData.code === last.piece && state.board[last.to]) {
        const mover = at[last.from];
        if (last.captured && at[last.capSq]) {
          const victim = at[last.capSq];
          at[last.capSq] = null;
          pieces.remove(victim);
          fx.add(victim);
          victim.userData.dying = { wait: 0.26, t: 0 };
        }
        if (at[last.to]) remove(last.to);
        at[last.from] = null;
        at[last.to] = mover;
        const code = state.board[last.to];
        slide(mover, last.to, code !== mover.userData.code ? () => { setModel(mover, code); puff(mover.position.x, mover.position.z, code); } : null);
        mover.userData.code = code;
        if (last.castle) {
          const rookFrom = last.castle === 'K' ? last.from + 3 : last.from - 4, rookTo = last.castle === 'K' ? last.from + 1 : last.from - 1;
          const rook = at[rookFrom];
          if (rook) { at[rookFrom] = null; at[rookTo] = rook; slide(rook, rookTo); }
        }
      }
      for (let sq = 0; sq < 64; sq++) {   // whatever still differs is simply put right
        const want = state.board[sq] || null, have = at[sq] ? at[sq].userData.code : null;
        if (want === have) continue;
        remove(sq);
        if (want) spawn(want, sq);
      }
      place(lastA, last ? last.from : -1);
      place(lastB, last ? last.to : -1);
      place(checkMark, state.check ? kingSquare(state.board, state.turn) : -1);
    },

    /** Marks the picked-up piece and where it may go. */
    setSelection(sq, moves = []) {
      place(selMark, sq);
      for (const g of pieces.children) g.userData.lift = g.userData.sq === sq ? 1 : 0;
      const seen = new Set();
      let n = 0;
      for (const m of moves) {
        if (seen.has(m.to) || n >= dots.length) continue;
        seen.add(m.to);
        const d = dots[n++];
        d.geometry = m.captured ? ringGeo : dotGeo;
        d.material = m.captured ? ringMat : dotMat;
        place(d, m.to);
      }
      for (; n < dots.length; n++) dots[n].visible = false;
    },

    /** Which color sits at the bottom of the screen. */
    setOrientation(color, instant = false) {
      wantAngle = color === 'b' ? Math.PI : 0;
      if (instant) cam.angle = wantAngle;
    },
    setMenu(on) { menu = on; },
    confetti,
    /** Stops the confetti (a new game is starting). */
    calm() { party = 0; for (const b of bits) b.visible = false; },

    /** The free part of the screen (in CSS pixels) the board should fill. */
    resize(w, h, safeRect) {
      size.w = Math.max(1, w); size.h = Math.max(1, h);
      safe = safeRect || { x: 0, y: 0, w: size.w, h: size.h };
      safe = { x: safe.x, y: safe.y, w: Math.max(80, safe.w), h: Math.max(80, safe.h) };
      renderer.setSize(size.w, size.h, false);
      fit();
      if (cam.first) { Object.assign(cam, { dist: fitTo.dist, x: fitTo.x, y: fitTo.y, first: false }); }
      placeCamera();
    },

    /**
     * What is under a point on the screen: { sq, floor }. `sq` is the piece that was hit (pieces are tall and
     * cover the squares behind them), or else the square. `floor` is always the square on the board itself, and
     * `middle` says the point is near the middle of that square (where its move dot is).
     */
    pick(clientX, clientY) {
      ndc.set(clientX / size.w * 2 - 1, 1 - clientY / size.h * 2);
      ray.setFromCamera(ndc, camera);
      let floorSq = -1, middle = false;
      if (ray.ray.intersectPlane(floor, hit)) {
        const f = Math.floor(hit.x + 4), r = Math.floor(4 - hit.z);
        if (f >= 0 && f < 8 && r >= 0 && r < 8) floorSq = r * 8 + f;
        middle = Math.abs(hit.x + 4 - f - 0.5) < 0.38 && Math.abs(4 - hit.z - r - 0.5) < 0.38;
      }
      const hits = ray.intersectObjects(pieces.children, true);
      let o = hits.length ? hits[0].object : null;
      while (o && o.parent !== pieces) o = o.parent;
      return { sq: o ? o.userData.sq : floorSq, floor: floorSq, middle };
    },
    /** Where the middle of a square is on the screen. */
    squareXY(sq, y = 0) {
      v.set(sqX(sq), y, sqZ(sq)).project(camera);
      return { x: (v.x + 1) / 2 * size.w, y: (1 - v.y) / 2 * size.h };
    },
    pieceCodes: () => at.map(g => (g ? g.userData.code : null)),

    update(dt) {
      // camera
      const k = 1 - Math.exp(-dt * 6);
      cam.mix += ((menu ? 1 : 0) - cam.mix) * (1 - Math.exp(-dt * 4));
      if (Math.abs((menu ? 1 : 0) - cam.mix) < 0.002) cam.mix = menu ? 1 : 0;
      const turnTo = (from, to) => {
        let diff = (to - from) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        return from + diff * k;
      };
      if (menu) cam.angle += dt * 0.1;
      else {
        cam.angle = turnTo(cam.angle, wantAngle);
        sunAngle = turnTo(sunAngle, wantAngle);   // the sun stays over the player's shoulder, so both colors see lit pieces
        sun.position.set(Math.sin(sunAngle + 0.72) * 10.6, 17, Math.cos(sunAngle + 0.72) * 10.6);
      }
      cam.dist += (fitTo.dist - cam.dist) * k;
      cam.x += (fitTo.x - cam.x) * k;
      cam.y += (fitTo.y - cam.y) * k;
      placeCamera();
      labels.w.visible = Math.cos(cam.angle) >= 0;
      labels.b.visible = !labels.w.visible;
      clouds.rotation.y += dt * 0.004;

      // pieces
      for (const g of pieces.children) {
        const u = g.userData, tw = u.tween;
        if (tw) {
          tw.t = Math.min(1, tw.t + dt / tw.dur);
          const e = ease(tw.t);
          g.position.set(lerp(tw.x0, tw.x1, e), Math.sin(Math.PI * e) * tw.hop, lerp(tw.z0, tw.z1, e));
          if (tw.t >= 1) { u.tween = null; tw.onDone?.(); }
        } else g.position.y += ((u.lift ? 0.32 : 0) - g.position.y) * (1 - Math.exp(-dt * 14));
      }
      for (const g of [...fx.children]) {
        const d = g.userData.dying;
        if (!d) continue;
        if (d.wait > 0) { d.wait -= dt; if (d.wait <= 0) puff(g.position.x, g.position.z, g.userData.code); continue; }
        d.t += dt / 0.16;
        g.scale.setScalar(Math.max(0.001, 1.08 * (1 - d.t)));
        if (d.t >= 1) fx.remove(g);
      }

      // particles
      if (party > 0) {
        party -= dt;
        for (let i = 0; i < 3; i++) emit(rand(-5, 5), rand(5, 7), rand(-5, 5), pick(PARTY), rand(0.2, 1.2), rand(-1, 1), rand(1.6, 2.4), 3.2, 1.3);
      }
      for (const b of bits) {
        if (!b.visible) continue;
        const u = b.userData;
        u.life -= dt;
        if (u.life <= 0 || b.position.y < -0.4) { b.visible = false; continue; }
        u.v.y -= u.g * dt;
        b.position.addScaledVector(u.v, dt);
        b.rotation.x += u.spin.x * dt; b.rotation.y += u.spin.y * dt; b.rotation.z += u.spin.z * dt;
        b.scale.setScalar(u.size * Math.min(1, u.life / u.max * 2.5));
      }
      checkPulse += dt * 5;
      if (checkMark.visible) checkMark.material.opacity = 0.7 + 0.2 * Math.sin(checkPulse);
    },
    render() { renderer.render(scene, camera); },
  };
  return view;
}
