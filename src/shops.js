// The four shops you can walk into: the dress shop, the smithy, the stable and the Swan inn.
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
  function bed(g, x, z, y = 0, lv, blanket = RED) {
    put(g, box(1.3, 0.5, 2.2, DARK), x, y + 0.25, z); put(g, box(1.15, 0.16, 2.05, LINEN), x, y + 0.58, z);
    put(g, box(1.17, 0.12, 1.3, blanket), x, y + 0.68, z + 0.4); put(g, box(0.8, 0.14, 0.4, 0xfffaf0), x, y + 0.72, z - 0.8);
    put(g, box(1.3, 1.1, 0.08, WOOD), x, y + 0.55, z - 1.1);
    colL(x, z, 1.3, 2.2, lv);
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
  function doorLeaf(c, fixed, w, dir) {
    const pivot = new THREE.Group(); pivot.position.set(c - w / 2, 0, fixed);
    put(pivot, box(w - 0.06, 2.1, 0.09, DARK), w / 2, 1.07, 0);
    for (const y of [0.5, 1.6]) put(pivot, box(w - 0.3, 0.07, 0.11, IRON), w / 2 - 0.1, y, 0);
    put(pivot, box(0.08, 0.08, 0.2, IRON), w - 0.2, 1.05, 0);
    scene.add(pivot); W.doors.push({ pivot, x: c, z: fixed, open: 0, dir });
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

  // ================= the smithy: open to the street, so everybody can watch =================
  {
    const J = JOBS.smith, [x1, z1, x2, z2] = J.box, [low, up] = groups();
    const wall = wallKit(low, up, col, BRICK, 0x3a3632);
    shell(J.box, low, up, tmat('stone', 0x8a8478), tmat('tile', 0xa84a2a), tmat('planks', 0x4a3a2a), 4.8);
    wall('x', z2, x1, x2, [D(29.9, 5.6)]); wall('x', z1, x1, x2, [Wn(31.2, 1.1)], -1);
    wall('z', x1, z1, z2, [Wn(-2.6, 1.1)], -1); wall('z', x2, z1, z2, [Wn(1.6, 1.3), Wn(-2.6, 1.1)], 1);
    wall('x', -0.6, x1, x2, [D(29.1, 1.3)]);
    doorLeaf(29.1, -0.6, 1.3, -1);
    hangSign(up, J.sign, 33.0, 3.0, z2);
    // the forge, with its hood and chimney, and the bellows beside it
    put(low, box(1.5, 0.9, 1.8, BRICK), 27.3, 0.45, 0.6); colL(27.3, 0.6, 1.5, 1.8);
    const coals = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.4), new THREE.MeshBasicMaterial({ color: 0x3a2a22 })); coals.position.set(27.3, 0.93, 0.6); scene.add(coals);
    api.coals = coals; api.forgeFire = fire(27.3, 0.95, 0.6, 0.9);
    put(up, box(1.6, 1.3, 1.9, BRICK), 27.3, 2.45, 0.6); put(up, box(0.9, 6.5, 0.9, BRICK), 27.3, 6.2, 0.4); put(up, box(1.1, 0.14, 1.1, tmat('stone', 0xd8d2c0)), 27.3, 9.5, 0.4);
    put(low, box(0.5, 0.5, 0.9, DARK), 28.45, 0.6, -0.05).rotation.x = 0.2; put(low, box(0.1, 0.5, 0.1, WOOD), 28.45, 0.25, -0.05);
    // anvil, water tub, grindstone
    put(low, cyl(0.38, 0.6, 0x7a5230, 9), 29.4, 0.3, 2.4); put(low, box(0.7, 0.2, 0.3, IRON), 29.4, 0.72, 2.4); put(low, box(0.3, 0.14, 0.2, IRON), 29.85, 0.72, 2.4); colL(29.4, 2.4, 0.75, 0.75);
    tub(low, 27.3, 3.0, 0x3a5a6a, 0.42);
    for (const sz of [-0.3, 0.3]) put(low, box(0.1, 0.9, 0.1, DARK), 27.3, 0.45, 4.7 + sz);
    put(low, cyl(0.5, 0.16, STONE, 14), 27.3, 0.9, 4.7).rotation.x = Math.PI / 2; put(low, box(0.4, 0.06, 0.06, IRON), 27.6, 0.9, 5.05); colL(27.3, 4.7, 0.9, 0.9);
    // iron rack, order shelf, counter
    for (const s of [-1, 1]) put(low, box(0.1, 1.5, 0.4, DARK), 30.6 + s * 0.7, 0.75, -0.25);
    for (const y of [0.5, 1.0]) put(low, box(1.5, 0.07, 0.4, DARK), 30.6, y, -0.25);
    for (let i = 0; i < 5; i++) put(low, box(1.2, 0.07, 0.07, i % 2 ? 0x6a6e76 : IRON), 30.6, 1.08 + (i > 2 ? 0.08 : 0), -0.38 + (i % 3) * 0.12);
    colL(30.6, -0.25, 1.5, 0.4);
    shelves(low, 32.3, -0.25, 1.5);
    api.shelves.smith = slots([0, 1, 2, 3, 4, 5].map(i => [31.85 + (i % 3) * 0.45, i < 3 ? 1.44 : 0.79, -0.25]), o => box(0.34, 0.1, 0.3, o.color));
    counter(low, 31.9, 3.2, 1.7); put(low, box(0.3, 0.06, 0.3, IRON), 31.5, 1.06, 3.2);
    for (let i = 0; i < 4; i++) put(up, box(0.05, 0.3, 0.26, IRON), x2 - 0.2, 1.7, 2.6 + i * 0.5);
    put(low, box(0.16, 0.9, 0.1, 0x9a9ea6), x2 - 0.3, 0.6, 4.6).rotation.x = 0.2;       // a finished sword leans by the wall
    // the back room
    bed(low, 27.3, -3.3, 0, undefined, 0x55606c); table(low, 31.6, -2.6, 1.2, 0.8); stool(low, 31.6, -1.8); put(low, box(0.3, 0.12, 0.2, 0xc98a3a), 31.6, 0.96, -2.6);
    chest(low, 32.6, -4.05);
    bake(low); bake(up);
    W.interiors.push({ box: J.box, groups: [up], top: 7.2 });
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
    fence(yard, 26.5, -13, 32.5, -13); fence(yard, 26.5, -8, 32.5, -8); fence(yard, 26.5, -13, 26.5, -8); fence(yard, 32.5, -13, 32.5, -8);
    yard.add(plane(6, 5, mat(0x7fae52), 29.5, 0.014, -10.5));
    put(yard, box(1.4, 0.4, 0.5, 0x7a5230), 31.6, 0.2, -12.3);
    api.pets = [['cow', 28.2, -11.4, 0.6], ['sheep', 30.4, -9.6, 2.2], ['sheep', 31.2, -11.2, -1], ['goose', 28.6, -9.2, 1.5]].map(([k, x, z, r]) => {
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
  // The forge glows only when it is lit.
  api.setForge = on => { api.forgeFire.visible = on; api.coals.material.color.set(on ? 0xff7a2a : 0x3a2a22); };
  return api;
}
