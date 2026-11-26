// Builds the town: the cobbler's house and yard, the street, and the market square.
import { THREE, box, cyl, put, mat, makePerson, rand, pick, lerp, smooth, clamp, LOOKS } from './common.js';

export const HOUSE = { x1: -7, x2: 7, z1: -6, z2: 6 };
export const MARKET = { x: 47, z: 9.5 };
// Where each thing you can use stands, as [x, z].
export const P = {
  bed: [-5.2, -4.6], hearth: [-1, -5.2], table: [3.2, -2.6], barrel: [5.8, -5.1],
  well: [-4, -11], chop: [5, -11], coop: [0, -15],
  rack: [-5.6, 0.5], cut: [-6.2, 3], dye: [-3, 0.9], stitch: [-4.6, 5.2], sole: [-2, 5.2], polish: [-1, 0.7],
  shelf: [4.6, 0.5], counter: [4, 3.4], door: [0, 6],
  dust: [[-3.6, 3], [-0.4, 3.4], [1.6, 1.6], [3.4, 5.1]],
  queue: [[4, 4.7], [2.3, 5.0], [0.9, 4.3]],
};
export const DYES = { brown: 0x8b5a2b, black: 0x2e2a28, red: 0xb5332b, green: 0x3f7d3a, blue: 0x2f5fa8 };

const PLASTER = 0xf0e4c8, BEAM = 0x4a2f1b, WOOD = 0x8a5a33, DARK = 0x5e3d22, STONE = 0x9a968c, IRON = 0x55585e;

function canvasTex(size, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function speckle(g, s, base, colors, n, r) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    g.fillStyle = pick(colors);
    const x = Math.random() * s, y = Math.random() * s, w = r * (0.6 + Math.random());
    g.beginPath(); g.ellipse(x, y, w, w * (0.6 + Math.random() * 0.4), Math.random() * 3, 0, 7); g.fill();
  }
}
function textTex(text, bg, fg, w = 256, h = 96, font = 'bold 54px Georgia') {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function plane(w, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true;
  return m;
}
// A roof with its ridge along x. `span` is the width across z.
function gable(len, span, h, color) {
  const s = new THREE.Shape(); s.moveTo(-span / 2, 0); s.lineTo(span / 2, 0); s.lineTo(0, h); s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false });
  geo.translate(0, 0, -len / 2);
  const m = new THREE.Mesh(geo, mat(color));
  m.rotation.y = Math.PI / 2; m.castShadow = true; m.receiveShadow = true;
  return m;
}

// A pair of shoes (also used for the icon on the shop sign).
export function makeShoe(kind, color, scale = 1.5) {
  const g = new THREE.Group();
  for (const sx of [-0.1, 0.1]) {
    put(g, box(0.15, 0.04, 0.36, 0x2a1c12), sx, 0.02, 0);
    put(g, box(0.14, 0.1, 0.34, color), sx, 0.09, 0);
    put(g, box(0.14, 0.06, 0.14, color), sx, 0.15, -0.1);
    if (kind === 'boots') put(g, box(0.14, 0.26, 0.15, color), sx, 0.27, -0.095);
    if (kind === 'fancy') put(g, box(0.1, 0.05, 0.05, 0xf2c94c), sx, 0.15, 0.03);
    if (kind === 'repair') put(g, box(0.06, 0.02, 0.06, 0x1a1008), sx, 0.145, 0.1);
  }
  g.scale.setScalar(scale);
  return g;
}

function tree(x, z, s = 1) {
  const g = new THREE.Group();
  put(g, cyl(0.28 * s, 2.2 * s, 0x6b4426, 7), 0, 1.1 * s, 0);
  const leaf = new THREE.MeshLambertMaterial({ color: pick([0x3f8f3a, 0x4a9a3f, 0x357f38]), flatShading: true });
  for (const [dx, dy, dz, r] of [[0, 3.1, 0, 1.6], [0.9, 2.6, 0.3, 1.1], [-0.8, 2.7, -0.4, 1.2], [0.1, 4.0, -0.2, 1.1]]) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r * s, 0), leaf);
    m.castShadow = true; put(g, m, dx * s, dy * s, dz * s);
  }
  g.position.set(x, 0, z); g.rotation.y = rand(0, 6);
  return g;
}

export function buildWorld(scene) {
  const W = { colliders: [], doors: [], stalls: [] };
  const col = (x1, z1, x2, z2) => W.colliders.push([Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2)]);
  const colAt = (x, z, w, d) => col(x - w / 2, z - d / 2, x + w / 2, z + d / 2);

  // ---------- ground ----------
  const grass = canvasTex(256, (g, s) => speckle(g, s, '#6aa84a', ['#5f9d43', '#74b354', '#63a147', '#7dba5a'], 500, 5), 120, 120);
  const cobble = canvasTex(256, (g, s) => speckle(g, s, '#6f695e', ['#9c968a', '#8a8478', '#a8a296', '#7f796d'], 240, 13), 1, 1);
  const planks = canvasTex(256, (g, s) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = pick(['#a9773f', '#9c6c38', '#b28046', '#a37139']); g.fillRect(i * 32, 0, 32, s);
      g.fillStyle = '#6b4622'; g.fillRect(i * 32, 0, 2, s);
      g.fillRect(i * 32, Math.random() * s, 32, 2);
    }
  }, 4, 4);
  const dirt = canvasTex(128, (g, s) => speckle(g, s, '#9b7a4f', ['#8f6f47', '#a78558', '#94744b'], 160, 6), 6, 4);
  scene.add(plane(700, 700, new THREE.MeshLambertMaterial({ map: grass }), 0, 0, 0));
  const cob = (w, d, x, z) => {
    const t = cobble.clone(); t.repeat.set(w / 3, d / 3); t.needsUpdate = true;
    scene.add(plane(w, d, new THREE.MeshLambertMaterial({ map: t }), x, 0.02, z));
  };
  cob(76, 6.5, -4, 9.5);            // the street
  cob(27, 27, MARKET.x, MARKET.z);  // the market square
  cob(3, 1.2, 0, 6.4);
  scene.add(plane(18, 11, new THREE.MeshLambertMaterial({ map: dirt }), 0, 0.015, -11.5));
  scene.add(plane(2.2, 13, new THREE.MeshLambertMaterial({ map: dirt }), 10.3, 0.015, -1.5));

  // ---------- the cobbler's house ----------
  const low = new THREE.Group(), up = new THREE.Group();
  scene.add(low, up); W.upper = up;
  low.add(plane(14, 12, new THREE.MeshLambertMaterial({ map: planks }), 0, 0.04, 0));
  const T = 0.3;
  function wall(axis, fixed, a1, a2, ops) {
    const seg = (a, b, y0, y1, grp, color = PLASTER) => {
      if (b - a < 0.02) return;
      const m = box(axis === 'x' ? b - a : T, y1 - y0, axis === 'x' ? T : b - a, color);
      m.position.set(axis === 'x' ? (a + b) / 2 : fixed, (y0 + y1) / 2, axis === 'x' ? fixed : (a + b) / 2);
      grp.add(m);
    };
    const split = f => {
      const out = []; let s = a1;
      for (const o of ops.filter(f).sort((p, q) => p.c - q.c)) { out.push([s, o.c - o.w / 2]); s = o.c + o.w / 2; }
      out.push([s, a2]); return out;
    };
    for (const [a, b] of split(o => o.door)) {
      seg(a, b, 0, 0.25, low, STONE); seg(a, b, 0.25, 1.1, low);
      if (b - a > 0.02) axis === 'x' ? col(a, fixed - T / 2, b, fixed + T / 2) : col(fixed - T / 2, a, fixed + T / 2, b);
    }
    for (const [a, b] of split(() => true)) seg(a, b, 1.1, 2.2, up);
    seg(a1, a2, 2.2, 2.8, up); seg(a1, a2, 2.8, 3.0, up, BEAM);
    for (const o of ops) {            // window bars, door frames
      const bar = (w, h, y, off = 0) => {
        const m = box(axis === 'x' ? w : 0.12, h, axis === 'x' ? 0.12 : w, BEAM);
        m.position.set(axis === 'x' ? o.c + off : fixed, y, axis === 'x' ? fixed : o.c + off); up.add(m);
      };
      if (!o.door) { bar(0.1, 1.1, 1.65); bar(o.w, 0.1, 1.65); bar(o.w + 0.2, 0.1, 1.12); }
      else { bar(0.14, 1.1, 1.65, -o.w / 2); bar(0.14, 1.1, 1.65, o.w / 2); bar(o.w + 0.28, 0.14, 2.2); }
    }
  }
  const D = (c, w) => ({ c, w, door: true }), Wn = (c, w = 1.8) => ({ c, w });
  wall('x', 6, -7, 7, [D(0, 1.6), Wn(-4, 2.2), Wn(4, 2.2)]);
  wall('x', -6, -7, 7, [D(2, 1.4), Wn(-4.5)]);
  wall('z', -7, -6, 6, [Wn(3), Wn(-3)]);
  wall('z', 7, -6, 6, [Wn(3), Wn(-3)]);
  wall('x', 0, -7, 7, [D(1, 1.4)]);
  for (const [x, z] of [[-7, -6], [7, -6], [-7, 6], [7, 6]]) {
    put(low, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(up, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z);
  }
  put(up, gable(15.2, 13.6, 3.4, 0xc2a24f), 0, 3.0, 0);
  put(up, box(15.4, 0.25, 0.5, 0xa8893c), 0, 6.35, 0);
  put(up, box(1.3, 3.2, 1.1, STONE), -1, 5.6, -4.6);
  // Doors swing open when someone is near.
  const addDoor = (c, fixed, w, dir) => {
    const pivot = new THREE.Group(); pivot.position.set(c - w / 2, 0, fixed);
    put(pivot, box(w - 0.06, 2.1, 0.09, DARK), w / 2, 1.07, 0);
    put(pivot, box(0.08, 0.08, 0.2, IRON), w - 0.2, 1.05, 0);
    low.add(pivot);
    const d = { pivot, x: c, z: fixed, open: 0, dir }; W.doors.push(d); return d;
  };
  const front = addDoor(0, 6, 1.6, -1); addDoor(2, -6, 1.4, 1); addDoor(1, 0, 1.4, -1);
  // The OPEN / CLOSED sign hangs on the front door, readable from both sides.
  const signMats = [true, false].map(open => new THREE.MeshBasicMaterial({
    map: textTex(open ? 'OPEN' : 'CLOSED', open ? '#2f7d3a' : '#8a2a22', '#fff3d0', 256, 96, 'bold 50px Georgia') }));
  const signs = [1, -1].map(s => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.36), signMats[1]);
    m.position.set(0.8, 1.55, s * 0.06); if (s < 0) m.rotation.y = Math.PI;
    front.pivot.add(m); return m;
  });
  W.setSign = open => signs.forEach(m => { m.material = signMats[open ? 0 : 1]; });
  // The hanging boot sign over the street.
  const hang = new THREE.Group(); hang.position.set(-1.7, 2.75, 6.2); up.add(hang);
  put(hang, box(0.1, 0.1, 1.5, IRON), 0, 0.5, 0.7);
  put(hang, box(1.1, 1.0, 0.08, 0x3a2a1c), 0, -0.1, 1.2);
  put(hang, box(0.96, 0.86, 0.1, 0xe9d7a6), 0, -0.1, 1.2);
  put(hang, box(0.28, 0.5, 0.12, 0x7a3b1c), -0.12, 0, 1.2); put(hang, box(0.62, 0.22, 0.12, 0x7a3b1c), 0.05, -0.33, 1.2);

  // ---- workshop furniture ----
  const F = low;
  const table = (x, z, w, d, h = 0.85, color = WOOD) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); F.add(g);
    put(g, box(w, 0.1, d, color), 0, h, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(0.1, h, 0.1, DARK), sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08));
    colAt(x, z, w, d); return g;
  };
  const stool = (x, z) => { put(F, cyl(0.24, 0.08, WOOD, 10), x, 0.5, z); put(F, cyl(0.06, 0.5, DARK, 6), x, 0.25, z); };
  // Leather rack: hides hang here, one per piece in stock.
  put(F, box(2.4, 0.1, 0.1, DARK), -5.6, 1.9, 0.35); put(F, box(0.1, 1.9, 0.1, DARK), -6.75, 0.95, 0.35); put(F, box(0.1, 1.9, 0.1, DARK), -4.45, 0.95, 0.35);
  colAt(-5.6, 0.35, 2.4, 0.4);
  const hides = [];
  for (let i = 0; i < 7; i++) hides.push(put(F, box(0.26, 0.95 + (i % 3) * 0.12, 0.05, [0x9a6a3a, 0x8a5a2b, 0xa87543][i % 3]), -6.5 + i * 0.3, 1.35 - (i % 3) * 0.06, 0.38 + (i % 2) * 0.05));
  W.setHides = n => hides.forEach((h, i) => { h.visible = i < n; });
  // Cutting table with a knife.
  const ct = table(-6.3, 3, 0.9, 1.9);
  put(ct, box(0.5, 0.03, 0.7, 0x9a6a3a), 0, 0.92, 0.3); put(ct, box(0.05, 0.03, 0.34, 0xcfd3d8), 0.2, 0.93, -0.5); put(ct, box(0.06, 0.05, 0.16, DARK), 0.2, 0.93, -0.75);
  // Dye vat.
  put(F, cyl(0.55, 0.8, 0x7a5230, 14, 0.62), -3, 0.4, 0.9); put(F, cyl(0.62, 0.06, IRON, 14), -3, 0.72, 0.9);
  W.dyeLiquid = put(F, cyl(0.54, 0.04, 0x7a2a6a, 14), -3, 0.79, 0.9); colAt(-3, 0.9, 1.1, 1.1);
  // Stitching bench with a wooden foot (a "last"), by the window.
  const sb = table(-4.6, 5.4, 1.5, 0.7, 0.7);
  put(sb, box(0.16, 0.14, 0.4, 0xd9b77c), -0.3, 0.83, 0); put(sb, cyl(0.08, 0.16, 0xe8e0c8, 8), 0.3, 0.83, 0.05); put(sb, cyl(0.02, 0.3, 0xcfd3d8, 5), 0.5, 0.8, -0.1).rotation.z = 1.4;
  stool(-4.6, 4.5);
  // Hammering stump with an iron foot.
  put(F, cyl(0.42, 0.6, 0x7a5230, 10), -2, 0.3, 5.3); put(F, box(0.14, 0.3, 0.14, IRON), -2, 0.75, 5.3); put(F, box(0.16, 0.08, 0.4, IRON), -2, 0.92, 5.3);
  const ham = new THREE.Group(); put(ham, box(0.06, 0.06, 0.4, DARK), 0, 0, 0); put(ham, box(0.12, 0.12, 0.14, IRON), 0, 0, 0.2);
  put(F, ham, -2.28, 0.64, 5.2).rotation.y = 0.5; colAt(-2, 5.3, 0.8, 0.8);
  // Polishing table.
  const pt = table(-1.1, 0.6, 1.1, 0.7);
  put(pt, cyl(0.1, 0.08, 0xd9a441, 10), -0.25, 0.94, 0); put(pt, box(0.3, 0.04, 0.2, 0xe8e0c8), 0.2, 0.92, 0.05); put(pt, box(0.26, 0.07, 0.08, DARK), 0.15, 0.94, -0.2);
  // Shop counter with the order book and a candle.
  put(F, box(3.6, 0.95, 0.7, WOOD), 4, 0.475, 3.4); put(F, box(3.8, 0.08, 0.86, DARK), 4, 0.99, 3.4); colAt(4, 3.4, 3.6, 0.7);
  put(F, box(0.4, 0.05, 0.3, 0xe9d7a6), 3.2, 1.06, 3.4); put(F, box(0.42, 0.03, 0.32, 0x7a2e2e), 3.2, 1.035, 3.4);
  put(F, cyl(0.04, 0.2, 0xf4efe2, 6), 5.3, 1.13, 3.4);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), new THREE.MeshBasicMaterial({ color: 0xffc94a }));
  put(F, flame, 5.3, 1.29, 3.4); W.candleFlame = flame;
  // Shelf for worn shoes and finished shoes, behind the counter.
  for (const y of [0.7, 1.35, 2.0]) put(F, box(2.6, 0.07, 0.45, DARK), 4.6, y, 0.4);
  put(F, box(0.08, 2.1, 0.45, DARK), 3.3, 1.05, 0.4); put(F, box(0.08, 2.1, 0.45, DARK), 5.9, 1.05, 0.4); colAt(4.6, 0.4, 2.6, 0.45);
  const shelfG = new THREE.Group(); F.add(shelfG);
  W.setShelf = list => {
    shelfG.clear();
    list.slice(0, 8).forEach((o, i) => {
      const s = o.cut ? makeShoe(o.kind, o.color, 1.35) : box(0.4, 0.06, 0.3, o.color);
      s.position.set(3.75 + (i % 4) * 0.57, (i < 4 ? 1.39 : 0.74) + (o.cut ? 0 : 0.03), 0.4); s.rotation.y = 0.3; shelfG.add(s);
    });
  };
  // Supplies shelf on the side wall.
  for (const y of [0.6, 1.2, 1.8]) put(F, box(0.4, 0.06, 1.8, DARK), 6.6, y, 1.6);
  [[0xe8e0c8, 0.66], [0xb5332b, 0.66], [0x3f7d3a, 1.26], [0xd9a441, 1.26], [0x2f5fa8, 1.86], [0x55585e, 1.86]].forEach(([c, y], i) =>
    put(F, cyl(0.1, 0.16, c, 8), 6.6, y + 0.05, 1.0 + (i % 2) * 0.7 + (i > 3 ? 0.2 : 0)));
  colAt(6.6, 1.6, 0.4, 1.8);
  // Dust piles to sweep up.
  const dust = P.dust.map(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, 0.05, z); F.add(g);
    for (let i = 0; i < 7; i++) put(g, box(rand(0.1, 0.3), 0.04, rand(0.1, 0.3), pick([0x8a7a5a, 0x9c8c6a, 0x6e6048])), rand(-0.4, 0.4), 0.02 + i * 0.002, rand(-0.4, 0.4)).castShadow = false;
    return g;
  });
  W.setDust = arr => dust.forEach((d, i) => { d.visible = !!arr[i]; });

  // ---- living room ----
  put(F, box(1.3, 0.4, 2.3, DARK), -6.1, 0.3, -4.6); put(F, box(1.2, 0.2, 2.2, 0xe8e0c8), -6.1, 0.58, -4.6);
  put(F, box(1.22, 0.14, 1.5, 0xa0453a), -6.1, 0.7, -4.2); put(F, box(0.8, 0.14, 0.4, 0xf4efe2), -6.1, 0.72, -5.4);
  put(F, box(1.3, 1.0, 0.12, DARK), -6.1, 0.6, -5.75); colAt(-6.1, -4.6, 1.3, 2.3);
  put(F, box(2.6, 0.02, 1.8, 0x8a2f4f), -3.6, 0.06, -3).castShadow = false;
  put(F, box(2.3, 0.02, 1.5, 0xc98a2b), -3.6, 0.065, -3).castShadow = false;
  // Hearth
  put(F, box(2.4, 0.3, 1.0, STONE), -1, 0.15, -5.35); put(F, box(0.4, 1.6, 0.9, STONE), -2.0, 0.95, -5.4); put(F, box(0.4, 1.6, 0.9, STONE), 0, 0.95, -5.4);
  put(F, box(2.4, 0.4, 0.9, STONE), -1, 1.9, -5.4); put(F, box(1.6, 1.5, 0.1, 0x3a3632), -1, 1.0, -5.8);
  put(F, box(0.9, 0.14, 0.16, 0x4a2f1b), -1, 0.37, -5.3).rotation.y = 0.3; put(F, box(0.9, 0.14, 0.16, 0x5e3d22), -1, 0.42, -5.4).rotation.y = -0.4;
  put(F, cyl(0.28, 0.3, 0x2a2a2e, 10, 0.3), -1, 1.05, -5.35); put(F, box(0.04, 0.5, 0.04, IRON), -1, 1.45, -5.35);
  colAt(-1, -5.4, 2.4, 0.95);
  const fire = new THREE.Group(); fire.position.set(-1, 0.45, -5.35); F.add(fire);
  for (const [dx, c, s] of [[-0.2, 0xff7a1a, 1], [0.05, 0xffc23a, 1.2], [0.25, 0xff5a1a, 0.85]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(dx, 0.2 * s, 0); m.userData.s = s; fire.add(m);
  }
  const fireLight = new THREE.PointLight(0xff9a3c, 0, 13, 1.6); fireLight.position.set(-1, 1.2, -4.4); scene.add(fireLight);
  const candleLight = new THREE.PointLight(0xffd28a, 0, 14, 1.5); candleLight.position.set(3, 2.2, 3); scene.add(candleLight);
  W.fire = fire; W.fireLight = fireLight; W.candleLight = candleLight;
  // Table, stools, bread
  const dt = table(3.2, -2.6, 1.7, 1.0); stool(3.2, -1.7); stool(3.2, -3.5);
  put(dt, cyl(0.2, 0.03, 0xd9b77c, 10), 0.3, 0.92, 0); put(dt, cyl(0.07, 0.14, 0x7a5230, 8), -0.5, 0.97, 0.2);
  W.bread = put(dt, box(0.34, 0.14, 0.2, 0xc98a3a), 0.3, 1.0, 0);
  // Water barrel
  put(F, cyl(0.45, 0.95, 0x7a5230, 12, 0.5), 5.8, 0.475, -5.1); put(F, cyl(0.52, 0.06, IRON, 12), 5.8, 0.7, -5.1); put(F, cyl(0.48, 0.06, IRON, 12), 5.8, 0.25, -5.1);
  W.water = put(F, cyl(0.44, 0.04, 0x4aa3d9, 12), 5.8, 0.9, -5.1); colAt(5.8, -5.1, 1, 1);
  // Pantry
  for (const y of [0.6, 1.2, 1.8]) put(F, box(0.4, 0.06, 1.6, DARK), 6.6, y, -2.4);
  put(F, cyl(0.14, 0.24, 0xb07a4a, 8), 6.6, 0.75, -2.8); put(F, cyl(0.12, 0.2, 0x8a8f96, 8), 6.6, 1.33, -2.1); put(F, box(0.2, 0.16, 0.3, 0xe9c46a), 6.6, 0.71, -2.0);
  colAt(6.6, -2.4, 0.4, 1.6);

  // ---------- back yard ----------
  const fence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    for (const y of [0.45, 0.9]) put(scene, box(alongX ? len : 0.08, 0.1, alongX ? 0.08 : len, WOOD), (x1 + x2) / 2, y, (z1 + z2) / 2);
    for (let i = 0; i <= Math.round(len / 1.5); i++) {
      const t = i / Math.max(1, Math.round(len / 1.5));
      put(scene, box(0.14, 1.15, 0.14, DARK), lerp(x1, x2, t), 0.575, lerp(z1, z2, t));
    }
    alongX ? col(x1, z1 - 0.1, x2, z1 + 0.1) : col(x1 - 0.1, z1, x1 + 0.1, z2);
  };
  fence(-9, -6, -7, -6); fence(-9, -17, -9, -6); fence(-9, -17, 9, -17); fence(9, -17, 9, -9.4); fence(9, -7.4, 9, -6); fence(7, -6, 9, -6);
  // Well
  const well = new THREE.Group(); well.position.set(-4, 0, -11); scene.add(well);
  put(well, cyl(0.95, 0.9, STONE, 12), 0, 0.45, 0); put(well, cyl(0.75, 0.06, 0x2a5f8a, 12), 0, 0.82, 0);
  put(well, box(0.14, 2.4, 0.14, DARK), -0.95, 1.2, 0); put(well, box(0.14, 2.4, 0.14, DARK), 0.95, 1.2, 0);
  put(well, cyl(0.07, 2.0, WOOD, 6), 0, 2.0, 0).rotation.z = Math.PI / 2;
  put(well, gable(2.6, 1.8, 0.7, 0x8a4a2f), 0, 2.4, 0);
  put(well, cyl(0.2, 0.3, WOOD, 8, 0.24), 0.3, 1.45, 0); put(well, box(0.03, 0.5, 0.03, 0xd9c9a0), 0.3, 1.8, 0);
  colAt(-4, -11, 1.9, 1.9);
  // Chopping block and woodpile
  put(scene, cyl(0.45, 0.55, 0x7a5230, 10), 5, 0.275, -11); colAt(5, -11, 0.8, 0.8);
  const axe = new THREE.Group(); put(axe, box(0.06, 0.8, 0.06, WOOD), 0, 0.4, 0); put(axe, box(0.3, 0.2, 0.05, IRON), 0.12, 0.72, 0);
  put(scene, axe, 5.1, 0.5, -11).rotation.z = -0.5;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) put(scene, cyl(0.18, 1.2, pick([0x8a5a33, 0x7a5230, 0x9a6a3a]), 7), 6.9 + r * 0.02, 0.18 + r * 0.33, -13.6 + i * 0.38 + r * 0.19).rotation.z = Math.PI / 2;
  colAt(6.9, -12.8, 1.3, 2);
  // Chicken coop with a nest
  const coop = new THREE.Group(); coop.position.set(0, 0, -15.6); scene.add(coop);
  put(coop, box(2.2, 1.1, 1.4, 0xb07a4a), 0, 0.75, 0); put(coop, gable(2.5, 1.8, 0.7, 0x8a4a2f), 0, 1.3, 0);
  for (const sx of [-0.9, 0.9]) put(coop, box(0.12, 0.3, 0.12, DARK), sx, 0.1, 0.5);
  put(coop, box(0.5, 0.55, 0.05, 0x2a1c12), 0, 0.6, 0.71); put(coop, box(0.5, 0.06, 0.9, WOOD), 0, 0.2, 1.0).rotation.x = 0.35;
  put(coop, box(0.7, 0.12, 0.5, 0xdcc36a), 1.5, 0.08, 0.7);
  W.eggs = [put(coop, box(0.12, 0.14, 0.12, 0xfff6e0), 1.4, 0.2, 0.7), put(coop, box(0.12, 0.14, 0.12, 0xf6e7c8), 1.62, 0.2, 0.75)];
  colAt(0, -15.6, 2.2, 1.4);
  W.chickens = [0, 1, 2].map(i => {
    const g = new THREE.Group(), white = i === 1 ? 0xc98a3a : 0xfaf6ea;
    put(g, box(0.3, 0.28, 0.42, white), 0, 0.3, 0); put(g, box(0.18, 0.2, 0.18, white), 0, 0.52, 0.2);
    put(g, box(0.06, 0.05, 0.1, 0xf2a93b), 0, 0.5, 0.33); put(g, box(0.05, 0.08, 0.12, 0xd0342c), 0, 0.65, 0.2);
    put(g, box(0.1, 0.2, 0.1, white), 0, 0.42, -0.24);
    for (const sx of [-0.07, 0.07]) put(g, box(0.04, 0.16, 0.04, 0xf2a93b), sx, 0.08, 0);
    g.position.set(rand(-6, 6), 0, rand(-14, -8)); scene.add(g);
    g.userData = { tx: g.position.x, tz: g.position.z, wait: rand(0, 3) };
    return g;
  });
  // Vegetable patch and trees
  for (let r = 0; r < 3; r++) {
    put(scene, box(3.6, 0.12, 0.5, 0x6b4a2b), -6, 0.06, -14.2 + r * 0.9);
    for (let i = 0; i < 6; i++) put(scene, box(0.26, 0.26, 0.26, r === 1 ? 0x4a9a3f : 0x6fbf4a), -7.5 + i * 0.6, 0.24, -14.2 + r * 0.9);
  }
  scene.add(tree(-7.7, -7.6, 0.75)); colAt(-7.7, -7.6, 0.6, 0.6);

  // ---------- the rest of the town ----------
  const winMat = new THREE.MeshLambertMaterial({ color: 0x3a4658, emissive: 0xffc96b, emissiveIntensity: 0 });
  W.winMat = winMat;
  function house(x, z, w, d, rot, o = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    const wallC = o.wall ?? PLASTER, h = 3.1;
    put(g, box(w, 0.4, d, STONE), 0, 0.2, 0); put(g, box(w, h - 0.4, d, wallC), 0, 0.4 + (h - 0.4) / 2, 0);
    let top = h;
    if (o.two) { put(g, box(w + 0.6, 2.6, d + 0.6, wallC), 0, h + 1.3, 0); put(g, box(w + 0.7, 0.22, d + 0.7, BEAM), 0, h, 0); top = h + 2.6; }
    const ww = o.two ? w + 0.6 : w, dd = o.two ? d + 0.6 : d;
    put(g, gable(ww + 0.9, dd + 1, o.roofH ?? 2.8, o.roof ?? 0xa8502f), 0, top, 0);
    put(g, box(0.9, 2.2, 0.9, STONE), w / 4, top + 1.6, -d / 5);
    for (const sx of [-1, 1]) {
      put(g, box(0.3, top, 0.3, BEAM), sx * (ww / 2 - 0.02), top / 2, dd / 2 - 0.02);
      put(g, box(0.3, top, 0.3, BEAM), sx * (ww / 2 - 0.02), top / 2, -dd / 2 + 0.02);
    }
    put(g, box(ww + 0.06, 0.22, dd + 0.06, BEAM), 0, top - 0.11, 0);
    put(g, box(1.2, 2.1, 0.12, DARK), 0, 1.05, d / 2 + 0.02);
    for (const sx of [-1, 1]) {
      put(g, box(1.3, 1.1, 0.1, winMat), sx * w * 0.3, 1.7, d / 2 + 0.03); put(g, box(1.5, 0.12, 0.16, BEAM), sx * w * 0.3, 1.1, d / 2 + 0.03);
      put(g, box(0.1, 1.1, 0.14, BEAM), sx * w * 0.3, 1.7, d / 2 + 0.03);
      if (o.two) { put(g, box(1.2, 1.0, 0.1, winMat), sx * w * 0.28, h + 1.4, dd / 2 + 0.03); put(g, box(0.1, 1.0, 0.14, BEAM), sx * w * 0.28, h + 1.4, dd / 2 + 0.03); }
    }
    colAt(x, z, ww + 0.2, dd + 0.2);
  }
  house(-21, 0, 11, 10, 0, { two: true, roof: 0x8a4a2f });
  house(22, 0.5, 11, 9, 0, { roof: 0xb9973f, wall: 0xe6d3b0 });
  house(-35, 1, 9, 9, 0, { roof: 0x7a6a5a });
  [[-33, 0x8a4a2f, true], [-20, 0xb9973f, false], [-7, 0xa8502f, true], [6, 0x7a6a5a, false], [19, 0xa8502f, true], [31, 0xb9973f, false]]
    .forEach(([x, roof, two], i) => house(x, 27 + (i % 2), 10.5, 8, Math.PI, { roof, two, wall: i % 3 === 1 ? 0xe6d3b0 : PLASTER }));
  // Church behind the market
  const ch = new THREE.Group(); ch.position.set(46, 0, -16); scene.add(ch);
  put(ch, box(10, 6, 16, 0xcfc8b8), 0, 3, 0); put(ch, gable(10.8, 16.8, 4, 0x6a6a72), 0, 6, 0).rotation.y = 0;
  put(ch, box(5, 15, 5, 0xc4bdad), 0, 7.5, 9.5);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.8, 7, 4), mat(0x6a6a72)); spire.rotation.y = Math.PI / 4; spire.castShadow = true; put(ch, spire, 0, 18.5, 9.5);
  put(ch, box(1.6, 3, 0.2, DARK), 0, 1.5, 12.05); put(ch, box(1.4, 2.4, 0.2, winMat), 0, 9, 12.05);
  put(ch, box(0.2, 1.6, 0.2, 0xf2c94c), 0, 22.6, 9.5); put(ch, box(0.9, 0.2, 0.2, 0xf2c94c), 0, 22.9, 9.5);
  col(41, -24, 51, -4);
  // Fountain in the middle of the square
  put(scene, cyl(2.0, 0.6, STONE, 14), MARKET.x, 0.3, MARKET.z); put(scene, cyl(1.75, 0.08, 0x4aa3d9, 14), MARKET.x, 0.58, MARKET.z);
  put(scene, cyl(0.3, 1.8, STONE, 8), MARKET.x, 0.9, MARKET.z); put(scene, cyl(0.8, 0.2, STONE, 10, 0.9), MARKET.x, 1.8, MARKET.z);
  colAt(MARKET.x, MARKET.z, 3.6, 3.6);

  // Market stalls
  function stall(key, name, x, z, rot, c1, c2, goods, look) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    for (const sx of [-1.5, 1.5]) for (const sz of [-0.9, 0.9]) put(g, box(0.14, 2.5, 0.14, DARK), sx, 1.25, sz);
    put(g, box(3.1, 0.9, 1.0, WOOD), 0, 0.45, 0.4); put(g, box(3.3, 0.08, 1.15, DARK), 0, 0.94, 0.4);
    const aw = new THREE.Group(); aw.position.set(0, 2.55, 0.1); aw.rotation.x = 0.22; g.add(aw);
    for (let i = 0; i < 6; i++) put(aw, box(0.56, 0.08, 2.6, i % 2 ? c2 : c1), -1.4 + i * 0.56, 0, 0);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), new THREE.MeshBasicMaterial({ map: textTex(name, '#e9d7a6', '#4a2f1b', 384, 80, 'bold 40px Georgia') }));
    put(g, sign, 0, 2.15, 1.32);
    const wares = new THREE.Group(); g.add(wares);
    goods.forEach((c, i) => {
      const m = i % 2 ? cyl(0.16, 0.26, c, 8) : box(0.42, 0.22, 0.34, c);
      put(wares, m, -1.2 + i * (2.4 / Math.max(1, goods.length - 1)), 1.1, 0.4);
    });
    const cover = put(g, box(3.2, 0.3, 1.1, 0xb9b09a), 0, 1.1, 0.4);
    const keeper = makePerson(look); keeper.position.set(0, 0, -0.5); g.add(keeper);
    const s = Math.sin(rot), c = Math.cos(rot);
    const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    const [ax, az] = at(-1.6, -0.1), [bx, bz] = at(1.6, 0.95);
    col(ax, az, bx, bz);
    const st = { key, name, pos: at(0, 1.7), keeper, cover, wares, open: true };
    st.setOpen = v => { st.open = v; keeper.visible = wares.visible = v; cover.visible = !v; };
    W.stalls.push(st);
  }
  stall('tanner', 'TANNER', 40, -1.5, 0, 0x8a4a2f, 0xe9d7a6, [0x9a6a3a, 0x8a5a2b, 0xa87543, 0x7a4a22], LOOKS[5]);
  stall('thread', 'THREAD & WAX', 47, -1.5, 0, 0x2f5fa8, 0xe9d7a6, [0xe8e0c8, 0xd9a441, 0xf4efe2, 0xe9c46a], LOOKS[2]);
  stall('smith', 'BLACKSMITH', 54, -1.5, 0, 0x3a3632, 0xb9b09a, [0x55585e, 0xf2c94c, 0x6a6e76, 0xe0b53a], LOOKS[7]);
  stall('dyer', 'DYER', 58.5, 4.5, -Math.PI / 2, 0x7a2a6a, 0xe9d7a6, [0xb5332b, 0x3f7d3a, 0x2f5fa8, 0x2e2a28], LOOKS[3]);
  stall('baker', 'BAKER', 58.5, 10.5, -Math.PI / 2, 0xc98a2b, 0xfff3d0, [0xc98a3a, 0xd9a85a, 0xb87a2f, 0xe0b56a], LOOKS[6]);
  stall('farmer', 'FARMER', 58.5, 16.5, -Math.PI / 2, 0x3f7d3a, 0xe9d7a6, [0xe9c46a, 0xfff6e0, 0xd0342c, 0x6fbf4a], LOOKS[0]);
  // The peddler's cart comes by on work days and sells a bit of everything.
  {
    const g = new THREE.Group(); g.position.set(15, 0, 12.3); scene.add(g);
    put(g, box(2.4, 0.5, 1.2, WOOD), 0, 0.85, 0); put(g, box(2.4, 0.08, 1.3, DARK), 0, 0.58, 0);
    for (const sx of [-0.8, 0.8]) { const w = cyl(0.5, 0.1, DARK, 12); w.rotation.x = Math.PI / 2; put(g, w, sx, 0.5, 0.68); }
    [0x9a6a3a, 0xe8e0c8, 0x55585e, 0xd9a441].forEach((c, i) => put(g, box(0.4, 0.3, 0.5, c), -0.85 + i * 0.57, 1.25, 0));
    const keeper = makePerson(LOOKS[1]); keeper.position.set(1.9, 0, 0); keeper.rotation.y = Math.PI; g.add(keeper);
    colAt(15, 12.3, 2.5, 1.3);
    const st = { key: 'peddler', name: 'PEDDLER', pos: [15, 10.8], open: true };
    st.setOpen = v => { st.open = v; g.visible = v; };
    W.stalls.push(st);
  }
  W.setMarket = isWeekend => W.stalls.forEach(s => s.setOpen(s.key === 'peddler' ? !isWeekend : s.key === 'baker' ? true : isWeekend));

  // Trees, hills and clouds
  for (const [x, z, s] of [[-12, -3, 1.1], [13, -12, 1.2], [-13, -14, 1], [33, -8, 1.3], [62, -6, 1.1], [64, 20, 1.2], [36, 26, 1], [52, 27, 1.3], [-30, -10, 1.2], [-40, 12, 1.1], [14, -22, 1.3], [-4, -22, 1.1], [27, -14, 1], [44, 28, 1.1], [66, 8, 1], [-26, 17.5, 0.9], [-13, 18.5, 1], [0, 18, 0.9], [12.5, 19, 1], [25, 17.5, 0.9], [-39, 19, 1.1]]) {
    scene.add(tree(x, z, s)); colAt(x, z, 0.7, 0.7);
  }
  const hillMat = new THREE.MeshLambertMaterial({ color: 0x5c9a48, flatShading: true });
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + rand(-0.1, 0.1), r = rand(150, 210), h = rand(18, 46);
    const m = new THREE.Mesh(new THREE.ConeGeometry(rand(50, 85), h, 7), hillMat);
    m.position.set(10 + Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); scene.add(m);
  }
  W.clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    for (let j = 0; j < 4; j++) put(g, new THREE.Mesh(new THREE.BoxGeometry(rand(8, 16), rand(3, 5), rand(6, 10)), cloudMat), j * 6 - 9, rand(-1, 1), rand(-3, 3));
    g.position.set(rand(-200, 200), rand(55, 80), rand(-180, 180)); scene.add(g); W.clouds.push(g);
  }
  W.cloudMat = cloudMat;

  // Townsfolk walking about
  W.folk = [];
  for (let i = 0; i < 12; i++) {
    const g = makePerson(LOOKS[i % LOOKS.length]); scene.add(g);
    const f = { g, market: i >= 5, x: 0, z: 0, tx: 0, tz: 0, wait: 0, phase: rand(0, 6) };
    newTarget(f); f.x = f.tx; f.z = f.tz; newTarget(f); W.folk.push(f);
  }
  function newTarget(f) {
    if (f.market || Math.random() < 0.3) { f.tx = rand(37, 56); f.tz = rand(1.5, 20); }
    else { f.tx = rand(-36, 34); f.tz = rand(7.6, 11.4); }
  }

  // ---------- sky and light ----------
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a6a55, 1.4); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 220;
  scene.add(sun, sun.target);
  scene.background = new THREE.Color(0x8ecbff); scene.fog = new THREE.Fog(0x8ecbff, 70, 260);
  const sunBall = new THREE.Mesh(new THREE.SphereGeometry(11, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff1a8, fog: false }));
  const moonBall = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 12), new THREE.MeshBasicMaterial({ color: 0xe8ecff, fog: false }));
  scene.add(sunBall, moonBall);
  const sp = [];
  for (let i = 0; i < 500; i++) {
    const a = rand(0, Math.PI * 2), e = rand(0.08, 1.5);
    sp.push(Math.cos(a) * Math.cos(e) * 420, Math.sin(e) * 420, Math.sin(a) * Math.cos(e) * 420);
  }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false }));
  scene.add(stars);
  const NIGHT = new THREE.Color(0x0e1533), DAY = new THREE.Color(0x8ecbff), DUSK = new THREE.Color(0xf7a56a);
  const tmp = new THREE.Color(), dir = new THREE.Vector3();
  W.night = 0;
  W.setTime = (hour, focus) => {
    const a = (hour - 6) / 12 * Math.PI, sy = Math.sin(a), sx = Math.cos(a);
    const day = smooth(-0.15, 0.3, sy), dusk = clamp(1 - Math.abs(sy) / 0.4, 0, 1) * 0.7;
    tmp.copy(NIGHT).lerp(DAY, day).lerp(DUSK, dusk * smooth(-0.3, 0.05, sy));
    scene.background.copy(tmp); scene.fog.color.copy(tmp);
    const isDay = sy > 0;
    dir.set(sx * 0.75 * (isDay ? 1 : -1), Math.abs(sy) + 0.12, 0.5).normalize();
    sun.position.copy(focus).addScaledVector(dir, 90); sun.target.position.copy(focus);
    if (isDay) { sun.color.set(0xffb070).lerp(tmp.set(0xfff2d6), smooth(0, 0.5, sy)); sun.intensity = 2.3 * smooth(0, 0.22, sy); }
    else { sun.color.set(0x9db4ff); sun.intensity = 0.8 * smooth(0, 0.22, -sy); }
    hemi.intensity = lerp(0.62, 1.45, day); hemi.color.set(0x7f93d9).lerp(tmp.set(0xffffff), day);
    hemi.groundColor.set(0x2a3050).lerp(tmp.set(0x7a7558), day);
    sunBall.position.set(focus.x + sx * 0.75 * 400, sy * 400, focus.z + 200); moonBall.position.set(focus.x - sx * 0.75 * 400, -sy * 400, focus.z + 200);
    stars.material.opacity = 1 - day; stars.position.set(focus.x, 0, focus.z);
    cloudMat.color.copy(NIGHT).lerp(tmp.set(0xffffff), lerp(0.25, 1, day));
    W.night = 1 - day; winMat.emissiveIntensity = W.night > 0.5 && (hour > 16 && hour < 23.2) ? 1 : 0;
  };

  // Things that move on their own. `people` is a list of {x,z} that can open doors.
  W.update = (dt, t, hour, isWeekend, people, fireOn, homeLights) => {
    for (const d of W.doors) {
      const near = people.some(p => Math.hypot(p.x - d.x, p.z - d.z) < 1.7);
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 7);
      d.pivot.rotation.y = d.open * 1.45 * d.dir;
    }
    fire.visible = fireOn;
    fire.children.forEach((m, i) => { const k = m.userData.s * (0.85 + 0.25 * Math.sin(t * (9 + i * 3) + i)); m.scale.set(1, k, 1); m.position.y = 0.2 * k; });
    fireLight.intensity = fireOn ? (22 + Math.sin(t * 11) * 4 + Math.sin(t * 23) * 2) * (0.35 + 0.65 * W.night) : 0;
    const candle = homeLights ? W.night : 0;
    candleLight.intensity = candle * (20 + Math.sin(t * 9) * 1.5); W.candleFlame.visible = candle > 0.3;
    for (const c of W.clouds) { c.position.x += dt * 1.2; if (c.position.x > 240) c.position.x = -240; }
    for (const c of W.chickens) {
      const u = c.userData;
      if (u.wait > 0) { u.wait -= dt; c.children[1].position.y = 0.52 - (Math.sin(t * 9 + u.tx) > 0.5 && u.peck ? 0.22 : 0); continue; }
      const dx = u.tx - c.position.x, dz = u.tz - c.position.z, d = Math.hypot(dx, dz);
      if (d < 0.15) { u.wait = rand(1, 4); u.peck = Math.random() < 0.7; u.tx = rand(-7.5, 7.8); u.tz = rand(-13.8, -7.5); if (Math.hypot(u.tx + 4, u.tz + 11) < 1.8 || Math.hypot(u.tx - 5, u.tz + 11) < 1) u.tx = 0; continue; }
      c.position.x += dx / d * dt * 1.1; c.position.z += dz / d * dt * 1.1; c.rotation.y = Math.atan2(dx, dz);
      c.position.y = Math.abs(Math.sin(t * 12 + u.tx)) * 0.05;
    }
    const awake = hour > 6.6 && hour < 20.5;
    for (const f of W.folk) {
      f.g.visible = awake && (!f.market || isWeekend);
      if (!f.g.visible) continue;
      if (f.wait > 0) { f.wait -= dt; animate(f.g, 0); continue; }
      let dx = f.tx - f.x, dz = f.tz - f.z; const d = Math.hypot(dx, dz);
      if (d < 0.3) { f.wait = rand(0.5, 5); newTarget(f); continue; }
      f.x += dx / d * dt * 1.5; f.z += dz / d * dt * 1.5;
      const fx = f.x - MARKET.x, fz = f.z - MARKET.z, fd = Math.hypot(fx, fz);   // walk around the fountain
      if (fd < 2.8) { f.x = MARKET.x + fx / fd * 2.8; f.z = MARKET.z + fz / fd * 2.8; }
      f.phase += dt * 7; f.g.position.set(f.x, 0, f.z); f.g.rotation.y = Math.atan2(dx, dz); animate(f.g, 1);
      function animate(g, amt) { const u = g.userData, s = Math.sin(f.phase) * 0.7 * amt; u.legL.rotation.x = s; u.legR.rotation.x = -s; u.armL.rotation.x = -s; u.armR.rotation.x = s; }
    }
  };
  return W;
}
