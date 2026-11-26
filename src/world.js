// Builds the cobbler's house and yard, the ground and the sky. The rest of the village is in town.js.
import { THREE, box, cyl, put, mat, rand, pick, lerp, smooth, clamp } from './common.js';
import { canvasTex, speckle, textTex, plane, prism, gable, roofSlabs, tree, bake, tmat, MARKET, BRIDGE, CANAL, C } from './kit.js';
import { buildTown } from './town.js';
export { MARKET };

// A Dutch house is narrow and deep, with its pointed gable facing the street.
// Front room (z > -1): the workshop and shop. Back room: the kitchen where you live.
export const HOUSE = { x1: -5, x2: 5, z1: -8, z2: 6 };
// Where each thing you can use stands, as [x, z].
export const P = {
  bed: [-3.2, -6.7], hearth: [-0.8, -6.4], table: [2.2, -3.8], barrel: [4.3, -7.2], start: [-2.6, -5.4],
  well: [-4, -13], chop: [5, -13], coop: [1.5, -16.2],
  rack: [-3.6, 0], cut: [-4.0, 2.4], dye: [-1.2, 0.8], stitch: [-3, 5.1], sole: [-0.6, 5.1], polish: [-1.6, 2.6],
  shelf: [3.6, 0], counter: [3.75, 3.2], door: [2.2, 6],
  dust: [[-2.6, 1.4], [0.4, 3.9], [2.2, 1.6], [1.0, 5.0]],
  queue: [[3.75, 4.4], [2.5, 4.9], [1.3, 4.5]],
};
export const DYES = { brown: 0x8b5a2b, black: 0x2e2a28, red: 0xb5332b, green: 0x3f7d3a, blue: 0x2f5fa8 };

const { PLASTER, BEAM, WOOD, DARK, STONE, IRON } = C;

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

export function buildWorld(scene) {
  const W = { colliders: [], doors: [], stalls: [] };
  const col = (x1, z1, x2, z2) => W.colliders.push([Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2)]);
  const colAt = (x, z, w, d) => col(x - w / 2, z - d / 2, x + w / 2, z + d / 2);

  // ---------- ground ----------
  const grass = canvasTex(256, (g, s) => speckle(g, s, '#6aa84a', ['#5f9d43', '#74b354', '#63a147', '#7dba5a'], 500, 5));
  const cobble = canvasTex(256, (g, s) => speckle(g, s, '#6f695e', ['#9c968a', '#8a8478', '#a8a296', '#7f796d'], 240, 13), 1, 1);
  const planks = canvasTex(256, (g, s) => {
    for (let i = 0; i < 8; i++) {
      g.fillStyle = pick(['#a9773f', '#9c6c38', '#b28046', '#a37139']); g.fillRect(i * 32, 0, 32, s);
      g.fillStyle = '#6b4622'; g.fillRect(i * 32, 0, 2, s);
      g.fillRect(i * 32, Math.random() * s, 32, 2);
    }
  }, 3, 2);
  // Red and dark clay floor tiles ("plavuizen") for the kitchen.
  const tiles = canvasTex(256, (g, s) => {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      g.fillStyle = (r + c) % 2 ? pick(['#a8553a', '#b05c40', '#a04e36']) : pick(['#6e3a2c', '#7a4030', '#683628']);
      g.fillRect(c * 64 + 1.5, r * 64 + 1.5, 61, 61);
    }
  }, 5, 3.5);
  const dirt = canvasTex(128, (g, s) => speckle(g, s, '#9b7a4f', ['#8f6f47', '#a78558', '#94744b'], 160, 6), 6, 4);
  const ground = new THREE.Group(); scene.add(ground);
  const lawn = (x1, z1, x2, z2) => {
    const t = grass.clone(); t.repeat.set((x2 - x1) * 0.17, (z2 - z1) * 0.17); t.needsUpdate = true;
    ground.add(plane(x2 - x1, z2 - z1, new THREE.MeshLambertMaterial({ map: t }), (x1 + x2) / 2, 0, (z1 + z2) / 2));
  };
  lawn(-350, -350, 350, CANAL.z1); lawn(-350, CANAL.z2, 350, 350); lawn(CANAL.x2, CANAL.z1, 350, CANAL.z2);
  const cob = (w, d, x, z) => {
    const t = cobble.clone(); t.repeat.set(w / 2, d / 2); t.needsUpdate = true;
    ground.add(plane(w, d, new THREE.MeshLambertMaterial({ map: t }), x, 0.02, z));
  };
  cob(143.5, 8.0, -38.25, 10.25);   // the street along the canal
  cob(27, 27, MARKET.x, MARKET.z);  // the market square
  cob(73.5, 3.1, -3.25, 22.3);      // the quay on the far side of the canal
  ground.add(plane(18, 11, new THREE.MeshLambertMaterial({ map: dirt }), 0, 0.015, -13.5));
  ground.add(plane(2.2, 16, new THREE.MeshLambertMaterial({ map: dirt }), 10.3, 0.015, -2));

  // ---------- the cobbler's house ----------
  // low: things that change. lowS: things that never move. up: the walls above your waist and the roof,
  // which lift away when you are indoors.
  const low = new THREE.Group(), lowS = new THREE.Group(), up = new THREE.Group();
  scene.add(low, lowS, up); W.upper = up;
  lowS.add(plane(10, 7, new THREE.MeshLambertMaterial({ map: planks }), 0, 0.04, 2.5));
  lowS.add(plane(10, 7, new THREE.MeshLambertMaterial({ map: tiles }), 0, 0.04, -4.5));
  const T = 0.3, PL = tmat('plaster', PLASTER), BR = tmat('brick');
  // A timber-framed wall: a brick foot, plaster panels, and oak posts beside every door and window.
  function wall(axis, fixed, a1, a2, ops, out = 0) {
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
      seg(a, b, 0, 0.3, lowS, BR, T + 0.08); seg(a, b, 0.3, 1.1, lowS); seg(a, b, 1.1, 1.22, up, BEAM, T + 0.06);
      if (b - a > 0.02) axis === 'x' ? col(a, fixed - T / 2, b, fixed + T / 2) : col(fixed - T / 2, a, fixed + T / 2, b);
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
        bar(0.18, o.door ? 1.1 : 0.8, o.door ? 0.55 : 0.7, s * (o.w / 2 + 0.09), lowS, T + 0.08);
      }
      bar(o.w + 0.3, 0.14, 2.2, 0, up, T + 0.06);
      if (!o.door) {
        bar(o.w + 0.2, 0.1, 1.14, 0, up, T + 0.1); bar(o.w, 0.08, 1.7, 0);
        const n = Math.max(1, Math.round(o.w / 1.1));
        for (let i = 1; i <= n - (n > 1 ? 0 : 0); i++) if (i < n || n === 1) bar(0.08, 1.06, 1.67, n === 1 ? 0 : -o.w / 2 + i * o.w / n);
        if (out) for (const s of [-1, 1]) {   // wooden shutters, folded open
          const m = box(axis === 'x' ? o.w / 2 : 0.05, 1.0, axis === 'x' ? 0.05 : o.w / 2, 0x2f5a3a);
          const a = o.c + s * (o.w * 0.75 + 0.2), f = fixed + out * (T / 2 + 0.04);
          m.position.set(axis === 'x' ? a : f, 1.66, axis === 'x' ? f : a); up.add(m);
        }
      }
    }
  }
  const D = (c, w) => ({ c, w, door: true }), Wn = (c, w = 1.4) => ({ c, w });
  wall('x', 6, -5, 5, [D(2.2, 1.5), Wn(-2.2, 3.2)]);               // street front, with the big shop window
  wall('x', -8, -5, 5, [D(3, 1.4), Wn(1.35, 1.0)], -1);            // back wall
  wall('z', -5, -8, 6, [Wn(2.4), Wn(-4.4, 1.2)], -1);
  wall('z', 5, -8, 6, [Wn(4.5, 1.3), Wn(-5.6, 1.2)], 1);
  wall('x', -1, -5, 5, [D(1.3, 1.4)]);                             // between workshop and kitchen
  for (const [x, z] of [[-5, -8], [5, -8], [-5, 6], [5, 6], [-5, -1], [5, -1]]) {
    put(lowS, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(up, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z);
  }
  // Steep tiled roof, a wooden front gable that leans out over the street, and the chimney.
  roofSlabs(up, 10.7, 15, 6.5, 3.0, tmat('tile', 0xb5532f), 0.2, 0.45, BEAM);
  put(up, prism(10.3, 6.2, 0.3, tmat('planks', 0x6a4a32)), 0, 3.0, 6.2);
  put(up, box(10.6, 0.26, 0.6, BEAM), 0, 3.02, 6.2);
  put(up, box(0.9, 1.2, 0.08, 0x2f5a3a), 0, 4.7, 6.38); put(up, box(1.1, 0.1, 0.14, BEAM), 0, 4.05, 6.38);
  put(up, box(0.16, 0.16, 1.3, BEAM), 0, 7.4, 6.8); put(up, box(0.05, 0.45, 0.05, IRON), 0, 7.15, 7.35);
  put(up, prism(10.3, 6.2, 0.3, PL), 0, 3.0, -8);
  for (const x of [-3.2, -1.6, 0, 1.6, 3.2]) { const h = 6.2 * (1 - Math.abs(x) / 5.15) - 0.1; put(up, box(0.16, h, 0.34, BEAM), x, 3 + h / 2, -8); }
  put(up, box(1.0, 7.3, 0.9, BR), -0.8, 6.65, -7.3); put(up, box(1.2, 0.14, 1.1, tmat('stone', 0xd8d2c0)), -0.8, 10.3, -7.3);
  W.homeSmoke = [-0.8, 10.5, -7.3];
  // The awning ("luifel") over the shop window, and the shutter that folds down into a display counter.
  put(up, box(3.8, 0.08, 1.4, tmat('planks', 0x7a5230)), -2.2, 2.5, 6.8).rotation.x = 0.24;
  for (const sx of [-1.7, 1.7]) put(up, box(0.08, 1.1, 0.08, BEAM), -2.2 + sx, 2.1, 6.62).rotation.x = 0.95;
  put(lowS, box(3.2, 0.07, 0.8, WOOD), -2.2, 1.06, 6.58);
  for (const sx of [-1.4, 1.4]) put(lowS, box(0.09, 1.05, 0.09, DARK), -2.2 + sx, 0.52, 6.88);
  put(lowS, makeShoe('shoes', DYES.brown, 1.4), -3.3, 1.1, 6.6).rotation.y = 0.4;
  put(lowS, makeShoe('boots', DYES.black, 1.4), -2.4, 1.1, 6.6).rotation.y = -0.3;
  put(lowS, makeShoe('fancy', DYES.red, 1.4), -1.5, 1.1, 6.6).rotation.y = 0.5;
  put(lowS, box(0.3, 0.1, 0.4, 0xc9a56a), -0.95, 1.14, 6.6);      // wooden pattens for muddy streets
  colAt(-2.2, 6.58, 3.2, 0.8);
  // Doors swing open when someone is near.
  const addDoor = (c, fixed, w, dir) => {
    const pivot = new THREE.Group(); pivot.position.set(c - w / 2, 0, fixed);
    put(pivot, box(w - 0.06, 2.1, 0.09, DARK), w / 2, 1.07, 0);
    for (const y of [0.5, 1.6]) put(pivot, box(w - 0.3, 0.07, 0.11, IRON), w / 2 - 0.1, y, 0);
    put(pivot, box(0.08, 0.08, 0.2, IRON), w - 0.2, 1.05, 0);
    low.add(pivot);
    const d = { pivot, x: c, z: fixed, open: 0, dir }; W.doors.push(d); return d;
  };
  const front = addDoor(P.door[0], 6, 1.5, -1); addDoor(3, -8, 1.4, 1); addDoor(1.3, -1, 1.4, -1);
  // The OPEN / CLOSED sign hangs on the front door, readable from both sides.
  const signMats = [true, false].map(open => new THREE.MeshBasicMaterial({
    map: textTex(open ? 'OPEN' : 'CLOSED', open ? '#2f7d3a' : '#8a2a22', '#fff3d0', 256, 96, 'bold 50px Georgia') }));
  const signs = [1, -1].map(s => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.36), signMats[1]);
    m.position.set(0.75, 1.55, s * 0.06); if (s < 0) m.rotation.y = Math.PI;
    front.pivot.add(m); return m;
  });
  W.setSign = open => signs.forEach(m => { m.material = signMats[open ? 0 : 1]; });
  // The hanging boot sign over the street.
  const hang = new THREE.Group(); hang.position.set(0.55, 2.75, 6.2); up.add(hang);
  put(hang, box(0.1, 0.1, 1.5, IRON), 0, 0.5, 0.7);
  put(hang, box(1.1, 1.0, 0.08, 0x3a2a1c), 0, -0.1, 1.2);
  put(hang, box(0.96, 0.86, 0.1, 0xe9d7a6), 0, -0.1, 1.2);
  put(hang, box(0.28, 0.5, 0.12, 0x7a3b1c), -0.12, 0, 1.2); put(hang, box(0.62, 0.22, 0.12, 0x7a3b1c), 0.05, -0.33, 1.2);

  // ---- the workshop (the "voorhuis") ----
  const F = lowS;
  const table = (x, z, w, d, h = 0.85, color = WOOD) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); F.add(g);
    put(g, box(w, 0.1, d, color), 0, h, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(0.1, h, 0.1, DARK), sx * (w / 2 - 0.08), h / 2, sz * (d / 2 - 0.08));
    colAt(x, z, w, d); return g;
  };
  const stool = (x, z) => { put(F, cyl(0.24, 0.08, WOOD, 10), x, 0.5, z); for (const a of [0, 2.1, 4.2]) put(F, cyl(0.04, 0.5, DARK, 5), x + Math.cos(a) * 0.15, 0.25, z + Math.sin(a) * 0.15); };
  // Leather rack: hides hang here, one per piece in stock.
  put(F, box(2.4, 0.1, 0.1, DARK), -3.6, 1.9, -0.65); put(F, box(0.1, 1.9, 0.1, DARK), -4.75, 0.95, -0.65); put(F, box(0.1, 1.9, 0.1, DARK), -2.45, 0.95, -0.65);
  colAt(-3.6, -0.65, 2.4, 0.4);
  const hides = [];
  for (let i = 0; i < 7; i++) hides.push(put(low, box(0.26, 0.95 + (i % 3) * 0.12, 0.05, [0x9a6a3a, 0x8a5a2b, 0xa87543][i % 3]), -4.5 + i * 0.3, 1.35 - (i % 3) * 0.06, -0.62 + (i % 2) * 0.05));
  W.setHides = n => hides.forEach((h, i) => { h.visible = i < n; });
  // Cutting table under the side window, with a half-moon knife. Wooden feet ("lasts") hang on the wall.
  const ct = table(-4.3, 2.4, 0.9, 1.9);
  put(ct, box(0.5, 0.03, 0.7, 0x9a6a3a), 0, 0.92, 0.3); put(ct, cyl(0.16, 0.02, 0xcfd3d8, 10), 0.15, 0.93, -0.5); put(ct, box(0.06, 0.05, 0.2, DARK), 0.15, 0.94, -0.72);
  put(ct, box(0.3, 0.02, 0.2, 0xf4efe2), -0.15, 0.92, -0.35);
  for (let i = 0; i < 4; i++) put(F, box(0.1, 0.14, 0.34, 0xd9b77c), -4.78, 0.75, 4.0 + i * 0.3).rotation.x = 0.3;
  // Dye vat.
  put(F, cyl(0.55, 0.8, 0x7a5230, 14, 0.62), -1.2, 0.4, -0.2); put(F, cyl(0.62, 0.06, IRON, 14), -1.2, 0.72, -0.2); put(F, cyl(0.6, 0.06, IRON, 14), -1.2, 0.3, -0.2);
  W.dyeLiquid = put(low, cyl(0.54, 0.04, 0x7a2a6a, 14), -1.2, 0.79, -0.2); colAt(-1.2, -0.2, 1.1, 1.1);
  // Stitching bench at the shop window, where the light is best.
  const sb = table(-3, 5.35, 1.5, 0.7, 0.7);
  put(sb, box(0.16, 0.14, 0.4, 0xd9b77c), -0.3, 0.83, 0); put(sb, cyl(0.08, 0.16, 0xe8e0c8, 8), 0.3, 0.83, 0.05); put(sb, cyl(0.02, 0.3, 0xcfd3d8, 5), 0.5, 0.8, -0.1).rotation.z = 1.4;
  put(sb, cyl(0.06, 0.1, 0x2e2a28, 8), 0.05, 0.8, 0.15);
  stool(-3, 4.5);
  // Hammering stump with an iron foot.
  put(F, cyl(0.42, 0.6, 0x7a5230, 10), -0.6, 0.3, 5.3); put(F, box(0.14, 0.3, 0.14, IRON), -0.6, 0.75, 5.3); put(F, box(0.16, 0.08, 0.4, IRON), -0.6, 0.92, 5.3);
  const ham = new THREE.Group(); put(ham, box(0.06, 0.06, 0.4, DARK), 0, 0, 0); put(ham, box(0.12, 0.12, 0.14, IRON), 0, 0, 0.2);
  put(F, ham, -0.88, 0.64, 5.2).rotation.y = 0.5; colAt(-0.6, 5.3, 0.8, 0.8);
  // Polishing table.
  const pt = table(-1.6, 2.6, 1.1, 0.7);
  put(pt, cyl(0.1, 0.08, 0xd9a441, 10), -0.25, 0.94, 0); put(pt, box(0.3, 0.04, 0.2, 0xe8e0c8), 0.2, 0.92, 0.05); put(pt, box(0.26, 0.07, 0.08, DARK), 0.15, 0.94, -0.2);
  // Shop counter with the order book and a candle.
  put(F, box(2.1, 0.95, 0.7, WOOD), 3.75, 0.475, 3.2); put(F, box(2.3, 0.08, 0.86, DARK), 3.75, 0.99, 3.2); colAt(3.75, 3.2, 2.1, 0.7);
  for (const sx of [-0.7, 0, 0.7]) put(F, box(0.5, 0.6, 0.03, DARK), 3.75 + sx, 0.5, 3.56);
  put(F, box(0.4, 0.05, 0.3, 0xe9d7a6), 3.2, 1.06, 3.2); put(F, box(0.42, 0.03, 0.32, 0x7a2e2e), 3.2, 1.035, 3.2);
  put(F, cyl(0.04, 0.2, 0xf4efe2, 6), 4.5, 1.13, 3.2); put(F, cyl(0.09, 0.03, 0xb8bcc2, 8), 4.5, 1.04, 3.2);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), new THREE.MeshBasicMaterial({ color: 0xffc94a }));
  put(low, flame, 4.5, 1.29, 3.2); W.candleFlame = flame;
  // Shelf for worn shoes and finished shoes, on the wall behind the counter.
  for (const y of [0.7, 1.35, 2.0]) put(F, box(2.4, 0.07, 0.45, DARK), 3.6, y, -0.6);
  put(F, box(0.08, 2.1, 0.45, DARK), 2.4, 1.05, -0.6); put(F, box(0.08, 2.1, 0.45, DARK), 4.8, 1.05, -0.6); colAt(3.6, -0.6, 2.4, 0.45);
  const shelfG = new THREE.Group(); low.add(shelfG);
  W.setShelf = list => {
    shelfG.clear();
    list.slice(0, 8).forEach((o, i) => {
      const s = o.cut ? makeShoe(o.kind, o.color, 1.35) : box(0.4, 0.06, 0.3, o.color);
      s.position.set(2.75 + (i % 4) * 0.57, (i < 4 ? 1.39 : 0.74) + (o.cut ? 0 : 0.03), -0.6); s.rotation.y = 0.3; shelfG.add(s);
    });
  };
  // Supplies shelf on the side wall.
  for (const y of [0.6, 1.2, 1.8]) put(F, box(0.4, 0.06, 1.8, DARK), 4.62, y, 1.3);
  [[0xe8e0c8, 0.66], [0xb5332b, 0.66], [0x3f7d3a, 1.26], [0xd9a441, 1.26], [0x2f5fa8, 1.86], [0x55585e, 1.86]].forEach(([c, y], i) =>
    put(F, cyl(0.1, 0.16, c, 8), 4.62, y + 0.05, 0.7 + (i % 2) * 0.7 + (i > 3 ? 0.2 : 0)));
  colAt(4.62, 1.3, 0.4, 1.8);
  // Dust piles to sweep up.
  const dust = P.dust.map(([x, z]) => {
    const g = new THREE.Group(); g.position.set(x, 0.05, z); low.add(g);
    for (let i = 0; i < 7; i++) put(g, box(rand(0.1, 0.3), 0.04, rand(0.1, 0.3), pick([0x8a7a5a, 0x9c8c6a, 0x6e6048])), rand(-0.4, 0.4), 0.02 + i * 0.002, rand(-0.4, 0.4)).castShadow = false;
    return g;
  });
  W.setDust = arr => dust.forEach((d, i) => { d.visible = !!arr[i]; });

  // ---- the kitchen, where the family lives ----
  // A box bed ("bedstede"): a cupboard you sleep in, with curtains to keep the warmth in.
  put(F, box(1.3, 0.5, 2.2, DARK), -4.2, 0.25, -6.7); put(F, box(1.15, 0.16, 2.05, 0xe8e0c8), -4.2, 0.58, -6.7);
  put(F, box(1.17, 0.12, 1.3, 0xa0453a), -4.2, 0.68, -6.3); put(F, box(0.8, 0.14, 0.4, 0xf4efe2), -4.2, 0.72, -7.5);
  put(F, box(1.3, 2.1, 0.08, WOOD), -4.2, 1.05, -7.78); put(F, box(1.3, 2.1, 0.08, WOOD), -4.2, 1.05, -5.6);
  put(F, box(0.08, 0.45, 2.2, WOOD), -3.56, 1.88, -6.7); put(F, box(1.36, 0.08, 2.28, DARK), -4.2, 2.12, -6.7);
  for (const z of [-7.45, -5.93]) put(F, box(0.05, 1.25, 0.55, 0x7a2e2e), -3.55, 1.1, z);
  colAt(-4.2, -6.7, 1.3, 2.2);
  // The hearth: a brick fire wall, a big hood to catch the smoke, and a pot on a chain.
  put(F, box(2.4, 0.12, 1.3, BR), -0.8, 0.07, -7.2); put(F, box(2.4, 2.9, 0.22, BR), -0.8, 1.45, -7.72);
  for (const sx of [-1.05, 1.05]) put(F, box(0.3, 1.5, 0.9, BR), -0.8 + sx, 0.75, -7.4);
  put(F, box(2.6, 0.22, 1.0, BEAM), -0.8, 1.62, -7.35);
  put(F, box(2.4, 0.6, 0.9, PL), -0.8, 2.03, -7.4); put(F, box(1.8, 0.6, 0.75, PL), -0.8, 2.6, -7.45);
  put(F, box(0.9, 0.14, 0.16, 0x4a2f1b), -0.8, 0.2, -7.25).rotation.y = 0.3; put(F, box(0.9, 0.14, 0.16, 0x5e3d22), -0.8, 0.26, -7.35).rotation.y = -0.4;
  put(F, cyl(0.28, 0.3, 0x2a2a2e, 10, 0.3), -0.8, 0.95, -7.3); put(F, box(0.04, 0.5, 0.04, IRON), -0.8, 1.3, -7.3);
  put(F, box(0.5, 0.3, 0.4, 0x6b4a2b), 0.85, 0.15, -7.45);                                   // a basket of peat
  for (let i = 0; i < 4; i++) put(F, box(0.2, 0.1, 0.14, 0x2a1c12), 0.75 + (i % 2) * 0.22, 0.35 + (i > 1 ? 0.08 : 0), -7.45).rotation.y = i;
  colAt(-0.8, -7.4, 2.4, 0.95);
  const fire = new THREE.Group(); fire.position.set(-0.8, 0.3, -7.3); low.add(fire);
  for (const [dx, c, s] of [[-0.2, 0xff7a1a, 1], [0.05, 0xffc23a, 1.2], [0.25, 0xff5a1a, 0.85]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(dx, 0.2 * s, 0); m.userData.s = s; fire.add(m);
  }
  const fireLight = new THREE.PointLight(0xff9a3c, 0, 13, 1.6); fireLight.position.set(-0.8, 1.2, -6.2); scene.add(fireLight);
  const candleLight = new THREE.PointLight(0xffd28a, 0, 14, 1.5); candleLight.position.set(2.6, 2.2, 2.6); scene.add(candleLight);
  W.fire = fire; W.fireLight = fireLight; W.candleLight = candleLight;
  // Table with two benches, a pewter plate and an earthenware jug.
  const dt = table(P.table[0], P.table[1], 1.7, 0.9);
  for (const sz of [-0.8, 0.8]) { put(dt, box(1.6, 0.08, 0.3, WOOD), 0, 0.46, sz); for (const sx of [-0.65, 0.65]) put(dt, box(0.08, 0.46, 0.26, DARK), sx, 0.23, sz); }
  put(dt, cyl(0.2, 0.03, 0xb8bcc2, 10), 0.3, 0.92, 0); put(dt, cyl(0.07, 0.2, 0x8a4a2f, 8, 0.05), -0.5, 1.0, 0.15); put(dt, cyl(0.09, 0.06, 0x8a4a2f, 8, 0.11), -0.2, 0.93, -0.2);
  W.bread = put(low, box(0.34, 0.14, 0.2, 0xc98a3a), P.table[0] + 0.3, 1.0, P.table[1]);
  // Water barrel
  put(F, cyl(0.45, 0.95, 0x7a5230, 12, 0.5), 4.3, 0.475, -7.2); put(F, cyl(0.52, 0.06, IRON, 12), 4.3, 0.7, -7.2); put(F, cyl(0.48, 0.06, IRON, 12), 4.3, 0.25, -7.2);
  W.water = put(low, cyl(0.44, 0.04, 0x4aa3d9, 12), 4.3, 0.9, -7.2); colAt(4.3, -7.2, 1, 1);
  // Pantry shelves, a butter churn, a linen chest, a spinning wheel and a rack of plates
  for (const y of [0.6, 1.2, 1.8]) put(F, box(0.4, 0.06, 1.6, DARK), 4.62, y, -3.4);
  put(F, cyl(0.14, 0.24, 0xb07a4a, 8), 4.62, 0.75, -3.8); put(F, cyl(0.12, 0.2, 0x8a8f96, 8), 4.62, 1.33, -3.1); put(F, box(0.2, 0.16, 0.3, 0xe9c46a), 4.62, 0.71, -3.0);
  put(F, cyl(0.13, 0.2, 0x8a4a2f, 8), 4.62, 1.33, -3.8); put(F, box(0.2, 0.2, 0.2, 0xf4efe2), 4.62, 1.93, -3.4);
  colAt(4.62, -3.4, 0.4, 1.6);
  put(F, cyl(0.24, 0.8, WOOD, 10, 0.18), 4.35, 0.4, -1.75); put(F, cyl(0.03, 0.7, DARK, 5), 4.35, 1.1, -1.75); colAt(4.35, -1.75, 0.5, 0.5);
  put(F, box(0.7, 0.55, 1.3, WOOD), -4.45, 0.28, -3.1); put(F, box(0.74, 0.08, 1.34, DARK), -4.45, 0.59, -3.1);
  for (const z of [-3.55, -2.65]) put(F, box(0.76, 0.6, 0.06, IRON), -4.45, 0.3, z);
  colAt(-4.45, -3.1, 0.7, 1.3);
  const sw = new THREE.Group(); sw.position.set(-4.2, 0, -1.75); F.add(sw);
  put(sw, cyl(0.42, 0.05, DARK, 14), 0.25, 0.75, 0).rotation.x = Math.PI / 2; put(sw, cyl(0.36, 0.06, 0xe9d7a6, 14), 0.25, 0.75, 0).rotation.x = Math.PI / 2;
  put(sw, box(1.1, 0.08, 0.3, WOOD), 0, 0.4, 0).rotation.z = 0.15; for (const sx of [-0.45, 0.45]) put(sw, box(0.07, 0.45, 0.07, DARK), sx, 0.2, 0);
  put(sw, box(0.06, 0.6, 0.06, DARK), -0.45, 0.75, 0); put(sw, box(0.1, 0.28, 0.1, 0xf4efe2), -0.45, 1.1, 0);
  colAt(-4.2, -1.75, 1.1, 0.5);
  put(F, box(0.14, 0.05, 1.2, DARK), 4.78, 1.5, -5.6);
  for (const z of [-6.0, -5.6, -5.2]) put(F, cyl(0.15, 0.03, 0xb8bcc2, 10), 4.8, 1.68, z).rotation.z = Math.PI / 2;
  put(F, box(2.2, 0.05, 0.05, DARK), -2.2, 1.95, -1.22);      // herbs, garlic and a ham hang to dry
  [[0x6f9f4a, 0.4], [0xf4efe2, 0.3], [0x9a4a3a, 0.5], [0x6f9f4a, 0.35], [0xe9c46a, 0.3]].forEach(([c, h], i) => put(F, box(0.14, h, 0.1, c), -3.1 + i * 0.45, 1.92 - h / 2, -1.25));

  // ---------- back yard ----------
  const yard = new THREE.Group(); scene.add(yard);
  const fence = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1), alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
    for (const y of [0.45, 0.9]) put(yard, box(alongX ? len : 0.08, 0.1, alongX ? 0.08 : len, WOOD), (x1 + x2) / 2, y, (z1 + z2) / 2);
    for (let i = 0; i <= Math.round(len / 1.5); i++) {
      const t = i / Math.max(1, Math.round(len / 1.5));
      put(yard, box(0.14, 1.15, 0.14, DARK), lerp(x1, x2, t), 0.575, lerp(z1, z2, t));
    }
    alongX ? col(x1, z1 - 0.1, x2, z1 + 0.1) : col(x1 - 0.1, z1, x1 + 0.1, z2);
  };
  fence(-9, -8, -5, -8); fence(-9, -19, -9, -8); fence(-9, -19, 9, -19); fence(9, -19, 9, -11.4); fence(9, -9.4, 9, -8); fence(5, -8, 9, -8);
  // Well with a windlass
  const well = new THREE.Group(); well.position.set(P.well[0], 0, P.well[1]); yard.add(well);
  put(well, cyl(0.95, 0.9, BR, 12), 0, 0.45, 0); put(well, cyl(1.02, 0.1, STONE, 12), 0, 0.92, 0); put(well, cyl(0.75, 0.06, 0x1a2f3a, 12), 0, 0.96, 0);
  put(well, box(0.14, 2.4, 0.14, DARK), -0.95, 1.2, 0); put(well, box(0.14, 2.4, 0.14, DARK), 0.95, 1.2, 0);
  put(well, cyl(0.09, 2.0, WOOD, 6), 0, 2.0, 0).rotation.z = Math.PI / 2;
  put(well, box(0.05, 0.4, 0.05, IRON), 1.1, 1.85, 0); put(well, box(0.3, 0.05, 0.05, IRON), 1.2, 1.65, 0);
  put(well, gable(2.6, 1.8, 0.7, 0x8a4a2f), 0, 2.4, 0);
  put(well, cyl(0.2, 0.3, WOOD, 8, 0.24), 0.3, 1.45, 0); put(well, box(0.03, 0.5, 0.03, 0xd9c9a0), 0.3, 1.8, 0);
  colAt(P.well[0], P.well[1], 1.9, 1.9);
  // Chopping block, woodpile under a lean-to, and a stack of peat
  put(yard, cyl(0.45, 0.55, 0x7a5230, 10), P.chop[0], 0.275, P.chop[1]); colAt(P.chop[0], P.chop[1], 0.8, 0.8);
  const axe = new THREE.Group(); put(axe, box(0.06, 0.8, 0.06, WOOD), 0, 0.4, 0); put(axe, box(0.3, 0.2, 0.05, IRON), 0.12, 0.72, 0);
  put(yard, axe, P.chop[0] + 0.1, 0.5, P.chop[1]).rotation.z = -0.5;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) put(yard, cyl(0.18, 1.2, pick([0x8a5a33, 0x7a5230, 0x9a6a3a]), 7), 7.9 + r * 0.02, 0.18 + r * 0.33, -14.4 + i * 0.38 + r * 0.19).rotation.z = Math.PI / 2;
  for (const z of [-14.8, -12.4]) put(yard, box(0.12, 1.7, 0.12, DARK), 7.2, 0.85, z);
  put(yard, box(1.9, 0.08, 2.9, tmat('planks', 0x7a5230)), 7.95, 1.75, -13.6).rotation.z = 0.2;
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) put(yard, box(0.5, 0.2, 0.26, pick([0x2a1c12, 0x33241a, 0x3a2a1c])), 8.3, 0.1 + r * 0.2, -12.2 + i * 0.3 + r * 0.15 + 0.7);
  colAt(7.95, -13.3, 1.5, 3.2);
  // Chicken coop with a nest
  const coop = new THREE.Group(); coop.position.set(0, 0, -17.6); yard.add(coop);
  put(coop, box(2.2, 1.1, 1.4, tmat('planks', 0xb07a4a)), 0, 0.75, 0); put(coop, gable(2.5, 1.8, 0.7, tmat('thatch', 0xb09a62)), 0, 1.3, 0);
  for (const sx of [-0.9, 0.9]) put(coop, box(0.12, 0.3, 0.12, DARK), sx, 0.1, 0.5);
  put(coop, box(0.5, 0.55, 0.05, 0x2a1c12), 0, 0.6, 0.71); put(coop, box(0.5, 0.06, 0.9, WOOD), 0, 0.2, 1.0).rotation.x = 0.35;
  put(coop, box(0.8, 0.12, 0.56, 0xdcc36a), 1.5, 0.08, 0.7);
  W.eggs = [[1.32, 0.68], [1.52, 0.78], [1.68, 0.64]].map(([x, z], i) => put(scene, box(0.12, 0.14, 0.12, i % 2 ? 0xf6e7c8 : 0xfff6e0), x, 0.2, -17.6 + z));
  colAt(0, -17.6, 2.2, 1.4);
  W.chickens = [0, 1, 2, 3].map(i => {
    const g = new THREE.Group(), white = i === 1 ? 0xc98a3a : i === 3 ? 0x3a3028 : 0xfaf6ea;
    put(g, box(0.3, 0.28, 0.42, white), 0, 0.3, 0); put(g, box(0.18, 0.2, 0.18, white), 0, 0.52, 0.2);
    put(g, box(0.06, 0.05, 0.1, 0xf2a93b), 0, 0.5, 0.33); put(g, box(0.05, 0.08, 0.12, 0xd0342c), 0, 0.65, 0.2);
    put(g, box(0.1, 0.2, 0.1, white), 0, 0.42, -0.24);
    for (const sx of [-0.07, 0.07]) put(g, box(0.04, 0.16, 0.04, 0xf2a93b), sx, 0.08, 0);
    g.position.set(rand(-6, 6), 0, rand(-15, -10)); scene.add(g);
    g.userData = { tx: g.position.x, tz: g.position.z, wait: rand(0, 3) };
    return g;
  });
  // Cabbage, leek and onion beds
  for (let r = 0; r < 3; r++) {
    put(yard, box(3.6, 0.12, 0.5, 0x6b4a2b), -6.4, 0.06, -17.6 + r * 0.9);
    for (let i = 0; i < 6; i++) r === 2 ? put(yard, box(0.08, 0.4, 0.08, 0x6fbf4a), -7.9 + i * 0.6, 0.3, -17.6 + r * 0.9)
      : put(yard, box(0.28, 0.24, 0.28, r === 1 ? 0x4a9a3f : 0x8fbf6a), -7.9 + i * 0.6, 0.22, -17.6 + r * 0.9);
  }
  // The privy, with a heart cut in the door
  put(yard, box(1.2, 2.0, 1.2, tmat('planks', 0x8a6a45)), -7.9, 1.0, -9.5); put(yard, box(1.5, 0.08, 1.5, tmat('planks', 0x5e3d22)), -7.9, 2.1, -9.5).rotation.x = 0.15;
  put(yard, box(0.7, 1.6, 0.05, DARK), -7.9, 0.85, -8.88); put(yard, box(0.14, 0.14, 0.06, 0x1a1008), -7.9, 1.4, -8.87).rotation.z = Math.PI / 4;
  colAt(-7.9, -9.5, 1.3, 1.3);
  // A pigsty
  for (const [x, z, w, d] of [[5.5, -16.6, 3, 0.1], [4, -17.7, 0.1, 2.2], [7, -17.7, 0.1, 2.2]]) { put(yard, box(w, 0.7, d, WOOD), x, 0.35, z); colAt(x, z, w + 0.1, d + 0.1); }
  put(yard, box(1.3, 0.9, 1.0, tmat('planks', 0x8a6a45)), 6.3, 0.45, -18.3); put(yard, box(1.5, 0.08, 1.2, tmat('thatch', 0xb09a62)), 6.3, 0.95, -18.3).rotation.x = -0.15;
  put(yard, box(0.8, 0.16, 0.3, DARK), 4.6, 0.08, -17.0);
  const pig = new THREE.Group();
  put(pig, box(0.5, 0.45, 0.9, 0xe8a8a0), 0, 0.5, 0); put(pig, box(0.4, 0.38, 0.32, 0xe8a8a0), 0, 0.52, 0.58); put(pig, box(0.2, 0.16, 0.1, 0xd88a84), 0, 0.48, 0.78);
  for (const sx of [-0.15, 0.15]) { put(pig, box(0.1, 0.12, 0.05, 0xd88a84), sx, 0.75, 0.5); for (const sz of [-0.3, 0.3]) put(pig, box(0.12, 0.3, 0.12, 0xd88a84), sx, 0.15, sz); }
  pig.position.set(5.2, 0, -17.6); scene.add(pig); pig.userData = { tx: 5.2, tz: -17.6, wait: 1 };
  // Washing on the line, two straw beehives, and an apple tree
  for (const z of [-11, -14.6]) put(yard, box(0.1, 1.9, 0.1, DARK), -7.6, 0.95, z);
  put(yard, box(0.03, 0.03, 3.6, 0xd9c9a0), -7.6, 1.8, -12.8);
  [[0xf4efe2, 0.9, 0.8], [0xe8e0c8, 0.6, 0.6], [0xa0453a, 0.5, 0.7], [0xf4efe2, 0.7, 1.0]].forEach(([c, w, h], i) => put(yard, box(0.03, h, w, c), -7.6, 1.78 - h / 2, -11.6 + i * 0.85).castShadow = false);
  put(yard, box(1.5, 0.08, 0.5, WOOD), -6.6, 0.45, -8.5); for (const sx of [-0.6, 0.6]) put(yard, box(0.08, 0.45, 0.4, DARK), -6.6 + sx, 0.22, -8.5);
  for (const sx of [-0.35, 0.35]) { put(yard, cyl(0.26, 0.3, 0xd9b55a, 9, 0.2), -6.6 + sx, 0.64, -8.5); put(yard, cyl(0.2, 0.16, 0xd9b55a, 9, 0.08), -6.6 + sx, 0.87, -8.5); }
  colAt(-6.6, -8.5, 1.5, 0.5);
  const apple = tree(7.6, -9.0, 0.8); yard.add(apple); colAt(7.6, -9.0, 0.6, 0.6);
  for (let i = 0; i < 7; i++) put(yard, box(0.14, 0.14, 0.14, 0xd0342c), 7.6 + rand(-1.2, 1.2), rand(2.0, 3.0), -9 + rand(-1.2, 1.2)).castShadow = false;
  yard.add(tree(-7.4, -4, 0.8)); colAt(-7.4, -4, 0.6, 0.6);

  // ---------- the rest of the village ----------
  const town = buildTown(scene, W, col, colAt);
  bake(lowS); bake(up); bake(yard); bake(ground);
  // The roof and upper walls of the cobbler's house hide like any other house when they block the view.
  W.houses.push({ g: up, box: [HOUSE.x1 - 0.4, HOUSE.z1 - 0.4, HOUSE.x2 + 0.4, HOUSE.z2 + 0.4, 8.5], y0: 1.2 });
  const segBox = (a, b, x1, y1, z1, x2, y2, z2) => {
    let t0 = 0, t1 = 0.96;
    for (const [p, q, lo, hi] of [[a.x, b.x, x1, x2], [a.y, b.y, y1, y2], [a.z, b.z, z1, z2]]) {
      const d = q - p;
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) return false; continue; }
      let u = (lo - p) / d, v = (hi - p) / d; if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false;
    }
    return true;
  };
  // Hide any house that stands between the camera and the cobbler. Pass no camera to show them all.
  W.occlude = (camPos, target) => {
    for (const h of W.houses) {
      const hit = camPos && segBox(camPos, target, h.box[0], h.y0 ?? 0.3, h.box[1], h.box[2], h.box[4], h.box[3]);
      if (h.g === up) { if (hit) up.visible = false; } else h.g.visible = !hit;
    }
  };

  // Far away: a flat green land under a big sky, with a line of trees on the horizon.
  const far = new THREE.Group(); scene.add(far);
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2, r = rand(215, 250);
    put(far, box(rand(30, 46), rand(5, 11), 6, pick([0x3f7f3f, 0x4a8a45, 0x386f3a])), 10 + Math.cos(a) * r, 3, Math.sin(a) * r).rotation.y = -a + Math.PI / 2;
  }
  far.traverse(o => { o.castShadow = false; }); bake(far);
  W.clouds = [];
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 11; i++) {
    const g = new THREE.Group();
    for (let j = 0; j < 4; j++) put(g, new THREE.Mesh(new THREE.BoxGeometry(rand(8, 16), rand(3, 5), rand(6, 10)), cloudMat), j * 6 - 9, rand(-1, 1), rand(-3, 3));
    g.position.set(rand(-200, 200), rand(55, 80), rand(-180, 180)); scene.add(bake(g)); W.clouds.push(g);
  }
  W.cloudMat = cloudMat;

  // ---------- sky and light ----------
  const hemi = new THREE.HemisphereLight(0xffffff, 0x6a6a55, 1.4); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  const sc = sun.shadow.camera; sc.left = -36; sc.right = 36; sc.top = 36; sc.bottom = -36; sc.near = 1; sc.far = 220;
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
    W.night = 1 - day; W.winMat.emissiveIntensity = W.night > 0.5 && (hour > 16 && hour < 23.2) ? 1 : 0;
  };

  // Things that move on their own. `people` is a list of {x,z} that can open doors; `me` is the cobbler.
  W.update = (dt, t, hour, isWeekend, people, fireOn, homeLights, me) => {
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
    for (const c of [...W.chickens, pig]) {
      const u = c.userData, isPig = c === pig;
      if (u.wait > 0) { u.wait -= dt; if (!isPig) c.children[1].position.y = 0.52 - (Math.sin(t * 9 + u.tx) > 0.5 && u.peck ? 0.22 : 0); continue; }
      const dx = u.tx - c.position.x, dz = u.tz - c.position.z, d = Math.hypot(dx, dz);
      if (d < 0.15) {
        u.wait = rand(1, 4); u.peck = Math.random() < 0.7;
        if (isPig) { u.tx = rand(4.5, 6.5); u.tz = rand(-18.2, -17.1); continue; }
        u.tx = rand(-7, 6.6); u.tz = rand(-15.8, -9.6);
        if (Math.hypot(u.tx - P.well[0], u.tz - P.well[1]) < 1.8 || Math.hypot(u.tx - P.chop[0], u.tz - P.chop[1]) < 1) u.tx = 0.5;
        continue;
      }
      const v = isPig ? 0.5 : 1.1;
      c.position.x += dx / d * dt * v; c.position.z += dz / d * dt * v; c.rotation.y = Math.atan2(dx, dz);
      c.position.y = Math.abs(Math.sin(t * 12 + u.tx)) * (isPig ? 0.02 : 0.05);
    }
    town.update(dt, t, hour, isWeekend, me, fireOn);
  };
  return W;
}
