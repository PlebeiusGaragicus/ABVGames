// The tournament ground on the green behind the west end of the street: a sandy ring with a fence,
// a stand full of villagers, flags, and Herald Gijs at the gate. The fights themselves are in game.js.
import { THREE, box, cyl, put, mat, makePerson, LOOKS } from './common.js';
import { bake, textTex, plane, C } from './kit.js';

// `box` is the ring you fight in. `out` is where you stand when you come out again.
export const ARENA = { box: [-37.5, -19.5, -26.5, -11.5], herald: [-33.6, -10.3], talk: [-33.6, -9.5], out: [-36, -9.6], lane: [-37, 6.4] };

export function buildArena(scene, col) {
  const [x1, z1, x2, z2] = ARENA.box, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
  const g = new THREE.Group(); scene.add(g);
  const RED = 0xb5332b, WHITE = 0xf4efe2, GOLD = 0xe0a92e, BLUE = 0x2f5fa8;

  // the sand, a chalk circle, and the lane that leads here from the street
  g.add(plane(w + 1.2, d + 1.2, mat(0xe3cf9c), cx, 0.035, cz));
  g.add(plane(3.2, 18.2, mat(0xc4a877), -37, 0.03, -2.2));
  g.add(plane(6, 2.6, mat(0xc4a877), -35.2, 0.03, -10.2));
  const ring = new THREE.Mesh(new THREE.RingGeometry(2.5, 2.66, 40), mat(0xffffff)); ring.rotation.x = -Math.PI / 2; ring.position.set(cx, 0.045, cz); ring.receiveShadow = true; g.add(ring);

  // the fence, with a painted shield on every other post
  const post = (x, z, i) => {
    put(g, box(0.2, 1.25, 0.2, C.DARK), x, 0.62, z); put(g, box(0.26, 0.1, 0.26, i % 2 ? RED : WHITE), x, 1.3, z);
  };
  const gateX = -36;
  for (let i = 0; i <= 8; i++) { const x = x1 + i * w / 8; post(x, z1, i); if (Math.abs(x - gateX) > 1.2) post(x, z2, i); }
  for (let i = 1; i < 6; i++) { const z = z1 + i * d / 6; post(x1, z, i); post(x2, z, i + 1); }
  for (const y of [0.5, 1.0]) {
    put(g, box(w, 0.1, 0.09, C.WOOD), cx, y, z1); put(g, box(0.09, 0.1, d, C.WOOD), x1, y, cz); put(g, box(0.09, 0.1, d, C.WOOD), x2, y, cz);
    put(g, box(x2 - gateX - 1, 0.1, 0.09, C.WOOD), (x2 + gateX + 1) / 2, y, z2); put(g, box(gateX - 1 - x1, 0.1, 0.09, C.WOOD), (x1 + gateX - 1) / 2, y, z2);
  }
  [[RED, GOLD], [BLUE, WHITE], [0x2f7d3a, GOLD], [WHITE, RED], [0x26262c, 0x8a2f8f], [GOLD, BLUE]].forEach(([a, b], i) => {
    const x = x1 + 3.6 + i * 1.375; put(g, box(0.5, 0.56, 0.06, a), x, 0.75, z2 + 0.08); put(g, box(0.14, 0.56, 0.07, b), x, 0.75, z2 + 0.085);
  });
  // the gate: two tall posts, a painted beam, and two low doors
  for (const s of [-1, 1]) { put(g, box(0.28, 3.4, 0.28, C.DARK), gateX + s * 1.1, 1.7, z2); put(g, box(0.95, 0.9, 0.08, C.WOOD), gateX + s * 0.52, 0.6, z2); put(g, box(0.95, 0.08, 0.1, C.IRON), gateX + s * 0.52, 0.9, z2); }
  put(g, box(2.9, 0.5, 0.2, RED), gateX, 3.3, z2); put(g, box(2.9, 0.1, 0.24, GOLD), gateX, 3.6, z2);
  const sign = (text, x, y, z, sw, sh, px = 76) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshLambertMaterial({ map: textTex(text, '#f3e3bf', '#7a2a1c', 512, 128, `bold ${px}px Georgia`) })); m.position.set(x, y, z); scene.add(m); };
  col(x1 - 0.15, z1 - 0.15, x2 + 0.15, z1 + 0.15); col(x1 - 0.15, z2 - 0.15, x2 + 0.15, z2 + 0.15); col(x1 - 0.15, z1, x1 + 0.15, z2); col(x2 - 0.15, z1, x2 + 0.15, z2);

  // the big stand at the back, under a striped awning
  const sz = z1 - 0.9;
  for (let t = 0; t < 3; t++) {
    put(g, box(w - 1, 0.14, 0.8, C.WOOD), cx, 0.55 + t * 0.6, sz - t * 0.9); put(g, box(w - 1, 0.55 + t * 0.6, 0.12, C.DARK), cx, (0.55 + t * 0.6) / 2, sz - t * 0.9 - 0.4);
    for (const s of [-1, 1]) put(g, box(0.14, 0.5 + t * 0.6, 0.8, C.DARK), cx + s * (w / 2 - 0.6), (0.5 + t * 0.6) / 2, sz - t * 0.9);
  }
  put(g, box(w - 0.8, 3.2, 0.14, C.WOOD), cx, 1.6, sz - 2.75);
  for (const s of [-1, 1]) for (const z of [sz + 0.5, sz - 2.7]) put(g, box(0.18, 4.4, 0.18, C.DARK), cx + s * (w / 2 - 0.4), 2.2, z);
  for (let i = 0; i < 10; i++) { const m = box((w - 0.4) / 10, 0.1, 3.9, i % 2 ? WHITE : RED); put(g, m, x1 + 0.2 + (i + 0.5) * (w - 0.4) / 10, 4.45, sz - 1.1).rotation.x = 0.13; }
  put(g, box(w - 0.4, 0.34, 0.08, GOLD), cx, 4.05, sz + 0.82);
  col(x1 + 0.3, sz - 3, x2 - 0.3, sz + 0.5);
  // a bench along the east side
  put(g, box(0.8, 0.14, 5, C.WOOD), x2 + 1.1, 0.5, cz); for (const s of [-1, 1]) put(g, box(0.7, 0.5, 0.14, C.DARK), x2 + 1.1, 0.25, cz + s * 2.2);
  col(x2 + 0.7, cz - 2.5, x2 + 1.5, cz + 2.5);
  // a rack of wooden swords and shields by the gate
  const rx = -31.2, rz = z2 + 0.75;
  for (const s of [-1, 1]) put(g, box(0.12, 1.3, 0.12, C.DARK), rx + s * 0.9, 0.65, rz); put(g, box(1.9, 0.1, 0.14, C.DARK), rx, 1.15, rz); put(g, box(1.9, 0.1, 0.14, C.DARK), rx, 0.35, rz);
  for (let i = 0; i < 4; i++) { put(g, box(0.07, 1.1, 0.05, 0xb98a4a), rx - 0.7 + i * 0.3, 0.8, rz + 0.1).rotation.z = 0.06; put(g, box(0.26, 0.06, 0.06, 0x7a5230), rx - 0.7 + i * 0.3, 1.05, rz + 0.1); }
  put(g, box(0.5, 0.58, 0.06, BLUE), rx + 0.55, 0.72, rz + 0.12).rotation.x = -0.15; put(g, box(0.14, 0.58, 0.07, WHITE), rx + 0.55, 0.72, rz + 0.125).rotation.x = -0.15;
  col(rx - 1, rz - 0.2, rx + 1, rz + 0.3);

  // the archway on the street, so everybody can find the way in
  const ax1 = -39.7, ax2 = -34.2, az = 5.3;
  for (const x of [ax1, ax2]) { put(g, box(0.34, 4.4, 0.34, C.DARK), x, 2.2, az); put(g, box(0.5, 0.3, 0.5, C.STONE), x, 0.15, az); col(x - 0.25, az - 0.25, x + 0.25, az + 0.25); }
  put(g, box(ax2 - ax1 + 0.6, 0.3, 0.3, C.DARK), (ax1 + ax2) / 2, 4.3, az); put(g, box(3.9, 1.06, 0.12, C.WOOD), (ax1 + ax2) / 2, 3.62, az);
  [RED, WHITE, BLUE, GOLD, RED, WHITE, BLUE, GOLD].forEach((c, i) => { if (i < 1 || i > 6) put(g, box(0.36, 0.6, 0.04, c), ax1 + 0.55 + i * 0.63, 3.8, az); });
  bake(g);
  sign('⚔ ARENA ⚔', (ax1 + ax2) / 2, 3.62, az + 0.07, 3.7, 0.92);
  sign('TOURNAMENT', gateX, 3.3, z2 + 0.11, 2.7, 0.46, 58);

  // flags on tall poles at the corners: these flutter
  const flags = [];
  [[x1, z1, RED], [x2, z1, BLUE], [x1, z2, GOLD], [x2, z2, RED], [ax1, az, BLUE], [ax2, az, RED]].forEach(([x, z, c], i) => {
    const street = i > 3, h = street ? 5.6 : 5;
    const pole = cyl(0.06, h, C.DARK, 6); pole.position.set(x, h / 2, z); scene.add(pole);
    const f = new THREE.Group(); f.position.set(x, h - 0.4, z); put(f, box(1.2, 0.6, 0.04, c), 0.62, 0, 0); put(f, box(1.2, 0.14, 0.05, i % 2 ? WHITE : GOLD), 0.62, 0, 0); scene.add(f); flags.push(f);
  });

  // the crowd, and Herald Gijs who runs the tournament
  const crowd = [];
  const sit = (x, y, z, rot, i) => {
    const p = makePerson(LOOKS[(i * 3 + 1) % LOOKS.length]); p.position.set(x, y - 0.7, z); p.rotation.y = rot;
    p.userData.legL.rotation.x = p.userData.legR.rotation.x = -1.5; scene.add(p); crowd.push({ g: p, y: y - 0.7, seed: i * 1.7 });
  };
  let n = 0;
  for (let t = 0; t < 3; t++) for (const fx of t === 1 ? [-3.6, -1.3, 1.1, 3.4] : [-4.2, -2.2, 0.2, 2.4, 4.3]) if ((n++ * 7) % 13 !== 4) sit(cx + fx, 0.62 + t * 0.6, sz - t * 0.9 + 0.05, 0, n);
  for (const fz of [-1.6, 0, 1.7]) sit(x2 + 1.1, 0.57, cz + fz, -Math.PI / 2, n++);
  const herald = makePerson({ tunic: RED, legs: 0x2f2a3a, hair: 0x3b2413, hat: 'cap', hatColor: GOLD, apron: GOLD });
  put(herald.userData.armR, box(0.07, 0.07, 0.8, GOLD), 0, -0.6, 0.35); put(herald.userData.armR, cyl(0.13, 0.1, GOLD, 8, 0.05), 0, -0.6, 0.78).rotation.x = Math.PI / 2;
  herald.position.set(ARENA.herald[0], 0, ARENA.herald[1]); scene.add(herald);

  let cheer = 0;
  return {
    herald,
    cheer(v = 1) { cheer = Math.max(cheer, v); },
    update(dt, time, hour, px, pz) {
      const open = hour >= 8 && hour < 20, near = (px - cx) ** 2 + (pz - cz) ** 2 < 70 * 70;
      cheer = Math.max(0, cheer - dt * 0.45);
      flags.forEach((f, i) => { f.rotation.y = Math.sin(time * 2.6 + i * 1.3) * 0.3 - 0.2; });
      herald.visible = open && near;
      if (herald.visible) { const u = herald.userData; herald.rotation.y = Math.sin(time * 0.5) * 0.35; u.armR.rotation.x = -0.5 - Math.max(0, Math.sin(time * 0.8)) * 1.0 - cheer * 1.2; u.armL.rotation.x = -0.2 - cheer * 2.2; }
      for (const c of crowd) {
        c.g.visible = open && near; if (!c.g.visible) continue;
        const u = c.g.userData, k = Math.min(1, cheer * 1.4), wave = Math.sin(time * 11 + c.seed);
        u.armL.rotation.x = -0.5 - k * (2.0 + wave * 0.5); u.armR.rotation.x = -0.6 - k * (2.0 - wave * 0.5) - (1 - k) * Math.max(0, Math.sin(time * 0.9 + c.seed)) * 0.4;
        c.g.position.y = c.y + k * Math.abs(Math.sin(time * 7 + c.seed)) * 0.16;
      }
    },
  };
}
