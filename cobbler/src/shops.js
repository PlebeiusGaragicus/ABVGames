// The shops you can walk into: the dress shop, the smithy, the stable and the Swan inn. And the blacksmith's house.
// Where everything stands comes from jobs.js, so the 3D models and the game always agree.
import { THREE, box, cyl, put, mat, rand, pick, lerp } from './common.js';
import { textTex, plane, prism, gable, roofSlabs, bake, tmat, wallKit, C } from './kit.js';
import { JOBS, UP_Y } from './jobs.js';
import { animal } from './town.js';

const { PLASTER, BEAM, WOOD, DARK, STONE, IRON } = C;
const LINEN = 0xf4efe2, RED = 0xa0453a;

export function buildShops(scene, W, col, colAt) {
  const fires = [], api = { horseSpots: [], shelves: {} };
  const D = (c, w) => ({ c, w, door: true }), Wn = (c, w = 1.3) => ({ c, w });
  const colL = (x, z, w, d, level) => col(x - w / 2, z - d / 2, x + w / 2, z + d / 2, level);

  // ---------- furniture. `g` is the group, `y` lifts it upstairs, `lv` is the floor its collider is on ----------
  function table(g, x, z, w, d, h = 0.85, color = WOOD, y = 0, lv) {
    put(g, box(w, 0.1, d, color), x, y + h, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(0.1, h, 0.1, DARK), x + sx * (w / 2 - 0.08), y + h / 2, z + sz * (d / 2 - 0.08));
    colL(x, z, w, d, lv);
  }
  function stool(g, x, z) { put(g, cyl(0.24, 0.08, WOOD, 10), x, 0.5, z); for (const a of [0, 2.1, 4.2]) put(g, cyl(0.04, 0.5, DARK, 5), x + Math.cos(a) * 0.15, 0.25, z + Math.sin(a) * 0.15); }
  function counter(g, x, z, w, lv) {
    put(g, box(w, 0.95, 0.7, WOOD), x, 0.475, z); put(g, box(w + 0.2, 0.08, 0.86, DARK), x, 0.99, z); colL(x, z, w, 0.7, lv);
    for (let i = 0; i < 3; i++) put(g, box(w / 3 - 0.2, 0.6, 0.03, DARK), x - w / 3 + i * w / 3, 0.5, z + 0.36);
  }
  // Three boards against a wall that runs along x.
  function shelves(g, x, z, w, lv) {
    for (const y of [0.7, 1.35, 2.0]) put(g, box(w, 0.07, 0.45, DARK), x, y, z);
    for (const s of [-1, 1]) put(g, box(0.08, 2.1, 0.45, DARK), x + s * w / 2, 1.05, z);
    colL(x, z, w, 0.45, lv);
  }
  // `dir` is the end the pillow is at: -1 is north, 1 is south. A wide bed gets two pillows.
  function bed(g, x, z, y = 0, lv, blanket = RED, w = 1.3, dir = -1) {
    put(g, box(w, 0.5, 2.2, DARK), x, y + 0.25, z); put(g, box(w - 0.15, 0.16, 2.05, LINEN), x, y + 0.58, z);
    put(g, box(w - 0.13, 0.12, 1.3, blanket), x, y + 0.68, z - dir * 0.4);
    for (const px of w > 1.6 ? [-0.48, 0.48] : [0]) put(g, box(0.8, 0.14, 0.4, 0xfffaf0), x + px, y + 0.72, z + dir * 0.8);
    put(g, box(w, 1.1, 0.08, WOOD), x, y + 0.55, z + dir * 1.1);
    colL(x, z, w, 2.2, lv);
  }
  function kidBed(g, x, z, y, blanket) {
    put(g, box(0.85, 0.35, 1.5, DARK), x, y + 0.175, z); put(g, box(0.75, 0.12, 1.4, LINEN), x, y + 0.41, z);
    put(g, box(0.77, 0.1, 0.8, blanket), x, y + 0.48, z + 0.28); put(g, box(0.5, 0.1, 0.3, 0xfffaf0), x, y + 0.5, z - 0.5);
    put(g, box(0.85, 0.75, 0.07, WOOD), x, y + 0.375, z - 0.75);
    colL(x, z, 0.85, 1.5, 1);
  }
  function chest(g, x, z, w = 0.9, d = 0.55, y = 0, lv) {
    put(g, box(w, 0.5, d, WOOD), x, y + 0.25, z); put(g, box(w + 0.04, 0.1, d + 0.04, DARK), x, y + 0.55, z);
    for (const s of [-1, 1]) put(g, box(0.07, 0.56, d + 0.06, IRON), x + s * (w / 2 - 0.14), y + 0.28, z);
    put(g, box(0.12, 0.14, 0.04, 0xd9a441), x, y + 0.42, z + d / 2 + 0.02);
    colL(x, z, w, d, lv);
  }
  function tub(g, x, z, liquid, r = 0.55) {
    put(g, cyl(r, 0.8, 0x7a5230, 14, r + 0.07), x, 0.4, z); put(g, cyl(r + 0.07, 0.06, IRON, 14), x, 0.72, z); put(g, cyl(r + 0.05, 0.06, IRON, 14), x, 0.3, z);
    put(g, cyl(r - 0.01, 0.04, liquid, 14), x, 0.79, z); colL(x, z, r * 2, r * 2);
  }
  function barrel(g, x, z, lv) { put(g, cyl(0.36, 0.8, 0x7a5230, 10, 0.4), x, 0.4, z); put(g, cyl(0.42, 0.06, IRON, 10), x, 0.55, z); colL(x, z, 0.7, 0.7, lv); }
  function fire(x, y, z, s = 1) {
    const f = new THREE.Group(); f.position.set(x, y, z); f.scale.setScalar(s); scene.add(f);
    for (const [dx, c, k] of [[-0.2, 0xff7a1a, 1], [0.05, 0xffc23a, 1.2], [0.25, 0xff5a1a, 0.85]]) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 6), new THREE.MeshBasicMaterial({ color: c }));
      m.position.set(dx, 0.2 * k, 0); m.userData.s = k; f.add(m);
    }
    fires.push(f); return f;
  }
  function hearth(g, x, z, BR) {     // against a wall on its north side, like the cobbler's
    put(g, box(2.4, 0.12, 1.3, BR), x, 0.07, z + 0.2); put(g, box(2.4, 2.9, 0.22, BR), x, 1.45, z - 0.32);
    for (const sx of [-1.05, 1.05]) put(g, box(0.3, 1.5, 0.9, BR), x + sx, 0.75, z);
    put(g, box(2.6, 0.22, 1.0, BEAM), x, 1.62, z + 0.05);
    put(g, box(2.4, 0.6, 0.9, tmat('plaster', PLASTER)), x, 2.03, z); put(g, box(1.8, 0.6, 0.75, tmat('plaster', PLASTER)), x, 2.6, z - 0.05);
    put(g, box(0.9, 0.14, 0.16, 0x4a2f1b), x, 0.2, z + 0.15).rotation.y = 0.3; put(g, box(0.9, 0.14, 0.16, 0x5e3d22), x, 0.26, z + 0.05).rotation.y = -0.4;
    put(g, cyl(0.28, 0.3, 0x2a2a2e, 10, 0.3), x, 0.95, z + 0.1); put(g, box(0.04, 0.5, 0.04, IRON), x, 1.3, z + 0.1);
    colL(x, z, 2.4, 0.95);
    return fire(x, 0.3, z + 0.1);
  }
  // A door in a wall along x, or (axis 'z') in a wall along z.
  function doorLeaf(c, fixed, w, dir, axis = 'x') {
    const pivot = new THREE.Group(), holder = new THREE.Group(); holder.add(pivot);
    if (axis === 'x') holder.position.set(c - w / 2, 0, fixed); else { holder.position.set(fixed, 0, c + w / 2); holder.rotation.y = Math.PI / 2; }
    put(pivot, box(w - 0.06, 2.1, 0.09, DARK), w / 2, 1.07, 0);
    for (const y of [0.5, 1.6]) put(pivot, box(w - 0.3, 0.07, 0.11, IRON), w / 2 - 0.1, y, 0);
    put(pivot, box(0.08, 0.08, 0.2, IRON), w - 0.2, 1.05, 0);
    scene.add(holder); W.doors.push({ pivot, x: axis === 'x' ? c : fixed, z: axis === 'x' ? fixed : c, open: 0, dir });
  }
  function hangSign(g, text, x, y, z) {    // sticks out over the street, readable from both sides
    put(g, box(0.08, 0.08, 1.4, IRON), x, y + 0.42, z + 0.65);
    const sm = new THREE.MeshBasicMaterial({ map: textTex(text, '#e9d7a6', '#4a2f1b', 256, 128, `bold ${text.length > 7 ? 34 : 44}px Georgia`) });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), sm); m.rotation.y = s * Math.PI / 2; put(g, m, x + s * 0.05, y, z + 0.8); }
    put(g, box(0.08, 0.72, 1.38, 0x3a2a1c), x, y, z + 0.8);
  }
  function fence(g, x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1), alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1), n = Math.max(1, Math.round(len / 1.5));
    for (const y of [0.45, 0.9]) put(g, box(alongX ? len : 0.08, 0.1, alongX ? 0.08 : len, WOOD), (x1 + x2) / 2, y, (z1 + z2) / 2);
    for (let i = 0; i <= n; i++) put(g, box(0.14, 1.15, 0.14, DARK), lerp(x1, x2, i / n), 0.575, lerp(z1, z2, i / n));
    alongX ? col(x1, z1 - 0.1, x2, z1 + 0.1) : col(x1 - 0.1, z1, x1 + 0.1, z2);
  }
  // The outside of a one-floor shop: floor, corner posts and a steep roof with its gable to the street.
  function shell([x1, z1, x2, z2], low, up, floorM, roofM, gableM, rh) {
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
    low.add(plane(w, d, floorM, cx, 0.04, cz));
    for (const x of [x1, x2]) for (const z of [z1, z2]) { put(low, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(up, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z); }
    const rg = new THREE.Group(); rg.position.set(cx, 0, cz); up.add(rg);
    roofSlabs(rg, w + 0.7, d + 1, rh, 3.0, roofM, 0.2, 0.45, BEAM);
    put(up, prism(w + 0.3, rh - 0.3, 0.3, gableM), cx, 3.0, z2 + 0.2); put(up, box(w + 0.6, 0.26, 0.6, BEAM), cx, 3.02, z2 + 0.2);
    put(up, prism(w + 0.3, rh - 0.3, 0.3, tmat('plaster', PLASTER)), cx, 3.0, z1);
  }
  const groups = () => { const low = new THREE.Group(), up = new THREE.Group(); scene.add(low, up); return [low, up]; };
  const PLANKS = tmat('planks', 0xb0854f), BRICK = tmat('brick');

  // A row of places on a shelf where finished work is shown. Returns set(list of { color }).
  function slots(spots, make) {
    const g = new THREE.Group(); scene.add(g);
    return list => { g.clear(); list.slice(0, spots.length).forEach((o, i) => { const m = make(o); m.position.set(...spots[i]); g.add(m); }); };
  }

  // ================= the dress shop =================
  {
    const J = JOBS.dress, [x1, z1, x2, z2] = J.box, [low, up] = groups(), PL = tmat('plaster', 0xf2d9c8);
    const wall = wallKit(low, up, col, PL, 0x8a2f4f);
    shell(J.box, low, up, PLANKS, tmat('tile', 0x9a4a3a), tmat('planks', 0x6a3a44), 5.2);
    wall('x', z2, x1, x2, [D(-12.4, 1.5), Wn(-15.2, 2.8)]); wall('x', z1, x1, x2, [Wn(-11.6, 1.1)], -1);
    wall('z', x1, z1, z2, [Wn(2.0, 1.4), Wn(-2.6, 1.1)], -1); wall('z', x2, z1, z2, [Wn(4.4, 1.1), Wn(-2.4, 1.1)], 1);
    wall('x', -0.6, x1, x2, [D(-13.3, 1.3)]);
    doorLeaf(-12.4, z2, 1.5, -1); doorLeaf(-13.3, -0.6, 1.3, -1);
    hangSign(up, J.sign, -13.6, 3.0, z2);
    // awning and a display board with bolts of cloth
    put(up, box(3.4, 0.08, 1.3, tmat('planks', 0x8a2f4f)), -15.2, 2.5, z2 + 0.75).rotation.x = 0.24;
    put(low, box(2.8, 0.07, 0.7, WOOD), -15.2, 1.06, z2 + 0.5);
    for (const sx of [-1.2, 1.2]) put(low, box(0.09, 1.05, 0.09, DARK), -15.2 + sx, 0.52, z2 + 0.78);
    [0xb5332b, 0x2f5fa8, 0xe9c46a, 0x3f7d3a].forEach((c, i) => put(low, cyl(0.13, 0.6, c, 8), -16.2 + i * 0.66, 1.22, z2 + 0.5).rotation.z = Math.PI / 2);
    colL(-15.2, z2 + 0.5, 2.8, 0.7);
    // cloth shelf, cutting table, dye tub, sewing bench, pressing table
    shelves(low, -15.6, -0.25, 1.8);
    [0xb5332b, 0xe8e0c8, 0x2f5fa8, 0x3f7d3a, 0xe9c46a, 0x8a5a8a].forEach((c, i) => put(low, box(0.5, 0.2, 0.36, c), -16.2 + (i % 3) * 0.6, (i < 3 ? 0.84 : 1.49), -0.25));
    table(low, -16.5, 2.0, 0.9, 1.7); put(low, box(0.6, 0.03, 1.0, 0xe8e0c8), -16.5, 0.92, 2.1); put(low, box(0.08, 0.03, 0.5, IRON), -16.3, 0.94, 1.5).rotation.y = 0.4;
    tub(low, -14.2, 1.1, 0x7a2a6a);
    table(low, -15.3, 5.05, 1.5, 0.7, 0.7); put(low, cyl(0.08, 0.16, LINEN, 8), -15.0, 0.83, 5.05); put(low, cyl(0.08, 0.16, RED, 8), -15.25, 0.83, 5.1); put(low, box(0.4, 0.05, 0.3, 0x2f5fa8), -15.7, 0.78, 5.05);
    stool(low, -15.3, 4.3);
    table(low, -13.9, 3.0, 1.0, 0.7); put(low, box(0.6, 0.04, 0.45, LINEN), -13.9, 0.92, 3.0); put(low, box(0.2, 0.12, 0.14, IRON), -13.6, 0.98, 3.0);
    // a dressmaker's dummy wearing a red dress
    put(low, cyl(0.04, 1.0, DARK, 6), -16.6, 0.5, 3.7); put(low, cyl(0.42, 0.9, 0xb5332b, 10, 0.2), -16.6, 0.75, 3.7); put(low, cyl(0.2, 0.5, 0xb5332b, 10, 0.24), -16.6, 1.42, 3.7); colL(-16.6, 3.7, 0.6, 0.6);
    counter(low, -11.5, 2.9, 1.7); put(low, box(0.4, 0.05, 0.3, 0xe9d7a6), -11.9, 1.06, 2.9); put(low, box(0.3, 0.12, 0.26, 0x8a5a8a), -11.0, 1.09, 2.9);
    shelves(low, -11.5, -0.25, 1.6);
    api.shelves.dress = slots([0, 1, 2, 3, 4, 5].map(i => [-12.0 + (i % 3) * 0.5, i < 3 ? 1.46 : 0.81, -0.25]), o => box(0.4, 0.14, 0.32, o.color));
    // the back room
    bed(low, -16.4, -3.2); table(low, -12.0, -2.6, 1.2, 0.8); stool(low, -12.0, -1.8); put(low, box(0.3, 0.12, 0.2, 0xc98a3a), -12.0, 0.96, -2.6);
    chest(low, -13.6, -4.0);
    put(low, box(1.6, 0.02, 1.1, 0x8a2f4f), -14.4, 0.06, -2.4).receiveShadow = true;
    bake(low); bake(up);
    W.interiors.push({ box: J.box, groups: [up], top: 7.5 });
  }

  // ================= the smithy: a shop at the front, and a big workshop behind it =================
  {
    const J = JOBS.smith, [x1, z1, x2, z2] = J.box, [low, up] = groups(), ZP = 1.0;      // ZP: the wall between shop and workshop
    const wall = wallKit(low, up, col, BRICK, 0x3a3632), STEEL = 0xc8ccd2, BRASS = 0x9a7a2a, LEATHER = 0x6b4a2b;
    shell(J.box, low, up, tmat('stone', 0x8a8478), tmat('tile', 0xa84a2a), tmat('planks', 0x4a3a2a), 4.8);
    low.add(plane(x2 - x1 - 0.3, z2 - ZP - 0.3, PLANKS, (x1 + x2) / 2, 0.05, (ZP + z2) / 2));
    wall('x', z2, x1, x2, [D(31.9, 1.5), Wn(28.3, 3.0)]); wall('x', z1, x1, x2, [Wn(27.0, 1.1), Wn(32.2, 1.1)], -1);
    wall('z', x1, z1, z2, [Wn(-6.2, 1.3), Wn(-1.4, 1.1), Wn(3.3, 1.1)], -1); wall('z', x2, z1, z2, [D(-0.6, 1.5), Wn(-9.4, 1.2), Wn(3.3, 1.2)], 1);
    wall('x', ZP, x1, x2, [D(31.4, 1.5)]);
    for (const z of [ZP, -5.5]) for (const x of [x1, x2]) { put(low, box(0.36, 1.1, 0.36, BEAM), x, 0.55, z); put(up, box(0.36, 1.9, 0.36, BEAM), x, 2.05, z); }
    doorLeaf(31.9, z2, 1.5, -1); doorLeaf(31.4, ZP, 1.5, -1); doorLeaf(-0.6, x2, 1.5, 1, 'z');
    put(low, box(1.9, 0.25, 0.7, tmat('stone', 0xb9b3a6)), 31.9, 0.125, z2 + 0.5);
    hangSign(up, J.sign, 30.3, 3.0, z2);
    const sword = (g, x, y, z, len = 1.0) => {        // a sword standing on its point
      put(g, box(0.07, len, 0.03, STEEL), x, y, z); put(g, box(0.3, 0.05, 0.06, BRASS), x, y + len / 2, z); put(g, box(0.06, 0.2, 0.05, LEATHER), x, y + len / 2 + 0.12, z);
    };
    const shoe = (g, x, y, z) => { for (const s of [-1, 1]) put(g, box(0.05, 0.22, 0.05, IRON), x + s * 0.09, y, z); put(g, box(0.23, 0.05, 0.05, IRON), x, y + 0.11, z); };
    // the shop window: an awning, and a board outside with wares to tempt people in
    put(up, box(3.6, 0.08, 1.3, tmat('planks', 0x4a3a2a)), 28.3, 2.5, z2 + 0.75).rotation.x = 0.24;
    put(low, box(3.0, 0.07, 0.7, WOOD), 28.3, 1.06, z2 + 0.5);
    for (const sx of [-1.3, 1.3]) put(low, box(0.09, 1.05, 0.09, DARK), 28.3 + sx, 0.52, z2 + 0.78);
    put(low, cyl(0.2, 0.22, 0x2a2a2e, 10, 0.24), 27.2, 1.2, z2 + 0.5); put(low, cyl(0.17, 0.2, STEEL, 8, 0.1), 27.9, 1.2, z2 + 0.5);
    put(low, box(0.9, 0.04, 0.08, STEEL), 28.7, 1.12, z2 + 0.5).rotation.y = 0.3; put(low, box(0.3, 0.1, 0.24, 0x7a5230), 29.5, 1.14, z2 + 0.5);
    for (let i = 0; i < 3; i++) shoe(low, 26.2 + i * 0.3, 1.6, z2 + 0.17);
    colL(28.3, z2 + 0.5, 3.0, 0.7);
    // ---- the front shop: a long counter, shelves of wares, swords on the wall and a suit of armour ----
    counter(low, 28.6, 2.9, 3.2);
    put(low, box(0.4, 0.05, 0.3, 0xe9d7a6), 29.6, 1.06, 2.9); put(low, box(0.3, 0.14, 0.26, 0x7a5230), 28.4, 1.1, 2.9); put(low, box(0.24, 0.04, 0.2, IRON), 28.4, 1.19, 2.9);
    put(low, cyl(0.04, 0.26, BRASS, 6), 27.4, 1.16, 2.9); put(low, box(0.4, 0.03, 0.05, BRASS), 27.4, 1.3, 2.9); for (const s of [-1, 1]) put(low, cyl(0.09, 0.02, BRASS, 8), 27.4 + s * 0.18, 1.2, 2.9);
    shelves(low, 27.7, ZP + 0.38, 2.8);
    [[0x7a5230, 0], [0x7a5230, 0.5], [0x55585e, 1.0], [0x8a5a33, 1.6], [0x2a2a2e, 2.1]].forEach(([c, dx], i) => put(low, i === 4 ? cyl(0.16, 0.2, c, 9, 0.2) : box(0.34, 0.2, 0.3, c), 26.6 + dx, 0.84, ZP + 0.38));
    for (let i = 0; i < 5; i++) shoe(low, 26.6 + i * 0.36, 1.52, ZP + 0.38);
    for (let i = 0; i < 4; i++) put(low, cyl(0.12, 0.2, [STEEL, 0x2a2a2e, BRASS, STEEL][i], 8, 0.08), 28.4 + i * 0.22, 2.14, ZP + 0.38);
    put(low, cyl(0.42, 0.06, 0x8a2f2f, 14), 30.0, 1.7, ZP + 0.2).rotation.x = Math.PI / 2; put(low, cyl(0.12, 0.1, BRASS, 10), 30.0, 1.7, ZP + 0.24).rotation.x = Math.PI / 2;
    put(low, box(0.07, 0.07, 1.5, DARK), x1 + 0.22, 1.25, 4.65);
    for (let i = 0; i < 5; i++) sword(low, x1 + 0.24, 1.2 + (i % 2) * 0.06, 4.05 + i * 0.3, 1.0 + (i % 3) * 0.12);
    put(low, cyl(0.05, 1.3, DARK, 6), 32.7, 0.65, 1.9); put(low, box(0.5, 0.06, 0.5, DARK), 32.7, 0.03, 1.9);                              // the armour stand
    put(low, box(0.56, 0.62, 0.34, STEEL), 32.7, 1.2, 1.9); put(low, box(0.6, 0.1, 0.36, BRASS), 32.7, 0.9, 1.9);
    for (const s of [-1, 1]) put(low, box(0.2, 0.2, 0.3, STEEL), 32.7 + s * 0.38, 1.44, 1.9);
    put(low, cyl(0.2, 0.34, STEEL, 9, 0.17), 32.7, 1.72, 1.9); put(low, box(0.3, 0.05, 0.04, 0x1c1a1a), 32.7, 1.74, 2.09); colL(32.7, 1.9, 0.6, 0.6);
    put(low, cyl(0.34, 0.75, 0x7a5230, 10, 0.38), 30.5, 0.375, 5.0); put(low, cyl(0.4, 0.06, IRON, 10), 30.5, 0.5, 5.0);                // a barrel of spades and forks
    for (let i = 0; i < 4; i++) { put(low, cyl(0.03, 1.3, WOOD, 5), 30.38 + (i % 2) * 0.24, 1.1, 4.9 + (i > 1 ? 0.22 : 0)); put(low, box(0.2, 0.26, 0.03, IRON), 30.38 + (i % 2) * 0.24, 1.84, 4.9 + (i > 1 ? 0.22 : 0)); }
    colL(30.5, 5.0, 0.75, 0.75);
    put(low, box(2.6, 0.02, 1.2, 0x7a2e2e), 28.6, 0.065, 4.2).receiveShadow = true;
    // ---- the workshop. The great forge stands on the north wall, under a brick hood and the chimney ----
    const FX = 29.6, FZ = -11.0;
    low.add(plane(5.2, 4.2, mat(0x6a655c), FX, 0.05, -9.2));                                    // a floor black with ash
    put(low, box(2.8, 0.86, 1.7, BRICK), FX, 0.43, FZ); put(low, box(3.0, 0.1, 1.86, tmat('stone', 0xb9b3a6)), FX, 0.91, FZ);
    put(low, box(2.8, 1.0, 0.2, BRICK), FX, 1.46, FZ - 0.75);
    for (const sx of [-1.35, 1.35]) put(low, box(0.1, 1.0, 0.1, IRON), FX + sx, 1.46, FZ + 0.8);
    colL(FX, FZ, 2.9, 1.8);
    const coals = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 1.0), new THREE.MeshBasicMaterial({ color: 0x3a2a22 })); coals.position.set(FX, 1.0, FZ + 0.1); scene.add(coals);
    api.coals = coals; api.forgeFire = fire(FX, 1.05, FZ + 0.1, 1.35);
    api.forgeLight = new THREE.PointLight(0xff8a3c, 0, 12, 1.6); api.forgeLight.position.set(FX, 2.0, FZ + 1.8); scene.add(api.forgeLight);
    put(up, box(3.0, 1.2, 1.9, BRICK), FX, 2.56, FZ); put(up, box(1.1, 6.6, 1.1, BRICK), FX, 6.3, FZ - 0.2); put(up, box(1.3, 0.14, 1.3, tmat('stone', 0xd8d2c0)), FX, 9.65, FZ - 0.2);
    for (const [dx, dz, r] of [[0.9, 0.5, 0.2], [1.15, 0.3, -0.5]]) put(low, box(0.06, 0.05, 0.9, IRON), FX + dx, 0.99, FZ + dz).rotation.y = r;   // tongs and a poker
    // the great bellows, worked with a pole. Its top board moves, so it is not baked.
    put(low, box(1.0, 0.7, 1.3, DARK), 27.5, 0.35, FZ); put(low, box(0.9, 0.3, 1.3, LEATHER), 27.5, 0.86, FZ); put(low, box(0.6, 0.12, 0.14, IRON), 28.05, 0.95, FZ);
    for (const sz of [-0.55, 0.55]) put(low, box(0.1, 2.3, 0.1, DARK), 27.5, 1.15, FZ + sz);
    colL(27.5, FZ, 1.0, 1.3);
    const bel = new THREE.Group(); bel.position.set(27.5, 1.04, FZ - 0.6); scene.add(bel); api.bellows = bel;
    put(bel, box(0.9, 0.07, 1.3, WOOD), 0, 0.14, 0.65); put(bel, box(0.84, 0.22, 1.2, LEATHER), 0, 0.02, 0.62); put(bel, box(0.07, 0.07, 1.5, WOOD), 0, 0.5, 1.5).rotation.x = -0.25;
    // the coal bin, sacks of charcoal and a shovel
    put(low, box(1.6, 0.75, 1.2, tmat('planks', 0x6a4a32)), 32.4, 0.375, -11.2); put(low, box(1.44, 0.1, 1.04, 0x1c1a1a), 32.4, 0.76, -11.2); colL(32.4, -11.2, 1.6, 1.2);
    for (let i = 0; i < 6; i++) put(low, box(0.22, 0.16, 0.2, 0x242020), 31.9 + (i % 3) * 0.45, 0.86, -11.4 + (i > 2 ? 0.4 : 0)).rotation.y = i;
    for (const [sx, sz] of [[32.85, -10.2], [32.8, -9.6]]) { put(low, box(0.5, 0.7, 0.45, 0x8a7a5a), sx, 0.35, sz).rotation.y = sz; put(low, box(0.3, 0.12, 0.3, 0x7a6a4a), sx, 0.76, sz); }
    colL(32.85, -9.9, 0.6, 1.1);
    put(low, cyl(0.03, 1.4, WOOD, 5), 31.35, 0.75, -11.6).rotation.x = 0.2; put(low, box(0.26, 0.3, 0.04, IRON), 31.35, 0.16, -11.46);
    // two anvils on oak stumps, one for the master and one for the journeyman
    const anvil = (x, z) => {
      put(low, cyl(0.42, 0.62, 0x7a5230, 10, 0.38), x, 0.31, z); put(low, cyl(0.44, 0.06, IRON, 10), x, 0.52, z);
      put(low, box(0.4, 0.12, 0.26, IRON), x, 0.68, z); put(low, box(0.26, 0.1, 0.2, IRON), x, 0.78, z); put(low, box(0.78, 0.16, 0.32, IRON), x, 0.9, z);
      put(low, box(0.3, 0.1, 0.2, IRON), x + 0.5, 0.91, z); put(low, box(0.14, 0.07, 0.12, IRON), x + 0.7, 0.92, z);
      const ham = new THREE.Group(); put(ham, box(0.05, 0.05, 0.42, WOOD), 0, 0, 0); put(ham, box(0.14, 0.12, 0.16, IRON), 0, 0, 0.2); put(low, ham, x - 0.5, 0.2, z + 0.5).rotation.set(0.9, 0.6, 0);
      colL(x, z, 0.8, 0.8);
    };
    anvil(29.6, -7.4); anvil(32.0, -6.7);
    tub(low, 27.5, -7.6, 0x3a5a6a, 0.5); put(low, box(0.05, 0.9, 0.05, IRON), 27.9, 0.75, -7.25).rotation.z = -0.3;
    // the grindstone: a big wheel in an oak frame, with a water trough under it
    for (const sz of [-0.42, 0.42]) { put(low, box(0.9, 0.12, 0.12, DARK), 32.5, 1.0, -3.6 + sz); for (const sx of [-0.4, 0.4]) put(low, box(0.12, 1.0, 0.12, DARK), 32.5 + sx, 0.5, -3.6 + sz); }
    put(low, cyl(0.62, 0.2, STONE, 16), 32.5, 1.02, -3.6).rotation.x = Math.PI / 2; put(low, cyl(0.05, 1.1, IRON, 6), 32.5, 1.02, -3.6).rotation.x = Math.PI / 2;
    put(low, box(0.3, 0.05, 0.05, IRON), 32.5, 1.02, -4.2); put(low, box(0.05, 0.3, 0.05, IRON), 32.36, 0.9, -4.2);
    put(low, box(0.7, 0.3, 0.5, 0x7a5230), 32.5, 0.15, -3.6); put(low, box(0.6, 0.03, 0.4, 0x3a5a6a), 32.5, 0.31, -3.6);
    colL(32.5, -3.6, 1.0, 1.1);
    // the workbench under the west window, with a vice, and tools hanging on the wall
    table(low, 26.5, -3.4, 0.9, 3.0);
    put(low, box(0.22, 0.26, 0.3, IRON), 26.75, 1.03, -2.3); put(low, box(0.05, 0.05, 0.4, IRON), 26.75, 1.1, -2.1);
    put(low, cyl(0.2, 0.3, STEEL, 9, 0.16), 26.4, 1.05, -3.0); put(low, box(0.07, 0.03, 1.1, STEEL), 26.6, 0.92, -4.1).rotation.y = 0.15; put(low, box(0.3, 0.05, 0.06, BRASS), 26.52, 0.93, -3.6);
    put(low, box(0.4, 0.04, 0.3, 0xe9d7a6), 26.4, 0.92, -4.6); put(low, box(0.3, 0.1, 0.24, 0x7a5230), 26.6, 0.95, -1.5);
    put(low, box(0.06, 0.9, 2.8, DARK), x1 + 0.2, 1.75, -3.4);
    for (let i = 0; i < 8; i++) { const h = 0.34 + (i % 3) * 0.14; put(low, box(0.05, h, 0.05, i % 2 ? WOOD : IRON), x1 + 0.26, 2.1 - h / 2, -4.6 + i * 0.34); put(low, box(0.06, 0.12, i % 2 ? 0.2 : 0.1, IRON), x1 + 0.26, 2.08 - h, -4.6 + i * 0.34); }
    chest(low, 26.4, -5.7, 0.55, 0.9);
    // a cartwheel waiting for its iron tyre, horseshoes on the wall, a water barrel, and long tools by the door
    const wh = new THREE.Group(); put(wh, cyl(0.7, 0.08, IRON, 16), 0, 0, 0); put(wh, cyl(0.62, 0.1, WOOD, 16), 0, 0, 0); put(wh, cyl(0.12, 0.2, DARK, 8), 0, 0, 0);
    wh.rotation.set(0, 0, Math.PI / 2 - 0.22); put(low, wh, x1 + 0.4, 0.72, -8.9); colL(x1 + 0.35, -8.9, 0.4, 1.4);
    put(low, box(0.07, 0.07, 2.6, DARK), x2 - 0.22, 1.75, -6.6); for (let i = 0; i < 7; i++) { const m = new THREE.Group(); shoe(m, 0, 0, 0); m.rotation.y = Math.PI / 2; put(low, m, x2 - 0.25, 1.6, -7.7 + i * 0.36); }
    barrel(low, 32.8, -2.2);
    for (let i = 0; i < 3; i++) put(low, cyl(0.03, 2.1, WOOD, 5), 32.6 + i * 0.2, 1.05, 0.6).rotation.x = -0.12;
    for (let i = 0; i < 3; i++) put(low, box(0.16, 0.3, 0.03, STEEL), 32.6 + i * 0.2, 2.2, 0.47);
    // the iron rack and the order shelf, on the wall behind the shop
    for (const s of [-1, 1]) put(low, box(0.1, 1.5, 0.4, DARK), 26.9 + s * 0.7, 0.75, ZP - 0.38);
    for (const y of [0.5, 1.0]) put(low, box(1.5, 0.07, 0.4, DARK), 26.9, y, ZP - 0.38);
    for (let i = 0; i < 6; i++) put(low, box(1.2, 0.07, 0.07, i % 2 ? 0x6a6e76 : IRON), 26.9, (i > 2 ? 0.58 : 1.08), ZP - 0.5 + (i % 3) * 0.12);
    colL(26.9, ZP - 0.38, 1.5, 0.4);
    shelves(low, 29.2, ZP - 0.38, 1.8);
    api.shelves.smith = slots([0, 1, 2, 3, 4, 5].map(i => [28.75 + (i % 3) * 0.45, i < 3 ? 1.44 : 0.79, ZP - 0.38]), o => box(0.34, 0.1, 0.3, o.color));
    bake(low); bake(up);
    W.interiors.push({ box: J.box, groups: [up], top: 7.6 });
  }

  // ================= the blacksmith's house: a kitchen downstairs, and one big bedroom for the whole family upstairs =================
  {
    const J = JOBS.smith, H = J.home, [x1, z1, x2, z2] = H, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1, [hx, hz] = J.P.hearth;
    const low = new THREE.Group(), mid = new THREE.Group(), top = new THREE.Group(); scene.add(low, mid, top);
    const midUp = new THREE.Group(), topUp = new THREE.Group(); midUp.position.y = topUp.position.y = 3.0; mid.add(midUp); top.add(topUp);
    const PL = tmat('plaster', 0xeedfc0), SH = 0x2f3e6b;
    const wall = wallKit(low, mid, col, PL, SH), wall2 = wallKit(midUp, topUp, null, PL, SH);
    low.add(plane(w, d, PLANKS, cx, 0.04, cz));
    for (const x of [x1, x2]) for (const z of [z1, z2]) { put(low, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(mid, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z); put(midUp, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(topUp, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z); }
    wall('x', z2, x1, x2, [D(36.0, 1.3), Wn(38.3, 1.4)], 1); wall('x', z1, x1, x2, [Wn(36.2, 1.0)], -1);
    wall('z', x1, z1, z2, [Wn(-6.6, 1.0)], -1); wall('z', x2, z1, z2, [Wn(-9.3, 1.2)], 1);
    doorLeaf(36.0, z2, 1.3, -1); col(35.35, z2 - 0.15, 36.65, z2 + 0.15, 1);
    put(low, box(1.7, 0.25, 0.7, tmat('stone', 0xb9b3a6)), 36.0, 0.125, z2 + 0.5);
    // outside: a bench under the window, and flowers by the door
    put(low, box(1.6, 0.08, 0.36, WOOD), 38.3, 0.45, z2 + 0.4); for (const sx of [-0.65, 0.65]) put(low, box(0.08, 0.45, 0.3, DARK), 38.3 + sx, 0.22, z2 + 0.4); colL(38.3, z2 + 0.4, 1.6, 0.4);
    put(low, box(0.5, 0.3, 0.4, 0x8a4a2f), 34.9, 0.15, z2 + 0.4); [0xd0342c, 0xf2c94c, 0xf4efe2].forEach((c, i) => put(low, box(0.12, 0.2, 0.12, c), 34.75 + i * 0.15, 0.4, z2 + 0.4));
    // ---- the kitchen ----
    api.homeFire = hearth(low, hx - 0.1, z1 + 0.5, BRICK);
    put(low, box(0.5, 0.3, 0.4, 0x6b4a2b), 36.5, 0.15, z1 + 0.5); for (let i = 0; i < 4; i++) put(low, box(0.2, 0.1, 0.14, 0x2a1c12), 36.4 + (i % 2) * 0.22, 0.35 + (i > 1 ? 0.08 : 0), z1 + 0.5).rotation.y = i;
    const [tx, tz] = J.P.table;
    table(low, tx, tz, 1.6, 0.9, 0.85, WOOD, 0, 0);
    for (const sz of [-0.8, 0.8]) { put(low, box(1.5, 0.08, 0.3, WOOD), tx, 0.46, tz + sz); for (const sx of [-0.6, 0.6]) put(low, box(0.08, 0.46, 0.26, DARK), tx + sx, 0.23, tz + sz); }
    put(low, cyl(0.2, 0.03, 0xb8bcc2, 10), tx + 0.4, 0.92, tz); put(low, cyl(0.07, 0.2, 0x8a4a2f, 8, 0.05), tx - 0.5, 1.0, tz + 0.15); put(low, box(0.34, 0.14, 0.2, 0xc98a3a), tx - 0.1, 0.97, tz - 0.1);
    for (const dx of [-0.2, 0.6]) put(low, cyl(0.08, 0.05, 0x8a5a33, 8, 0.1), tx + dx, 0.93, tz + 0.28);
    put(low, box(2.0, 0.02, 2.6, 0x8a2f2f), tx, 0.06, tz).receiveShadow = true;
    for (const y of [0.6, 1.2, 1.8]) put(low, box(0.4, 0.06, 1.6, DARK), x2 - 0.38, y, -11.3);                                    // the pantry
    put(low, cyl(0.14, 0.24, 0xb07a4a, 8), x2 - 0.38, 0.75, -11.7); put(low, cyl(0.12, 0.2, 0x8a8f96, 8), x2 - 0.38, 1.33, -11.0); put(low, box(0.2, 0.16, 0.3, 0xe9c46a), x2 - 0.38, 0.71, -10.9);
    put(low, cyl(0.13, 0.2, 0x8a4a2f, 8), x2 - 0.38, 1.33, -11.7); put(low, box(0.24, 0.2, 0.24, 0x8fbf6a), x2 - 0.38, 1.93, -11.3);
    colL(x2 - 0.38, -11.3, 0.4, 1.6, 0);
    barrel(low, x2 - 0.6, -6.1, 0); put(low, cyl(0.18, 0.28, WOOD, 8, 0.22), x2 - 1.2, 0.14, -5.95);
    put(low, box(0.5, 1.5, 1.1, WOOD), x2 - 0.42, 0.75, -7.4 + 0.1); put(low, box(0.54, 0.06, 1.14, DARK), x2 - 0.42, 1.52, -7.3); colL(x2 - 0.42, -7.3, 0.5, 1.1, 0);          // a cupboard
    for (const dz of [-0.3, 0, 0.3]) put(low, cyl(0.14, 0.03, 0xb8bcc2, 10), x2 - 0.5, 1.72, -7.3 + dz).rotation.z = Math.PI / 2;
    put(low, box(1.6, 0.05, 0.05, DARK), 36.3, 1.95, z1 + 0.25);                                                                 // herbs hang to dry
    [[0x6f9f4a, 0.4], [0xf4efe2, 0.3], [0x9a4a3a, 0.5], [0x6f9f4a, 0.35]].forEach(([c, h], i) => put(low, box(0.14, h, 0.1, c), 35.7 + i * 0.4, 1.92 - h / 2, z1 + 0.25));
    put(low, box(0.5, 0.26, 0.16, WOOD), 36.6, 0.22, -6.4); put(low, box(0.18, 0.24, 0.16, WOOD), 36.82, 0.4, -6.4); for (const s of [-0.18, 0.18]) put(low, box(0.07, 0.16, 0.18, DARK), 36.6 + s, 0.06, -6.4);   // a toy horse
    // the stairs up the west wall
    const SX = x1 + 0.72;
    for (let i = 0; i < 10; i++) put(low, box(1.14, 0.12, 0.47, WOOD), SX, (i + 1) * UP_Y / 10 - 0.06, -8.0 - i * 0.45 - 0.22);
    put(low, box(0.1, 0.24, 5.5, DARK), SX + 0.6, 1.6, -10.25).rotation.x = -Math.atan2(UP_Y, 4.5);
    put(low, box(0.14, 3.0, 0.14, DARK), SX + 0.6, 1.5, -12.5); put(low, box(0.14, 1.0, 0.14, DARK), SX + 0.6, 0.5, -8.0);
    col(x1 + 0.15, z1 + 0.15, SX + 0.62, -8.0, 0);
    // the upstairs floor, with a hole for the stairs
    const HX = SX + 0.68;
    put(mid, box(x2 - HX, 0.15, d, PLANKS), (HX + x2) / 2, 3.075, cz); put(mid, box(HX - x1, 0.15, 1.7, PLANKS), (x1 + HX) / 2, 3.075, z1 + 0.85); put(mid, box(HX - x1, 0.15, 2.5, PLANKS), (x1 + HX) / 2, 3.075, z2 - 1.25);
    col(x1 + 0.15, -12.5, HX, -7.9, 1);
    put(mid, box(0.08, 0.08, 4.6, DARK), HX, UP_Y + 0.9, -10.2); for (let i = 0; i < 6; i++) put(mid, box(0.07, 0.9, 0.07, DARK), HX, UP_Y + 0.45, -12.5 + i * 0.92);
    put(mid, box(HX - x1 - 0.2, 0.08, 0.08, DARK), (x1 + HX) / 2 + 0.1, UP_Y + 0.9, -7.9); put(mid, box(0.07, 0.9, 0.07, DARK), x1 + 0.25, UP_Y + 0.45, -7.9);
    // ---- upstairs: one big open bedroom under the roof ----
    wall2('x', z2, x1, x2, [Wn(cx, 1.4)], 1); wall2('x', z1, x1, x2, [Wn(36.0, 1.0)], -1);
    wall2('z', x1, z1, z2, [Wn(-9.6, 1.0)], -1); wall2('z', x2, z1, z2, [Wn(-8.0, 1.1)], 1);
    put(mid, box(1.1, 3.0, 0.75, BRICK), hx - 0.1, 4.6, z1 + 0.5); colL(hx - 0.1, z1 + 0.5, 1.1, 0.75, 1);
    bed(mid, 38.3, -6.7, UP_Y, 1, 0x8a2f2f, 2.1, 1);                                                                             // the big bed for mother and father
    kidBed(mid, 39.0, -12.0, UP_Y, 0x2f5fa8); kidBed(mid, 39.0, -9.9, UP_Y, 0xd9a441);
    chest(mid, 38.3, -8.25, 1.2, 0.5, UP_Y, 1);
    table(mid, 35.0, -6.3, 0.7, 0.9, 0.8, WOOD, UP_Y, 1); put(mid, cyl(0.2, 0.1, LINEN, 10, 0.14), 35.0, UP_Y + 0.9, -6.1); put(mid, cyl(0.1, 0.2, 0x8a4a2f, 8, 0.07), 35.0, UP_Y + 0.95, -6.6);
    put(mid, box(1.7, 0.02, 2.4, 0x2f5a3a), 37.3, UP_Y + 0.02, -10.6);
    for (const [c, dx, dz] of [[0xb5332b, 0, 0], [0x2f5fa8, 0.2, 0.1], [0xe9c46a, 0.08, 0.05]]) put(mid, box(0.16, 0.16, 0.16, c), 37.9 + dx, UP_Y + 0.08 + (c === 0xe9c46a ? 0.16 : 0), -11.0 + dz);   // building blocks
    put(mid, box(0.07, 0.07, 1.6, DARK), x2 - 0.22, UP_Y + 1.6, -13.2 + 2.2); for (const [c, dz] of [[0x6e5a48, -0.5], [0x4a6a8a, 0], [0x8a3a2a, 0.5]]) put(mid, box(0.06, 0.7, 0.36, c), x2 - 0.26, UP_Y + 1.25, -11.0 + dz + 0.05);
    // the roof and the chimney
    const rg = new THREE.Group(); rg.position.set(cx, 0, cz); top.add(rg);
    roofSlabs(rg, w + 0.7, d + 1, 4.3, 6.0, tmat('tile', 0xb5532f), 0.2, 0.45, BEAM);
    put(top, prism(w + 0.3, 4.0, 0.3, tmat('planks', 0x6a4a32)), cx, 6.0, z2 + 0.2); put(top, box(w + 0.6, 0.26, 0.6, BEAM), cx, 6.02, z2 + 0.2); put(top, prism(w + 0.3, 4.0, 0.3, PL), cx, 6.0, z1);
    put(top, box(0.7, 0.9, 0.1, SH), cx, 7.3, z2 + 0.4);
    put(top, box(0.9, 4.8, 0.9, BRICK), hx - 0.1, 8.4, z1 + 0.55); put(top, box(1.1, 0.14, 1.1, tmat('stone', 0xd8d2c0)), hx - 0.1, 10.85, z1 + 0.55);
    bake(low); bake(mid); bake(top);
    api.homeMid = mid;
    W.interiors.push({ box: H, groups: [mid, top], top: 10 });
  }

  // ================= the stable: a thatched barn with four stalls, and a yard in front =================
  {
    const J = JOBS.stable, [x1, z1, x2, z2] = J.box, [low, up] = groups(), PL = tmat('planks', 0x8a6a45);
    const wall = wallKit(low, up, col, PL, 0x5e3d22), yard = new THREE.Group(); scene.add(yard);
    const dirt = mat(0x9b7a4f), straw = mat(0xb89a5a);
    low.add(plane(13, 6.5, straw, 18.5, 0.04, -16.25));
    yard.add(plane(13, 5.6, dirt, 18.5, 0.016, -10.2), plane(1.0, 2.4, dirt, 11.6, 0.016, -9.4), plane(2.2, 1.4, dirt, 10.3, 0.016, -10.6));
    wall('x', z1, x1, x2, [Wn(22.6, 1.1)], -1); wall('z', x1, z1, z2, [Wn(-16.2, 1.2)], -1); wall('z', x2, z1, z2, [Wn(-16.2, 1.2)], 1);
    for (const x of [x1, 16.5, 20.95, x2]) { put(low, box(0.3, 1.1, 0.3, BEAM), x, 0.55, z2); put(up, box(0.3, 1.9, 0.3, BEAM), x, 2.05, z2); }
    for (const x of [x1, x2]) { put(low, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z1); put(up, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z1); }
    put(up, box(13.3, 0.3, 0.3, BEAM), 18.5, 2.9, z2);
    put(up, gable(14.2, 8.2, 3.6, tmat('thatch', 0xb09a62)), 18.5, 3.0, -16.25);
    // the stalls
    for (let i = 0; i < 4; i++) {
      const px = 14.35 + i * 2.2;
      put(low, box(0.12, 1.3, 3.5, WOOD), px, 0.65, -17.6); put(low, box(0.2, 1.5, 0.2, DARK), px, 0.75, -15.85); col(px - 0.1, -19.35, px + 0.1, -15.8);
      put(low, box(1.6, 0.12, 0.9, 0xdcc36a), px - 1.1, 0.1, -18.7); put(low, box(0.9, 0.5, 0.4, WOOD), px - 1.1, 0.6, -19.1);
      api.horseSpots.push([px - 1.1, -17.3]);
    }
    // the keeper's corner
    bed(low, 24.1, -18.3, 0, undefined, 0x5a7a3a); table(low, 22.4, -15.0, 1.1, 0.8); stool(low, 22.4, -14.2); put(low, box(0.3, 0.12, 0.2, 0xc98a3a), 22.4, 0.96, -15.0);
    chest(low, 24.3, -13.9, 0.55, 0.9);
    for (let i = 0; i < 3; i++) put(low, box(0.07, 1.6, 0.07, WOOD), 21.3, 0.9, -19.2 + i * 0.12).rotation.z = 0.12 * (i - 1);     // pitchfork, rake and broom
    // the yard
    fence(yard, x1, -7.4, x2, -7.4); fence(yard, x2, -13, x2, -7.4); fence(yard, x1, -13, x1, -10.5); fence(yard, x1, -8.3, x1, -7.4);
    put(yard, box(0.1, 2.3, 0.1, DARK), x1, 1.15, -8.3); put(yard, box(0.1, 2.3, 0.1, DARK), x1, 1.15, -10.5); put(yard, box(0.12, 0.12, 2.3, DARK), x1, 2.3, -9.4);
    const sm = new THREE.MeshBasicMaterial({ map: textTex(J.sign, '#e9d7a6', '#4a2f1b', 256, 96, 'bold 46px Georgia') });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.56), sm); m.rotation.y = -s * Math.PI / 2; put(yard, m, x1 - s * 0.05, 1.9, -9.4); }
    put(yard, box(0.06, 0.6, 1.54, 0x3a2a1c), x1, 1.9, -9.4);
    table(yard, 15.4, -10.8, 1.6, 0.7); put(yard, box(0.4, 0.05, 0.3, 0xe9d7a6), 15.1, 0.92, -10.8); put(yard, box(0.36, 0.2, 0.2, 0x5e3d22), 15.9, 1.0, -10.8);
    put(yard, box(1.6, 0.7, 0.5, WOOD), 18.2, 0.45, -7.9); put(yard, box(1.5, 0.2, 0.4, 0xdcc36a), 18.2, 0.84, -7.9); colL(18.2, -7.9, 1.6, 0.5);
    put(yard, box(1.9, 0.5, 0.6, 0x7a5230), 20.8, 0.25, -7.9); colL(20.8, -7.9, 1.9, 0.6);
    api.trough = put(scene, box(1.7, 0.04, 0.44, 0x4aa3d9), 20.8, 0.5, -7.9);
    { const [wx, wz] = J.P.well, well = new THREE.Group(); well.position.set(wx, 0, wz); yard.add(well);
      put(well, cyl(0.8, 0.8, BRICK, 12), 0, 0.4, 0); put(well, cyl(0.87, 0.1, STONE, 12), 0, 0.82, 0); put(well, cyl(0.62, 0.06, 0x1a2f3a, 12), 0, 0.86, 0);
      for (const s of [-1, 1]) put(well, box(0.12, 2.2, 0.12, DARK), s * 0.8, 1.1, 0);
      put(well, cyl(0.08, 1.7, WOOD, 6), 0, 1.85, 0).rotation.z = Math.PI / 2; put(well, gable(2.2, 1.6, 0.6, 0x8a4a2f), 0, 2.2, 0);
      colL(wx, wz, 1.6, 1.6); }
    put(yard, cyl(0.34, 0.5, 0x7a5230, 9), 18.8, 0.25, -11.6); put(yard, box(0.5, 0.16, 0.24, IRON), 18.8, 0.58, -11.6); colL(18.8, -11.6, 0.6, 0.6);
    for (const s of [-1, 1]) put(yard, box(0.14, 1.2, 0.14, DARK), 21.6 + s * 0.8, 0.6, -11.9);
    put(yard, box(1.9, 0.12, 0.12, WOOD), 21.6, 1.15, -11.9); col(20.7, -12.0, 22.5, -11.8);
    for (let i = 0; i < 5; i++) put(yard, box(0.9, 0.5, 0.6, i % 2 ? 0xdcc36a : 0xd0b558), 23.5 + (i % 2) * 0.95 - (i > 3 ? 0.45 : 0), 0.25 + (i > 3 ? 0.5 : 0), -12.3 + (i > 1 && i < 4 ? 0.65 : 0));
    colL(23.95, -12.0, 1.9, 1.3);
    // a pen with sheep, a cow and a goose, east of the yard
    fence(yard, 26.5, -20, 32.5, -20); fence(yard, 26.5, -15, 32.5, -15); fence(yard, 26.5, -20, 26.5, -15); fence(yard, 32.5, -20, 32.5, -15);
    yard.add(plane(6, 5, mat(0x7fae52), 29.5, 0.014, -17.5));
    put(yard, box(1.4, 0.4, 0.5, 0x7a5230), 31.6, 0.2, -19.3);
    api.pets = [['cow', 28.2, -18.4, 0.6], ['sheep', 30.4, -16.6, 2.2], ['sheep', 31.2, -18.2, -1], ['goose', 28.6, -16.2, 1.5]].map(([k, x, z, r]) => {
      const a = animal(k); a.position.set(x, 0, z); a.rotation.y = r; a.userData.r = r; scene.add(a); return a;
    });
    bake(low); bake(up); bake(yard);
    W.interiors.push({ box: J.box, groups: [up], top: 6.2 });
  }

  // ================= the Swan inn: bar and tables downstairs, bedrooms upstairs =================
  {
    const J = JOBS.inn, [x1, z1, x2, z2] = J.box, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
    const low = new THREE.Group(), mid = new THREE.Group(), top = new THREE.Group(); scene.add(low, mid, top);
    const midUp = new THREE.Group(), topUp = new THREE.Group(); midUp.position.y = topUp.position.y = 3.0; mid.add(midUp); top.add(topUp);
    const wall = wallKit(low, mid, col, BRICK, 0x2f5a3a), wall2 = wallKit(midUp, topUp, null, tmat('plaster', 0xf0e4c8), 0x2f5a3a);
    low.add(plane(w, d, PLANKS, cx, 0.04, cz));
    for (const x of [x1, x2]) for (const z of [z1, z2]) { put(low, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(mid, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z); put(midUp, box(0.4, 1.1, 0.4, BEAM), x, 0.55, z); put(topUp, box(0.4, 1.9, 0.4, BEAM), x, 2.05, z); }
    // downstairs walls
    wall('x', z2, x1, x2, [D(21, 1.5), Wn(14.6, 2.2), Wn(17.9, 2.2)]); wall('x', z1, x1, x2, [Wn(19.6, 1.1), Wn(22.6, 1.0)], -1);
    wall('z', x1, z1, z2, [Wn(4.0, 1.2)], -1); wall('z', x2, z1, z2, [Wn(3.6, 1.3), Wn(-2.8, 1.0)], 1);
    doorLeaf(21, z2, 1.5, -1); col(20.25, z2 - 0.15, 21.75, z2 + 0.15, 1);
    put(low, box(1.9, 0.25, 0.7, tmat('stone', 0xb9b3a6)), 21, 0.125, z2 + 0.5);
    hangSign(mid, J.sign, 19.6, 3.3, z2);
    // the bar, with cider barrels behind it
    counter(low, 21.2, 2.2, 2.4, 0);
    for (const [bx, c] of [[20.5, 0x8a4a2f], [21.0, 0xb8bcc2], [21.9, 0x8a4a2f]]) put(low, cyl(0.07, 0.16, c, 8), bx, 1.11, 2.2);
    for (const bz of [0.0, 1.0]) {
      const cask = cyl(0.45, 0.95, 0x7a5230, 12); cask.rotation.z = Math.PI / 2; put(low, cask, 23.3, 0.85, bz);
      for (const s of [-0.3, 0.3]) { const hoop = cyl(0.47, 0.06, IRON, 12); hoop.rotation.z = Math.PI / 2; put(low, hoop, 23.3 + s, 0.85, bz); }
      put(low, box(0.14, 0.06, 0.06, 0xd9a441), 22.78, 0.7, bz);
    }
    put(low, box(1.0, 0.4, 1.9, DARK), 23.3, 0.2, 0.5); colL(23.3, 0.5, 1.0, 1.9, 0);
    table(low, 19.5, 0.1, 1.4, 0.55, 0.85, WOOD, 0, 0);                                   // sideboard for trays
    api.shelves.inn = slots([0, 1, 2].map(i => [19.05 + i * 0.45, 0.96, 0.1]), o => { const t = cyl(0.17, 0.05, 0x8a5a33, 10); put(t, cyl(0.07, 0.14, o.color, 8), 0, 0.1, 0); return t; });
    // the kitchen corner: fire, chopping table, the innkeeper's own little table and the cellar chest
    api.innFire = hearth(low, 16.2, -3.5, BRICK);
    table(low, 19.6, -3.4, 1.5, 0.8, 0.85, WOOD, 0, 0); put(low, box(0.4, 0.14, 0.24, 0xc98a3a), 19.3, 0.97, -3.4); put(low, box(0.26, 0.16, 0.2, 0xe9c46a), 19.9, 0.98, -3.4); put(low, box(0.05, 0.02, 0.4, 0xcfd3d8), 19.6, 0.92, -3.2);
    table(low, 22.9, -3.1, 1.0, 0.8, 0.85, WOOD, 0, 0); put(low, cyl(0.2, 0.03, 0xb8bcc2, 10), 22.9, 0.92, -3.1);
    chest(low, 23.4, -1.3, 0.55, 0.9, 0, 0);
    for (const bx of [13.9, 14.7]) barrel(low, bx, -3.4, 0);
    // two long tables with benches, and candles
    for (const tx of [15.2, 18.0]) {
      table(low, tx, 2.8, 1.5, 0.8, 0.85, WOOD, 0, 0);
      for (const sz of [-0.85, 0.85]) { put(low, box(1.5, 0.08, 0.3, WOOD), tx, 0.46, 2.8 + sz); for (const sx of [-0.6, 0.6]) put(low, box(0.08, 0.46, 0.26, DARK), tx + sx, 0.23, 2.8 + sz); colL(tx, 2.8 + sz, 1.5, 0.3, 0); }
      put(low, cyl(0.04, 0.2, LINEN, 6), tx + 0.5, 1.0, 2.8); put(low, cyl(0.09, 0.03, 0xb8bcc2, 8), tx + 0.5, 0.91, 2.8);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), new THREE.MeshBasicMaterial({ color: 0xffc94a })); put(low, fl, tx + 0.5, 1.16, 2.8);
    }
    put(low, box(2.4, 0.02, 1.5, 0x8a2f2f), 17.0, 0.06, 0.2).receiveShadow = true;
    // the stairs up the west wall
    for (let i = 0; i < 10; i++) put(low, box(1.25, 0.12, 0.47, WOOD), 12.8, (i + 1) * UP_Y / 10 - 0.06, 2.0 - i * 0.45 - 0.22);
    put(low, box(0.1, 0.24, 5.5, DARK), 13.42, 1.6, -0.25).rotation.x = -Math.atan2(UP_Y, 4.5);
    put(low, box(0.14, 3.0, 0.14, DARK), 13.42, 1.5, -2.5); put(low, box(0.14, 1.0, 0.14, DARK), 13.42, 0.5, 2.0);
    col(12.15, -3.85, 13.45, 2.0, 0);
    // the upstairs floor, with a hole for the stairs
    put(mid, box(10.4, 0.15, d, PLANKS), 18.8, 3.075, cz); put(mid, box(1.6, 0.15, 1.5, PLANKS), 12.8, 3.075, -3.25); put(mid, box(1.6, 0.15, 3.5, PLANKS), 12.8, 3.075, 3.85);
    col(12.15, -2.5, 13.6, 2.1, 1);
    put(mid, box(0.08, 0.08, 4.6, DARK), 13.6, UP_Y + 0.9, -0.2); for (let i = 0; i < 6; i++) put(mid, box(0.07, 0.9, 0.07, DARK), 13.6, UP_Y + 0.45, -2.5 + i * 0.92);
    put(mid, box(1.5, 0.08, 0.08, DARK), 12.85, UP_Y + 0.9, 2.1); put(mid, box(0.07, 0.9, 0.07, DARK), 12.2, UP_Y + 0.45, 2.1);
    // upstairs walls, bedrooms and the chimney
    wall2('x', z2, x1, x2, [Wn(15, 1.3), Wn(18.6, 1.3), Wn(22, 1.3)], 1); wall2('x', z1, x1, x2, [Wn(19.2, 1.1)], -1);
    wall2('z', x1, z1, z2, [Wn(3.8, 1.1)], -1); wall2('z', x2, z1, z2, [Wn(3.0, 1.1), Wn(-2.6, 1.0)], 1);
    put(mid, box(1.1, 3.0, 0.75, BRICK), 16.2, 4.6, -3.5); colL(16.2, -3.5, 1.1, 0.75, 1);
    bed(mid, 15.0, 4.35, UP_Y, 1, 0x2f5fa8); bed(mid, 18.6, 4.35, UP_Y, 1, 0x3f7d3a); bed(mid, 22.9, -2.9, UP_Y, 1, 0x8a2f2f);
    put(mid, box(0.1, 1.3, 2.85, WOOD), 16.8, UP_Y + 0.65, 4.05); col(16.72, 2.6, 16.88, 5.45, 1);
    put(mid, box(0.1, 1.3, 2.85, WOOD), 20.4, UP_Y + 0.65, 4.05); col(20.32, 2.6, 20.48, 5.45, 1);
    put(mid, box(0.1, 1.3, 3.6, WOOD), 20.4, UP_Y + 0.65, -2.1); col(20.32, -3.85, 20.48, -0.3, 1);
    chest(mid, 22.6, 4.9, 0.9, 0.55, UP_Y, 1); chest(mid, 23.3, -0.6, 0.55, 0.9, UP_Y, 1);
    table(mid, 17.0, -3.2, 0.9, 0.7, 0.8, WOOD, UP_Y, 1); put(mid, cyl(0.1, 0.2, 0x8a4a2f, 8, 0.07), 17.0, UP_Y + 0.95, -3.2); put(mid, cyl(0.2, 0.1, LINEN, 10, 0.14), 17.25, UP_Y + 0.9, -3.1);
    put(mid, box(2.0, 0.02, 1.3, 0x2f5a3a), 17.8, UP_Y + 0.02, 0.6); put(mid, box(1.4, 0.02, 1.0, 0x8a2f2f), 21.9, UP_Y + 0.02, -1.2);
    // the roof
    const rg = new THREE.Group(); rg.position.set(cx, 0, cz); top.add(rg);
    roofSlabs(rg, w + 0.7, d + 1, 6.4, 6.0, tmat('tile', 0xb5532f), 0.2, 0.45, BEAM);
    put(top, prism(w + 0.3, 6.1, 0.3, BRICK), cx, 6.0, z2 + 0.1); put(top, prism(w + 0.3, 6.1, 0.3, BRICK), cx, 6.0, z1);
    put(top, box(0.9, 1.3, 0.1, 0x2f5a3a), cx, 8.2, z2 + 0.3); put(top, box(w + 0.6, 0.2, 0.5, tmat('stone', 0xd8d2c0)), cx, 6.0, z2 + 0.15);
    put(top, box(1.0, 6.4, 0.9, BRICK), 16.2, 9.2, -3.4); put(top, box(1.2, 0.14, 1.1, tmat('stone', 0xd8d2c0)), 16.2, 12.45, -3.4);
    bake(low); bake(mid); bake(top);
    W.interiors.push({ box: J.box, groups: [mid, top], top: 11.5 });
  }

  api.update = (dt, t, hour) => {
    for (const f of fires) if (f.visible) f.children.forEach((m, i) => { const k = m.userData.s * (0.85 + 0.25 * Math.sin(t * (9 + i * 3) + i)); m.scale.set(1, k, 1); m.position.y = 0.2 * k; });
    api.pets.forEach((a, i) => { a.rotation.y = a.userData.r + Math.sin(t * 0.3 + i * 2) * 0.4; a.position.y = Math.max(0, Math.sin(t * 0.8 + i * 1.7) - 0.93) * 0.6; });
  };
  // The forge glows only when it is lit. `pump` is true while somebody works the bellows.
  api.setForge = (on, t = 0, pump = false, night = 0) => {
    api.forgeFire.visible = on; api.coals.material.color.set(on ? 0xff7a2a : 0x3a2a22);
    api.forgeLight.intensity = on ? (14 + Math.sin(t * 11) * 3) * (0.4 + 0.6 * night) : 0;
    api.bellows.rotation.x = pump ? -0.1 + Math.sin(t * 2.4) * 0.09 : -0.02;
  };
  return api;
}
