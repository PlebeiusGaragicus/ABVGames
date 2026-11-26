// Building kit: textures, roofs, trees, and a "bake" that melts many little boxes into a few big meshes.
import { THREE, box, cyl, put, mat, rand, pick } from './common.js';

export const MARKET = { x: 47, z: 9.5 };
// The humpback bridge over the canal.
export const BRIDGE = { x: -12, z: 17.5, half: 4.2, h: 1.2, w: 3.2 };
export const CANAL = { z1: 14.3, z2: 20.7, x2: 33.5 };
export function groundY(x, z) {
  const k = (z - BRIDGE.z) / BRIDGE.half;
  return Math.abs(x - BRIDGE.x) < BRIDGE.w / 2 && Math.abs(k) < 1 ? BRIDGE.h * (1 - k * k) : 0;
}
export const C = { PLASTER: 0xf0e4c8, BEAM: 0x4a2f1b, WOOD: 0x8a5a33, DARK: 0x5e3d22, STONE: 0x9a968c, IRON: 0x55585e };

export function canvasTex(size, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function speckle(g, s, base, colors, n, r) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(colors);
    const x = Math.random() * s, y = Math.random() * s, w = r * (0.6 + Math.random());
    g.beginPath(); g.ellipse(x, y, w, w * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, 7); g.fill();
  }
}
export function textTex(text, bg, fg, w = 256, h = 96, font = 'bold 54px Georgia') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
export function plane(w, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}

// ---------- wall and roof textures. One picture covers 2 x 2 metres. ----------
const DRAW = {
  brick(g, s) {
    g.fillStyle = '#cfc2ab'; g.fillRect(0, 0, s, s);
    const h = s / 16, w = s / 4;
    for (let r = 0; r < 16; r++) for (let c = -1; c < 4; c++) {
      g.fillStyle = pick(['#a8523a', '#9c4a34', '#b25c40', '#8f4534', '#a65a45', '#b86a4a', '#94503f']);
      g.fillRect(c * w + (r % 2) * w / 2 + 1.5, r * h + 1.5, w - 3, h - 3);
    }
  },
  thatch(g, s) {
    g.fillStyle = '#e9e2cc'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 700; i++) { g.fillStyle = pick(['#f6f1e0', '#d6ccae', '#c4b892', '#fffbee', '#b8ab84']); g.fillRect(rand(0, s), rand(-20, s), 2, rand(18, 60)); }
    g.fillStyle = '#6a5d3a66'; for (let y = 0; y < s; y += 64) g.fillRect(0, y, s, 4);
  },
  tile(g, s) {
    const h = s / 8, w = s / 8;
    for (let r = 0; r < 8; r++) for (let c = -1; c < 8; c++) {
      const x = c * w + (r % 2) * w / 2, y = r * h;
      g.fillStyle = pick(['#f4e8e2', '#e6d6ce', '#fff6f0', '#dccac2']); g.fillRect(x, y, w, h);
      g.fillStyle = '#00000038'; g.fillRect(x, y, w, 5); g.fillRect(x, y, 2, h);
    }
  },
  planks(g, s) {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = pick(['#f2f2f2', '#e2e2e2', '#d6d6d6', '#ebebeb']); g.fillRect(i * s / 8, 0, s / 8, s);
      g.fillStyle = '#00000060'; g.fillRect(i * s / 8, 0, 2, s);
      g.fillStyle = '#00000018'; for (let k = 0; k < 4; k++) g.fillRect(i * s / 8 + rand(4, 26), rand(0, s), 1.5, rand(20, 70));
    }
  },
  plaster(g, s) { speckle(g, s, '#f6f2e8', ['#ece6d6', '#fffdf6', '#e6dfcc', '#f2ecdc'], 60, 22); },
  stone(g, s) {
    g.fillStyle = '#b9b3a6'; g.fillRect(0, 0, s, s);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 2; c++) {
      g.fillStyle = pick(['#f0ece2', '#e2ddd0', '#d6d0c2', '#e9e4d8']);
      g.fillRect(c * s / 2 + (r % 2) * s / 4 + 2, r * s / 4 + 2, s / 2 - 4, s / 4 - 4);
    }
  },
};
const texes = {}, tmats = new Map();
// A textured material. Its picture is laid out in metres when the mesh is baked.
export function tmat(name, color = 0xffffff) {
  const k = name + color;
  if (!tmats.has(k)) {
    texes[name] ??= canvasTex(256, DRAW[name]);
    const m = new THREE.MeshLambertMaterial({ map: texes[name], color }); m.userData.wuv = 0.5;
    tmats.set(k, m);
  }
  return tmats.get(k);
}
const asMat = c => c?.isMaterial ? c : mat(c);

// Timber-framed walls: a brick foot, wall panels, and oak posts beside every door and window.
// `low` gets everything below your waist, `up` gets the rest, so the top can lift away when you are indoors.
// Returns wall(axis, fixed, a1, a2, openings, out): openings are { c, w, door }, `out` adds shutters on that side.
export function wallKit(low, up, col, PL, shutC = 0x2f5a3a) {
  const T = 0.3, BR = tmat('brick'), BEAM = C.BEAM;
  return function wall(axis, fixed, a1, a2, ops = [], out = 0) {
    const seg = (a, b, y0, y1, grp, color = PL, th = T) => {
      if (b - a < 0.02) return;
      const m = box(axis === 'x' ? b - a : th, y1 - y0, axis === 'x' ? th : b - a, color);
      m.position.set(axis === 'x' ? (a + b) / 2 : fixed, (y0 + y1) / 2, axis === 'x' ? fixed : (a + b) / 2);
      grp.add(m);
    };
    const split = f => {
      const res = []; let s = a1;
      for (const o of ops.filter(f).sort((p, q) => p.c - q.c)) { res.push([s, o.c - o.w / 2]); s = o.c + o.w / 2; }
      res.push([s, a2]); return res;
    };
    for (const [a, b] of split(o => o.door)) {
      seg(a, b, 0, 0.3, low, BR, T + 0.08); seg(a, b, 0.3, 1.1, low); seg(a, b, 1.1, 1.22, up, BEAM, T + 0.06);
      if (col && b - a > 0.02) axis === 'x' ? col(a, fixed - T / 2, b, fixed + T / 2) : col(fixed - T / 2, a, fixed + T / 2, b);
    }
    for (const [a, b] of split(() => true)) seg(a, b, 1.1, 2.2, up);
    seg(a1, a2, 2.2, 2.8, up); seg(a1, a2, 2.8, 3.0, up, BEAM, T + 0.08);
    for (const o of ops) {
      const bar = (w, h, y, off, grp = up, th = 0.14) => {
        const m = box(axis === 'x' ? w : th, h, axis === 'x' ? th : w, BEAM);
        m.position.set(axis === 'x' ? o.c + off : fixed, y, axis === 'x' ? fixed : o.c + off); grp.add(m);
      };
      for (const s of [-1, 1]) {      // oak posts on both sides
        bar(0.18, 1.7, 1.95, s * (o.w / 2 + 0.09), up, T + 0.08);
        bar(0.18, o.door ? 1.1 : 0.8, o.door ? 0.55 : 0.7, s * (o.w / 2 + 0.09), low, T + 0.08);
      }
      bar(o.w + 0.3, 0.14, 2.2, 0, up, T + 0.06);
      if (!o.door) {
        bar(o.w + 0.2, 0.1, 1.14, 0, up, T + 0.1); bar(o.w, 0.08, 1.7, 0);
        const n = Math.max(1, Math.round(o.w / 1.1));
        for (let i = 1; i <= n; i++) if (i < n || n === 1) bar(0.08, 1.06, 1.67, n === 1 ? 0 : -o.w / 2 + i * o.w / n);
        if (out) for (const s of [-1, 1]) {   // wooden shutters, folded open
          const m = box(axis === 'x' ? o.w / 2 : 0.05, 1.0, axis === 'x' ? 0.05 : o.w / 2, shutC);
          const a = o.c + s * (o.w * 0.75 + 0.2), f = fixed + out * (T / 2 + 0.04);
          m.position.set(axis === 'x' ? a : f, 1.66, axis === 'x' ? f : a); up.add(m);
        }
      }
    }
  };
}

// A triangle wall (a gable end) facing along z.
export function prism(span, h, depth, color) {
  const s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, h); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); geo.translate(0, 0, -depth / 2);
  const m = new THREE.Mesh(geo, asMat(color)); m.castShadow = true; m.receiveShadow = true;
  return m;
}
// A small solid roof with its ridge along x.
export function gable(len, span, h, color) { const m = prism(span, h, len, color); m.rotation.y = Math.PI / 2; return m; }
// A steep roof made of two slabs, ridge along z. `y` is the height of the eaves.
export function roofSlabs(parent, span, len, h, y, material, thick = 0.2, over = 0.3, barge = null) {
  const half = span / 2, L = Math.hypot(half, h), a = Math.atan2(h, half), k = (L + over) / L;
  for (const s of [-1, 1]) {
    const m = box(L + over, thick, len, material);
    m.position.set(s * (half * k / 2 + Math.sin(a) * thick / 2), y + h - h * k / 2 + Math.cos(a) * thick / 2, 0);
    m.rotation.z = -s * a; parent.add(m);
    if (barge !== null) for (const e of [-1, 1]) {
      const b = box(L + over, thick + 0.12, 0.09, barge);
      b.position.copy(m.position); b.position.z = e * (len / 2 + 0.03); b.rotation.z = -s * a; parent.add(b);
    }
  }
  put(parent, box(0.36, 0.16, len + 0.04, material), 0, y + h + thick + 0.02, 0);
}

// Every tree, so the game can see through the leaves of one that gets between you and the camera.
export const TREES = [];
export function tree(x, z, s = 1) {
  const g = new THREE.Group();
  put(g, cyl(0.28 * s, 2.2 * s, 0x6b4426, 7), 0, 1.1 * s, 0);
  const leaf = new THREE.MeshLambertMaterial({ color: pick([0x3f8f3a, 0x4a9a3f, 0x357f38]), flatShading: true });
  for (const [dx, dy, dz, r] of [[0, 3.1, 0, 1.6], [0.9, 2.6, 0.3, 1.1], [-0.8, 2.7, -0.4, 1.2], [0.1, 4.0, -0.2, 1.1]]) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 0), leaf);
    m.castShadow = true; put(g, m, dx * s, dy * s, dz * s);
  }
  g.position.set(x, 0, z); g.rotation.y = rand(0, 6);
  TREES.push({ x, z, s, leaf });
  return g;
}
const willowLeaf = new THREE.MeshLambertMaterial({ color: 0x8fae5a, flatShading: true });
// A pollard willow: a fat stump with a mop of thin shoots. They line every Dutch ditch.
export function willow(x, z, s = 1) {
  const g = new THREE.Group();
  put(g, cyl(0.42 * s, 2.0 * s, 0x6e5a44, 7, 0.34 * s), 0, 1.0 * s, 0);
  put(g, cyl(0.5 * s, 0.5 * s, 0x6e5a44, 7, 0.55 * s), 0, 2.2 * s, 0);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, m = new THREE.Mesh(new THREE.ConeGeometry(0.34 * s, 2.6 * s, 5), willowLeaf);
    m.castShadow = true; m.position.set(Math.cos(a) * 0.5 * s, 3.5 * s, Math.sin(a) * 0.5 * s);
    m.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(m);
  }
  put(g, new THREE.Mesh(new THREE.ConeGeometry(0.4 * s, 2.8 * s, 5), willowLeaf), 0, 3.8 * s, 0);
  g.position.set(x, 0, z); g.rotation.y = rand(0, 6);
  return g;
}

// Melt every mesh inside a group into one mesh per material. The group must not move parts afterwards.
export function bake(group) {
  group.updateWorldMatrix(true, true);
  const inv = group.matrixWorld.clone().invert(), m = new THREE.Matrix4(), nm = new THREE.Matrix3();
  const v = new THREE.Vector3(), n = new THREE.Vector3(), sets = new Map();
  group.traverse(o => {
    if (!o.isMesh) return;
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    let s = sets.get(key);
    if (!s) sets.set(key, s = { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, p: [], n: [], u: [] });
    m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m);
    const P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, k = o.material.userData.wuv;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
      s.p.push(v.x, v.y, v.z); s.n.push(n.x, n.y, n.z);
      if (k) {
        const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
        if (ay > 0.9) s.u.push(v.x * k, v.z * k); else if (ax > az) s.u.push(v.z * k, v.y * k); else s.u.push(v.x * k, v.y * k);
      } else if (U) s.u.push(U.getX(i), U.getY(i)); else s.u.push(0, 0);
    }
  });
  group.clear();
  for (const s of sets.values()) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2));
    const mesh = new THREE.Mesh(geo, s.mat); mesh.castShadow = s.cast; mesh.receiveShadow = s.recv;
    group.add(mesh);
  }
  return group;
}
