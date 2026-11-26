// The Dutch village around the cobbler: gabled houses, the canal and its bridge, the church,
// the windmill, the market, the fields, and everybody who lives and works there.
import { THREE, box, cyl, put, mat, makePerson, animPerson, rand, pick, LOOKS, sfx, noise } from './common.js';
import { textTex, plane, prism, gable, roofSlabs, tree, willow, bake, tmat, MARKET, BRIDGE, CANAL, groundY, C } from './kit.js';

const { PLASTER, BEAM, WOOD, DARK, STONE, IRON } = C;

// Blocky animals. Legs are pivots so they can trot.
function animal(kind) {
  const g = new THREE.Group(), legs = [];
  const leg = (x, z, h, w, c) => { const p = new THREE.Group(); p.position.set(x, h, z); put(p, box(w, h, w, c), 0, -h / 2, 0); g.add(p); legs.push(p); };
  const four = (x, z1, z2, h, w, c) => { leg(-x, z1, h, w, c); leg(x, z1, h, w, c); leg(-x, z2, h, w, c); leg(x, z2, h, w, c); };
  if (kind === 'cow') {            // a Lakenvelder: black with a white belt, an old Dutch breed
    const K = 0x1c1a1a;
    put(g, box(0.75, 0.8, 0.6, K), 0, 1.05, 0.55); put(g, box(0.77, 0.82, 0.7, 0xf4efe2), 0, 1.05, -0.05); put(g, box(0.75, 0.8, 0.55, K), 0, 1.05, -0.65);
    put(g, box(0.42, 0.45, 0.6, K), 0, 1.2, 1.1); put(g, box(0.3, 0.2, 0.2, 0xe8b8a8), 0, 1.08, 1.42);
    for (const s of [-1, 1]) put(g, box(0.08, 0.2, 0.08, 0xe8e0c8), s * 0.2, 1.5, 0.95);
    four(0.25, 0.6, -0.7, 0.68, 0.18, K);
  } else if (kind === 'horse') {
    const K = 0x7a4a26;
    put(g, box(0.7, 0.8, 1.9, K), 0, 1.35, 0); put(g, box(0.36, 1.0, 0.45, K), 0, 1.95, 0.95).rotation.x = 0.5;
    put(g, box(0.3, 0.36, 0.72, K), 0, 2.35, 1.42); put(g, box(0.1, 0.8, 0.3, 0x2a1c12), 0, 2.1, 0.72).rotation.x = 0.5;
    put(g, box(0.14, 0.9, 0.14, 0x2a1c12), 0, 1.25, -1.02).rotation.x = -0.25;
    put(g, box(0.74, 0.12, 0.2, 0x2a1c12), 0, 1.6, 0.6);        // collar
    four(0.24, 0.75, -0.75, 0.98, 0.2, K);
  } else if (kind === 'sheep') {
    put(g, box(0.6, 0.55, 0.95, 0xf1ead8), 0, 0.66, 0); put(g, box(0.28, 0.3, 0.36, 0x3a3028), 0, 0.8, 0.6);
    four(0.2, 0.32, -0.32, 0.4, 0.1, 0x3a3028);
  } else if (kind === 'goose') {
    put(g, box(0.3, 0.3, 0.55, 0xfaf6ea), 0, 0.42, 0); put(g, box(0.1, 0.45, 0.1, 0xfaf6ea), 0, 0.76, 0.24); put(g, box(0.14, 0.12, 0.2, 0xfaf6ea), 0, 1.0, 0.3);
    put(g, box(0.08, 0.06, 0.14, 0xf2a93b), 0, 0.98, 0.46); put(g, box(0.2, 0.16, 0.2, 0xfaf6ea), 0, 0.5, -0.32);
    leg(-0.08, 0, 0.27, 0.06, 0xf2a93b); leg(0.08, 0, 0.27, 0.06, 0xf2a93b);
  } else if (kind === 'duck') {
    put(g, box(0.22, 0.16, 0.36, 0x8a6a4a), 0, 0.08, 0); put(g, box(0.13, 0.14, 0.14, 0x2f6b3a), 0, 0.24, 0.16); put(g, box(0.08, 0.04, 0.1, 0xf2c94c), 0, 0.22, 0.28);
  } else if (kind === 'dog') {
    const K = 0x9a6a3a;
    put(g, box(0.3, 0.32, 0.75, K), 0, 0.5, 0); put(g, box(0.26, 0.26, 0.3, K), 0, 0.72, 0.48); put(g, box(0.14, 0.12, 0.16, 0x5e3d22), 0, 0.66, 0.68);
    for (const s of [-1, 1]) put(g, box(0.08, 0.14, 0.06, 0x5e3d22), s * 0.12, 0.88, 0.42);
    put(g, box(0.07, 0.3, 0.07, K), 0, 0.72, -0.42).rotation.x = -0.6;
    four(0.11, 0.28, -0.28, 0.35, 0.09, K);
  } else if (kind === 'cat') {
    const K = 0x55504a;
    put(g, box(0.2, 0.3, 0.3, K), 0, 0.15, 0); put(g, box(0.2, 0.18, 0.18, K), 0, 0.38, 0.08);
    for (const s of [-1, 1]) put(g, box(0.06, 0.07, 0.04, K), s * 0.07, 0.5, 0.08);
    put(g, box(0.05, 0.05, 0.3, K), 0.12, 0.04, -0.2);
  } else if (kind === 'stork') {
    put(g, box(0.26, 0.26, 0.6, 0xfaf6ea), 0, 0.85, 0); put(g, box(0.27, 0.14, 0.3, 0x1c1a1a), 0, 0.88, -0.2);
    put(g, box(0.08, 0.5, 0.08, 0xfaf6ea), 0, 1.2, 0.26); put(g, box(0.1, 0.1, 0.14, 0xfaf6ea), 0, 1.48, 0.28); put(g, box(0.04, 0.04, 0.34, 0xd0342c), 0, 1.46, 0.5);
    for (const s of [-1, 1]) put(g, box(0.04, 0.72, 0.04, 0xd0342c), s * 0.06, 0.36, 0);
  }
  g.userData.legs = legs;
  return g;
}
const trot = (g, ph, amt = 0.6) => g.userData.legs.forEach((l, i) => { l.rotation.x = Math.sin(ph + (i % 3 ? Math.PI : 0)) * amt; });

export function buildTown(scene, W, col, colAt) {
  const town = new THREE.Group(); scene.add(town);
  const winMat = new THREE.MeshLambertMaterial({ color: 0x3a4658, emissive: 0xffc96b, emissiveIntensity: 0 });
  W.winMat = winMat; W.houses = [];
  const BRICK = tmat('brick'), SAND = tmat('stone', 0xd8d2c0), SLATE = tmat('tile', 0x56606c), REED = tmat('thatch', 0xb09a62);
  const smokes = [W.homeSmoke];
  const acts = [];
  const act = (g, when, fn, always) => { scene.add(g); acts.push({ g, when, fn, always }); return g; };
  const always = () => true, daytime = c => c.day, workday = c => c.day && !c.we;

  // A Dutch cross-window: leaded glass above, and open wooden shutters below.
  function crossWindow(g, x, y, z, ww, wh, shut, frame = 0xd8d2c0) {
    put(g, box(ww + 0.18, wh + 0.18, 0.1, frame), x, y, z);
    put(g, box(ww, wh / 2, 0.12, winMat), x, y + wh / 4, z);
    put(g, box(ww, wh / 2, 0.12, 0x2a2622), x, y - wh / 4, z);
    put(g, box(0.09, wh, 0.16, frame), x, y, z); put(g, box(ww, 0.09, 0.16, frame), x, y, z);
    for (const s of [-1, 1]) put(g, box(ww / 2 - 0.03, wh / 2 - 0.04, 0.05, shut), x + s * (ww * 0.75 + 0.1), y - wh / 4, z);
    put(g, box(ww + 0.3, 0.1, 0.22, frame), x, y - wh / 2 - 0.1, z);
  }

  // style: 'frame' (oak frame and plaster, wooden gable), 'wood' (planked front) or 'brick' (stepped gable).
  function house(x, z, rot, w, d, o = {}) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    const style = o.style ?? 'frame', two = !!o.two, eave = two ? 5.4 : 3.1, rh = w * (o.pitch ?? 0.72), zf = d / 2;
    const brick = style === 'brick', stepped = brick && !o.plain, thatch = o.roof === 'thatch';
    const wallM = brick ? BRICK : tmat('plaster', o.wall ?? PLASTER), plankM = tmat('planks', o.plank ?? 0x5a4030);
    const roofM = thatch ? REED : tmat('tile', o.tile ?? 0xb5532f);
    const shut = o.shut ?? pick([0x9a2f2a, 0x2f5a3a, 0x2f3e6b, 0x7a5a1e]), trim = brick ? SAND : BEAM;
    const toW = (lx, lz) => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
    put(g, box(w + 0.12, 0.35, d + 0.12, tmat('brick', 0xb0a39a)), 0, 0.175, 0);
    put(g, box(w, eave - 0.35, d, wallM), 0, 0.35 + (eave - 0.35) / 2, 0);
    for (const s of [1, -1]) {
      if (stepped) {               // a stepped gable ("trapgevel") with sandstone caps
        const n = o.steps ?? 5;
        for (let i = 0; i < n; i++) {
          const ww = w * (1 - i / n) + 0.24, y = eave + (i + 0.5) * rh / n;
          put(g, box(ww, rh / n + 0.02, 0.42, BRICK), 0, y, s * (zf - 0.21));
          put(g, box(ww + 0.1, 0.09, 0.5, SAND), 0, y + rh / n / 2 + 0.04, s * (zf - 0.21));
        }
        put(g, box(0.5, 0.8, 0.42, BRICK), 0, eave + rh + 0.4, s * (zf - 0.21)); put(g, box(0.62, 0.1, 0.52, SAND), 0, eave + rh + 0.85, s * (zf - 0.21));
      } else {
        const front = s > 0 && !brick;   // the wooden gable leans out a little over the street
        put(g, prism(w, rh, 0.3, front ? plankM : wallM), 0, eave, s * (zf - 0.15) + (front ? 0.22 : 0));
        if (front) put(g, box(w + 0.2, 0.24, 0.5, BEAM), 0, eave, zf + 0.1);
      }
    }
    roofSlabs(g, w + 0.1, stepped ? d - 0.84 : d + (thatch ? 0.9 : 0.6), rh + 0.07, eave, roofM, thatch ? 0.42 : 0.2, thatch ? 0.55 : 0.3, stepped ? null : BEAM);
    if (style === 'frame') {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(0.26, eave, 0.26, BEAM), sx * (w / 2 - 0.05), eave / 2, sz * (zf - 0.05));
      const n = Math.round(w / 1.7);
      for (let i = 1; i < n; i++) put(g, box(0.16, eave - 0.35, 0.1, BEAM), -w / 2 + i * w / n, 0.35 + (eave - 0.35) / 2, zf + 0.02);
      for (const y of two ? [0.45, 3.0, eave - 0.1] : [0.45, eave - 0.1]) put(g, box(w, 0.2, 0.12, BEAM), 0, y, zf + 0.02);
      for (const sx of [-1, 1]) {
        put(g, box(0.14, 1.5, 0.1, BEAM), sx * (w / 2 - 0.6), eave - 0.8, zf + 0.02).rotation.z = sx * 0.6;
        for (let k = 1; k < 4; k++) put(g, box(0.1, eave - 0.35, 0.16, BEAM), sx * (w / 2 + 0.02), 0.35 + (eave - 0.35) / 2, -zf + k * d / 4);
        for (const y of two ? [3.0, eave - 0.1] : [eave - 0.1]) put(g, box(0.12, 0.2, d, BEAM), sx * (w / 2 + 0.02), y, 0);
      }
    }
    if (style === 'wood') put(g, box(w, eave - 0.35, 0.1, plankM), 0, 0.35 + (eave - 0.35) / 2, zf + 0.03);
    if (brick) for (const y of two ? [1.0, 3.05, 5.3] : [1.0, 3.0]) put(g, box(w + 0.04, 0.14, 0.06, SAND), 0, y, zf + 0.01);
    // door with a stone step, and windows
    const dx = o.door ?? -w * 0.26, wx = -dx * 0.85, fz = zf + 0.08, ww = Math.min(1.7, w * 0.24);
    put(g, box(1.15, 2.1, 0.1, o.doorC ?? DARK), dx, 1.3, fz); put(g, box(1.5, 0.16, 0.18, trim), dx, 2.43, fz);
    for (const s of [-1, 1]) put(g, box(0.15, 2.2, 0.18, trim), dx + s * 0.65, 1.25, fz);
    put(g, box(0.5, 0.3, 0.12, winMat), dx, 2.7, fz);
    put(g, box(1.7, 0.25, 0.7, tmat('stone', 0xb9b3a6)), dx, 0.125, zf + 0.35);
    crossWindow(g, wx, 1.95, fz, ww, 1.7, shut);
    if (two) for (const s of [-1, 1]) crossWindow(g, s * w * 0.24, 4.3, fz, 1.15, 1.4, shut);
    const gz = fz + (brick ? 0 : 0.22), gy = eave + rh * 0.3;
    put(g, box(0.8, 1.1, 0.1, o.hoist ? shut : winMat), 0, gy, gz); put(g, box(1.0, 0.1, 0.16, trim), 0, gy - 0.6, gz); put(g, box(1.0, 0.1, 0.16, trim), 0, gy + 0.6, gz);
    if (o.hoist) { put(g, box(0.16, 0.16, 1.3, BEAM), 0, eave + rh * 0.62, gz + 0.5); put(g, box(0.05, 0.5, 0.05, IRON), 0, eave + rh * 0.62 - 0.3, gz + 1.05); }
    if (o.luifel) {                // a shop: an awning and a display board with wares
      put(g, box(ww + 1.0, 0.07, 1.1, tmat('planks', 0x7a5230)), wx, 2.98, fz + 0.5).rotation.x = 0.25;
      put(g, box(ww + 0.5, 0.07, 0.6, WOOD), wx, 0.98, fz + 0.3);
      for (const s of [-1, 1]) put(g, box(0.08, 0.95, 0.08, DARK), wx + s * ww * 0.55, 0.48, fz + 0.52);
      o.luifel.forEach((c, i) => put(g, i % 2 ? cyl(0.13, 0.22, c, 8) : box(0.3, 0.18, 0.26, c), wx - ww / 2 + (i + 0.5) * (ww + 0.2) / o.luifel.length, 1.12, fz + 0.3));
    }
    if (o.sign) {                  // a hanging inn sign
      put(g, box(0.08, 0.08, 1.3, IRON), dx + 1.1, 3.6, fz + 0.6);
      const sm = new THREE.MeshBasicMaterial({ map: textTex(o.sign, '#e9d7a6', '#4a2f1b', 256, 128, 'bold 34px Georgia') });
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), sm); m.rotation.y = s * Math.PI / 2; put(g, m, dx + 1.1 + s * 0.045, 3.2, fz + 0.75); }
      put(g, box(0.08, 0.66, 1.26, 0x3a2a1c), dx + 1.1, 3.2, fz + 0.75);
    }
    if (!o.nochim) {
      const cx = w * 0.15, cz = -d * 0.18, top = eave + rh + 0.9, yb = eave + rh * 0.5;
      put(g, box(0.8, top - yb, 0.8, BRICK), cx, (top + yb) / 2, cz); put(g, box(0.95, 0.12, 0.95, SAND), cx, top, cz);
      const [sx, sz] = toW(cx, cz);
      if (o.stork) { put(g, cyl(0.7, 0.25, 0x8a7a4a, 9, 0.85), cx, top + 0.18, cz); put(g, animal('stork'), cx, top + 0.3, cz).rotation.y = 0.6; }
      else smokes.push([sx, top + 0.2, sz]);
    }
    bake(g);
    const side = Math.abs(Math.sin(rot)) > 0.5, hw = (side ? d : w) / 2 + 0.3, hd = (side ? w : d) / 2 + 0.3;
    if (!o.nocol) colAt(x, z, hw * 2 - 0.4, hd * 2 - 0.4);
    W.houses.push({ g, box: [x - hw, z - hd, x + hw, z + hd, eave + rh * 0.8] });
    return g;
  }

  // ---- the street on the cobbler's side: house fronts line up at z = 5.6 ----
  const N = (x, w, d, o) => house(x, 5.6 - d / 2, 0, w, d, o);
  N(-13.6, 7, 11, { roof: 'thatch', stork: true, shut: 0x2f5a3a });
  N(-21.6, 8, 12, { style: 'brick', two: true, hoist: true, shut: 0x9a2f2a });
  N(-29.6, 7, 11, { style: 'wood', plank: 0x3f4a35, luifel: [0xe8e0c8, 0xb5332b, 0x2f5fa8, 0xd9a441], shut: 0x7a5a1e });
  N(-37.6, 7.6, 11, { roof: 'thatch', wall: 0xe6d3b0, shut: 0x2f3e6b });
  N(15.2, 7, 11, { style: 'brick', two: true, sign: 'DE ZWAAN', shut: 0x2f5a3a, door: -1.2 });
  N(22.9, 7.4, 11, { roof: 'thatch', luifel: [0xc98a3a, 0xd9a85a, 0xe0b56a], shut: 0x9a2f2a });
  // ---- the far side of the canal: fronts at z = 24.6, facing the water ----
  [[-36, 7, { roof: 'thatch' }], [-28.2, 8, { style: 'brick', two: true, hoist: true }], [-20.4, 7, { style: 'wood', plank: 0x6a3a2a }],
    [-12.6, 8, { style: 'brick', two: true, tile: 0xa84a2a }], [-4.6, 7.4, { two: true, wall: 0xe6d3b0 }], [3.2, 7.6, { style: 'brick', two: true, hoist: true }],
    [11, 7.4, { style: 'wood', plank: 0x3a3a3a, two: true }], [18.8, 7.6, { style: 'brick', tile: 0xa84a2a }], [26.6, 7.4, { roof: 'thatch' }]]
    .forEach(([x, w, o]) => house(x, 24.6 + 5.5, Math.PI, w, 11, o));
  // ---- around the market square ----
  [[38, 8, { style: 'brick', two: true }], [46.6, 8.6, { two: true, luifel: [0x9a6a3a, 0xe8e0c8, 0x55585e] }], [55.4, 8.4, { style: 'brick', two: true, hoist: true }]]
    .forEach(([x, w, o]) => house(x, 23.7 + 5, Math.PI, w, 10, o));
  [[-0.5, 8, { style: 'brick', two: true }], [7.8, 8, { style: 'wood', two: true, plank: 0x5a3a2a }], [16, 7.8, { style: 'brick', two: true, hoist: true }], [23.9, 7.4, { two: true }]]
    .forEach(([z, w, o]) => house(64.3 + 5, z, -Math.PI / 2, w, 10, { ...o, nocol: true }));
  house(59.5, -11, 0, 7.5, 9, { roof: 'thatch' });
  // A big thatched farmhouse and barn out in the fields
  house(-52, 34, Math.PI, 12, 17, { roof: 'thatch', pitch: 0.6, nocol: true, door: -3.5 });
  house(-64, -30, 0.4, 11, 15, { roof: 'thatch', pitch: 0.6, nocol: true, nochim: true, door: 3 });

  // ---- the canal, its brick quay walls, and the bridge ----
  const waterTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#3d6f78'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) { g.fillStyle = pick(['#4a808a', '#35626c', '#5a929a']); g.fillRect(rand(0, 128), rand(0, 128), rand(10, 30), 2); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(60, 2); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  scene.add(plane(383.5, CANAL.z2 - CANAL.z1, new THREE.MeshLambertMaterial({ map: waterTex }), CANAL.x2 - 191.75, -0.55, (CANAL.z1 + CANAL.z2) / 2));
  for (const z of [CANAL.z1, CANAL.z2]) {
    put(town, box(160, 1.5, 0.4, BRICK), CANAL.x2 - 80, -0.72, z); put(town, box(160, 0.12, 0.6, SAND), CANAL.x2 - 80, 0.06, z);
    put(town, box(230, 1.6, 2, 0x5f9d43), CANAL.x2 - 275, -0.8, z + (z === CANAL.z1 ? -0.8 : 0.8));
  }
  put(town, box(0.4, 1.5, 6.8, BRICK), CANAL.x2, -0.72, 17.5); put(town, box(0.6, 0.12, 6.8, SAND), CANAL.x2, 0.06, 17.5);
  col(-130, CANAL.z1 - 0.1, BRIDGE.x - BRIDGE.w / 2, CANAL.z2 + 0.1); col(BRIDGE.x + BRIDGE.w / 2, CANAL.z1 - 0.1, CANAL.x2 + 0.3, CANAL.z2 + 0.1);
  for (let x = -38; x < 33; x += 6) if (Math.abs(x - BRIDGE.x) > 3) put(town, cyl(0.14, 0.7, 0x3a3632, 6), x, 0.35, CANAL.z1 - 0.45);
  {
    const { x: bx, z: bz, half, h, w } = BRIDGE, r = 1.75, ext = { depth: w, bevelEnabled: false };
    const s = new THREE.Shape();
    s.moveTo(-half, -1.4); s.lineTo(-half, 0); s.quadraticCurveTo(0, 2 * h, half, 0); s.lineTo(half, -1.4); s.lineTo(r, -1.4); s.absarc(0, -1.0, r, 0, Math.PI, false); s.lineTo(-r, -1.4); s.closePath();
    const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, ext), BRICK); body.rotation.y = -Math.PI / 2; body.castShadow = body.receiveShadow = true;
    put(town, body, bx + w / 2, 0, bz);
    const p = new THREE.Shape();   // the low walls on both sides
    p.moveTo(-half, 0); p.quadraticCurveTo(0, 2 * h, half, 0); p.lineTo(half, 0.75); p.quadraticCurveTo(0, 2 * h + 0.75, -half, 0.75); p.closePath();
    for (const sx of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(p, { depth: 0.28, bevelEnabled: false }), BRICK); m.rotation.y = -Math.PI / 2; m.castShadow = true;
      put(town, m, bx + sx * (w / 2 + 0.14) + 0.14, 0, bz);
      col(bx + sx * (w / 2 + 0.14) - 0.14, bz - half, bx + sx * (w / 2 + 0.14) + 0.14, bz + half);
    }
  }
  // boats tied up at the quay, and steps down to a washing place
  const boat = (x, z, rot, len = 3.4, cargo) => {
    const g = new THREE.Group(); g.position.set(x, -0.5, z); g.rotation.y = rot;
    put(g, box(1.3, 0.45, len, 0x5e3d22), 0, 0.12, 0); put(g, box(1.1, 0.1, len - 0.3, 0x8a5a33), 0, 0.3, 0);
    put(g, box(0.9, 0.4, 0.6, 0x5e3d22), 0, 0.14, len / 2 + 0.2); put(g, box(0.5, 0.36, 0.5, 0x5e3d22), 0, 0.16, len / 2 + 0.65);
    put(g, box(1.0, 0.4, 0.4, 0x5e3d22), 0, 0.14, -len / 2 - 0.15);
    for (const zz of [-0.6, 0.5]) put(g, box(1.2, 0.06, 0.26, WOOD), 0, 0.38, zz);
    cargo?.(g);
    return g;
  };
  town.add(boat(-21, 15.3, Math.PI / 2), boat(30.5, 19.6, -Math.PI / 2, 3, g => { put(g, cyl(0.3, 0.6, 0x7a5230, 9), 0, 0.65, -0.3); put(g, box(0.6, 0.3, 0.5, 0xe9d7a6), 0, 0.5, 0.6); }));
  put(town, box(2.6, 0.14, 1.3, WOOD), 21.5, -0.38, CANAL.z1 + 0.85);
  for (const sx of [-1.1, 1.1]) put(town, box(0.14, 1.0, 0.14, DARK), 21.5 + sx, -0.7, CANAL.z1 + 1.4);
  for (let i = 0; i < 3; i++) put(town, box(0.8, 0.14, 0.3, SAND), 20.0, -0.1 - i * 0.14, CANAL.z1 + 0.35 + i * 0.3);

  // ---- the church: brick, with a tall tower and a slate spire ----
  {
    const ch = new THREE.Group(); ch.position.set(46, 0, -16); scene.add(ch);
    put(ch, box(10, 7, 18, BRICK), 0, 3.5, -1);
    const rg = new THREE.Group(); rg.position.z = -1; ch.add(rg); roofSlabs(rg, 10.4, 17.6, 6, 7, SLATE, 0.22, 0.35);
    for (const z of [-9.85, 7.85]) put(ch, prism(10, 5.9, 0.3, BRICK), 0, 7, z);
    put(ch, cyl(4.2, 7, BRICK, 8), 0, 3.5, -10.5);
    const apse = new THREE.Mesh(new THREE.ConeGeometry(4.5, 4.5, 8), SLATE); apse.castShadow = true; put(ch, apse, 0, 9.2, -10.5);
    for (const sx of [-1, 1]) for (const z of [-8, -4.4, -0.8, 2.8, 6.4]) {
      put(ch, box(0.7, 5.5, 0.9, BRICK), sx * 5.3, 2.75, z + 1.8); put(ch, box(0.74, 0.12, 0.94, SAND), sx * 5.3, 5.56, z + 1.8);
      if (z < 6) { put(ch, box(0.12, 3.4, 1.1, winMat), sx * 5.03, 3.6, z); const t = prism(1.1, 0.8, 0.12, winMat); t.rotation.y = Math.PI / 2; put(ch, t, sx * 5.03, 5.3, z); }
    }
    put(ch, box(5.6, 18, 5.6, BRICK), 0, 9, 10.6);
    for (const y of [6, 12, 17.9]) put(ch, box(5.8, 0.25, 5.8, SAND), 0, y, 10.6);
    for (const [dx, dz, w, d] of [[0, 2.82, 1.1, 0.1], [0, -2.82, 1.1, 0.1], [2.82, 0, 0.1, 1.1], [-2.82, 0, 0.1, 1.1]]) put(ch, box(w, 2.6, d, 0x2a2622), dx, 14.6, 10.6 + dz);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.3, 10, 8), SLATE); spire.castShadow = true; put(ch, spire, 0, 23, 10.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.8, 4), SLATE); put(ch, m, sx * 2.5, 18.9, 10.6 + sz * 2.5); }
    put(ch, box(0.1, 1.2, 0.1, IRON), 0, 28.5, 10.6); put(ch, box(0.5, 0.36, 0.08, 0xf2c94c), 0.1, 29.2, 10.6); put(ch, box(0.2, 0.2, 0.08, 0xf2c94c), 0.36, 29.45, 10.6);
    put(ch, box(1.8, 2.6, 0.2, DARK), 0, 1.3, 13.42); put(ch, prism(1.8, 1.1, 0.2, DARK), 0, 2.6, 13.42); put(ch, box(2.3, 0.3, 0.6, SAND), 0, 0.15, 13.7);
    put(ch, box(0.9, 2.2, 0.12, winMat), 0, 8.5, 13.42); put(ch, prism(0.9, 0.7, 0.12, winMat), 0, 9.6, 13.42);
    bake(ch); col(41, -27, 51, -2.4);
  }
  // ---- the post mill: the whole wooden body turns on one great post to face the wind ----
  W.mills = [];
  const mill = (x, z, rot, s = 1) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(s); scene.add(g);
    put(g, cyl(6.5, 1.4, 0x5f9d43, 12, 4.5), 0, 0.7, 0);
    put(g, cyl(0.4, 3.4, DARK, 8), 0, 3.0, 0);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, b = box(0.3, 3.6, 0.3, DARK); b.position.set(Math.cos(a) * 1.3, 2.7, Math.sin(a) * 1.3); b.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75); g.add(b); }
    put(g, box(3.4, 5, 4, tmat('planks', 0x5a4636)), 0, 7, 0); put(g, gable(4.3, 3.8, 1.9, tmat('planks', 0x3f3228)), 0, 9.5, 0).rotation.y = 0;
    put(g, box(0.8, 1.0, 0.1, 0x2a2622), 0, 8.0, 2.02); put(g, box(1.0, 1.8, 0.1, DARK), 0, 5.6, -2.02);
    put(g, box(0.9, 0.12, 5.6, WOOD), 0, 2.9, -3.4).rotation.x = -0.75;        // the ladder
    put(g, box(0.24, 0.24, 7.5, DARK), 0, 3.0, -4.6).rotation.x = -0.62;       // the tail pole that turns the mill
    bake(g);
    const sails = new THREE.Group(); sails.position.set(x + Math.sin(rot) * 2.5 * s, 8.6 * s, z + Math.cos(rot) * 2.5 * s); sails.rotation.y = rot; sails.scale.setScalar(s); scene.add(sails);
    const sp = new THREE.Group(); sails.add(sp);
    put(sp, cyl(0.3, 1.0, DARK, 8), 0, 0, -0.3).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; sp.add(arm);
      put(arm, box(0.2, 6.4, 0.16, DARK), 0, 3.2, 0); put(arm, box(1.3, 5.2, 0.05, 0xe8dcc0), 0.72, 3.7, 0.02);
      for (let k = 0; k < 6; k++) put(arm, box(1.3, 0.06, 0.08, DARK), 0.72, 1.3 + k * 0.96, 0);
    }
    bake(sp); W.mills.push(sp);
  };
  mill(-56, -2, 1.1); mill(96, -62, -0.5, 0.9); mill(20, 96, 2.6, 0.9);

  // ---- the smithy: open to the street so you can watch the smith at work ----
  {
    const g = new THREE.Group(); g.position.set(30.2, 0, 1.6); scene.add(g);
    put(g, box(6, 3.1, 0.35, BRICK), 0, 1.55, -3.8); for (const sx of [-1, 1]) put(g, box(0.35, 3.1, 8, BRICK), sx * 2.83, 1.55, 0);
    for (const sx of [-1, 0.2, 1]) put(g, box(0.28, 3.1, 0.28, BEAM), sx * 2.8, 1.55, 3.86);
    put(g, box(6, 0.26, 0.3, BEAM), 0, 3.0, 3.86);
    for (const z of [-3.85, 3.85]) put(g, prism(6, 4.3, 0.3, z < 0 ? BRICK : tmat('planks', 0x4a3a2a)), 0, 3.1, z);
    roofSlabs(g, 6.2, 8.7, 4.4, 3.1, tmat('tile', 0xa84a2a), 0.2, 0.35, BEAM);
    g.add(plane(5.4, 7.4, mat(0x6b5a48), 0, 0.03, 0));
    put(g, box(1.7, 0.9, 1.1, BRICK), -1.6, 0.45, -2.9); put(g, box(1.3, 0.08, 0.8, new THREE.MeshBasicMaterial({ color: 0xff7a2a })), -1.6, 0.93, -2.9);
    put(g, box(1.8, 1.4, 1.2, BRICK), -1.6, 2.5, -2.95); put(g, box(0.9, 5.2, 0.9, BRICK), -1.6, 5.2, -3.0);
    put(g, box(0.9, 0.5, 0.5, DARK), 0.2, 0.6, -3.2).rotation.y = 0.3;                              // bellows
    put(g, cyl(0.38, 0.6, 0x7a5230, 9), 0.6, 0.3, 2.6); put(g, box(0.3, 0.2, 0.7, IRON), 0.6, 0.72, 2.6); put(g, box(0.2, 0.14, 0.3, IRON), 0.6, 0.72, 3.05);
    put(g, cyl(0.42, 0.6, WOOD, 10, 0.46), 2.1, 0.3, 1.2); put(g, cyl(0.38, 0.04, 0x3a5a6a, 10), 2.1, 0.58, 1.2);
    for (let i = 0; i < 4; i++) put(g, box(0.26, 0.3, 0.05, IRON), 2.62, 1.5, -1 + i * 0.5);
    put(g, box(0.06, 0.06, 2.2, DARK), 2.6, 1.7, -0.25);
    bake(g); smokes.push([28.6, 8.2, -1.4]);
    col(27.1, -2.3, 33.3, -2.0); col(27.1, -2.4, 27.5, 5.6); col(32.9, -2.4, 33.3, 5.6); colAt(30.8, 4.2, 0.7, 0.9);
    W.houses.push({ g, box: [27, -2.6, 33.4, 5.8, 6.5] });
    const smith = makePerson({ tunic: 0x6e5a48, legs: 0x3a3028, hair: 0x2a1a10, apron: 0x3a2a1c, skin: 0xe5b48a });
    smith.position.set(29.8, 0, 4.2); smith.rotation.y = Math.PI / 2;
    const hm = new THREE.Group(); put(hm, box(0.05, 0.05, 0.5, DARK), 0, 0, 0.2); put(hm, box(0.14, 0.14, 0.2, IRON), 0, 0, 0.45);
    put(smith.userData.armR, hm, 0, -0.6, 0);
    const sparkM = new THREE.MeshBasicMaterial({ color: 0xffc23a }), sparks = [];
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), sparkM); m.visible = false; scene.add(m); sparks.push({ m, vx: 0, vy: 0, vz: 0, life: 0 }); }
    let lastF = 0;
    act(smith, workday, (dt, t, c) => {
      const cyc = (t * 1.5) % 5, f = cyc % 1, striking = cyc < 3;
      smith.userData.armR.rotation.x = striking ? -0.7 - 1.7 * Math.abs(Math.cos(f * Math.PI)) : -0.5;
      smith.userData.armL.rotation.x = -0.7;
      if (striking && f >= 0.5 && lastF < 0.5) {
        const d = Math.hypot(c.px - 30.8, c.pz - 4.2);
        if (d < 28 && !c.quiet) { const v = 0.05 * (1 - d / 28) ** 2; sfx(1250 + rand(-60, 60), 0.14, 'square', v, -200); noise(0.05, v * 1.4, 3500); }
        for (const s of sparks) { s.m.position.set(30.8, 0.85, 4.2); s.vx = rand(-1.6, 1.6); s.vy = rand(1, 3); s.vz = rand(-1.6, 1.6); s.life = rand(0.25, 0.5); s.m.visible = true; }
      }
      lastF = f;
      for (const s of sparks) if (s.life > 0) { s.life -= dt; s.vy -= 9 * dt; s.m.position.x += s.vx * dt; s.m.position.y += s.vy * dt; s.m.position.z += s.vz * dt; if (s.life <= 0) s.m.visible = false; }
    });
  }

  // ---- the market square: the town well, the stalls and the peddler ----
  {
    const g = new THREE.Group(); g.position.set(MARKET.x, 0, MARKET.z); town.add(g);
    put(g, cyl(2.0, 0.3, SAND, 14), 0, 0.15, 0); put(g, cyl(1.2, 1.0, BRICK, 12), 0, 0.7, 0); put(g, cyl(1.3, 0.12, SAND, 12), 0, 1.2, 0); put(g, cyl(0.95, 0.05, 0x1a2f3a, 12), 0, 1.24, 0);
    for (const sx of [-1.25, 1.25]) put(g, box(0.18, 2.8, 0.18, DARK), sx, 1.7, 0);
    put(g, cyl(0.1, 2.5, WOOD, 6), 0, 2.5, 0).rotation.z = Math.PI / 2; put(g, gable(3.2, 2.2, 0.9, tmat('tile', 0xb5532f)), 0, 3.05, 0);
    put(g, cyl(0.2, 0.3, WOOD, 8, 0.24), 0.2, 1.9, 0); put(g, box(0.03, 0.4, 0.03, 0xd9c9a0), 0.2, 2.25, 0);
    colAt(MARKET.x, MARKET.z, 3.6, 3.6);
  }
  function stall(key, name, x, z, rot, c1, c2, goods, look) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
    const fixed = new THREE.Group(); g.add(fixed);
    for (const sx of [-1.5, 1.5]) for (const sz of [-0.9, 0.9]) put(fixed, box(0.14, 2.5, 0.14, DARK), sx, 1.25, sz);
    put(fixed, box(3.1, 0.9, 1.0, WOOD), 0, 0.45, 0.4); put(fixed, box(3.3, 0.08, 1.15, DARK), 0, 0.94, 0.4);
    const aw = new THREE.Group(); aw.position.set(0, 2.55, 0.1); aw.rotation.x = 0.22; fixed.add(aw);
    for (let i = 0; i < 6; i++) put(aw, box(0.56, 0.08, 2.6, i % 2 ? c2 : c1), -1.4 + i * 0.56, 0, 0);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), new THREE.MeshBasicMaterial({ map: textTex(name, '#e9d7a6', '#4a2f1b', 384, 80, 'bold 40px Georgia') }));
    put(fixed, sign, 0, 2.15, 1.32);
    bake(fixed);
    const wares = new THREE.Group(); g.add(wares);
    goods.forEach((c, i) => {
      const m = i % 2 ? cyl(0.16, 0.26, c, 8) : box(0.42, 0.22, 0.34, c);
      put(wares, m, -1.2 + i * (2.4 / Math.max(1, goods.length - 1)), 1.1, 0.4);
    });
    bake(wares);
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
  stall('tanner', 'TANNER', 40, -0.2, 0, 0x8a4a2f, 0xe9d7a6, [0x9a6a3a, 0x8a5a2b, 0xa87543, 0x7a4a22], LOOKS[5]);
  stall('thread', 'THREAD & WAX', 47, -0.2, 0, 0x2f5fa8, 0xe9d7a6, [0xe8e0c8, 0xd9a441, 0xf4efe2, 0xe9c46a], LOOKS[2]);
  stall('smith', 'BLACKSMITH', 54, -0.2, 0, 0x3a3632, 0xb9b09a, [0x55585e, 0xf2c94c, 0x6a6e76, 0xe0b53a], LOOKS[7]);
  stall('dyer', 'DYER', 58.5, 4.5, -Math.PI / 2, 0x7a2a6a, 0xe9d7a6, [0xb5332b, 0x3f7d3a, 0x2f5fa8, 0x2e2a28], LOOKS[3]);
  stall('baker', 'BAKER', 58.5, 10.5, -Math.PI / 2, 0xc98a2b, 0xfff3d0, [0xc98a3a, 0xd9a85a, 0xb87a2f, 0xe0b56a], LOOKS[6]);
  stall('farmer', 'FARMER', 58.5, 16.5, -Math.PI / 2, 0x3f7d3a, 0xe9d7a6, [0xe9c46a, 0xfff6e0, 0xd0342c, 0x6fbf4a], LOOKS[0]);
  {   // The peddler's cart comes by on work days and sells a bit of everything.
    const g = new THREE.Group(); g.position.set(15, 0, 12.3); scene.add(g);
    put(g, box(2.4, 0.5, 1.2, WOOD), 0, 0.85, 0); put(g, box(2.4, 0.08, 1.3, DARK), 0, 0.58, 0);
    for (const sx of [-0.8, 0.8]) { const w = cyl(0.5, 0.1, DARK, 12); w.rotation.x = Math.PI / 2; put(g, w, sx, 0.5, 0.68); }
    [0x9a6a3a, 0xe8e0c8, 0x55585e, 0xd9a441].forEach((c, i) => put(g, box(0.4, 0.3, 0.5, c), -0.85 + i * 0.57, 1.25, 0));
    bake(g);
    const keeper = makePerson(LOOKS[1]); keeper.position.set(1.9, 0, 0); keeper.rotation.y = Math.PI; g.add(keeper);
    colAt(15, 12.3, 2.5, 1.3);
    const st = { key: 'peddler', name: 'PEDDLER', pos: [15, 10.8], open: true };
    st.setOpen = v => { st.open = v; g.visible = v; };
    W.stalls.push(st);
  }
  W.setMarket = isWeekend => W.stalls.forEach(s => s.setOpen(s.key === 'peddler' ? !isWeekend : s.key === 'baker' ? true : isWeekend));

  // ---- polders: long narrow fields with ditches between them, willows, cows and sheep ----
  const FIELD = [0x7fb04f, 0x8fbf5a, 0xb9b85a, 0x9ab86a, 0x6f9f4a, 0xc9c27a, 0x86b85a];
  const strips = (z1, z2, flip) => {
    for (let i = 0; i < 16; i++) {
      const x = -112 + i * 14, c = FIELD[(i * 3 + (flip ? 2 : 0)) % FIELD.length];
      const f = plane(13, z2 - z1, mat(c), x, 0.012, (z1 + z2) / 2); town.add(f);
      const d = plane(1, z2 - z1, mat(0x4a7f8a), x + 7, 0.014, (z1 + z2) / 2); town.add(d);
      if (i % 2) for (let k = 0; k < 3; k++) town.add(willow(x + 7.9, z1 + 8 + k * rand(18, 26) + rand(0, 6), rand(0.8, 1.1)));
      if (c === 0xc9c27a || c === 0xb9b85a) for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.9, 7), mat(0xd9c36a)); m.castShadow = true; put(town, m, x + rand(-4, 4), 0.95, z1 + 10 + k * 16 + rand(-3, 3)); }
      else if (i % 3 === 0) for (let k = 0; k < 3; k++) put(town, animal(i % 2 ? 'sheep' : 'cow'), x + rand(-4, 4), 0, z1 + rand(6, z2 - z1 - 6)).rotation.y = rand(0, 6);
      else if (i % 3 === 1) for (let k = 0; k < 4; k++) put(town, animal('sheep'), x + rand(-4, 4), 0, z1 + rand(6, 40)).rotation.y = rand(0, 6);
    }
  };
  strips(-112, -30, false); strips(44, 126, true);
  put(town, box(420, 5, 16, 0x5c9a48), 0, 1.5, -128);           // the sea dike, with ships sailing behind it
  for (const [x, s] of [[-40, 1], [55, 0.8]]) { put(town, box(0.3 * s, 14 * s, 0.3 * s, DARK), x, 8, -142); put(town, box(7 * s, 7 * s, 0.1, 0xe8dcc0), x, 10 * s, -142); put(town, box(0.8 * s, 0.8 * s, 0.1, 0xd0342c), x + 0.5, 15.2 * s, -142); }
  // trees: limes along the canal, and a few in the gardens
  for (const x of [-34, -27, -20, -4, 21, 27.5]) { town.add(tree(x, 13.4, 0.85)); colAt(x, 13.4, 0.6, 0.6); }
  for (const [x, z, s] of [[13.5, -14, 1.2], [-14, -16, 1], [35, -9, 1.2], [63, -6, 1.1], [-31, -11, 1.2], [15, -24, 1.3], [-4, -24, 1.1], [27, -14, 1], [54, -16, 1.1], [38, -16, 1], [-22, -12, 1.1], [22, -9, 1]]) {
    town.add(tree(x, z, s)); colAt(x, z, 0.7, 0.7);
  }
  for (const [x, z] of [[-45, 12.8], [-52, 22.2], [-60, 12.6], [-70, 22.4], [-84, 12.7], [-47, 22.3]]) town.add(willow(x, z));
  // street furniture: barrels, crates, a handcart, a bench outside the inn
  for (const [x, z] of [[18.3, 6.3], [-26.2, 6.4], [36, 21.5], [36.8, 21.9]]) { put(town, cyl(0.36, 0.8, 0x7a5230, 10, 0.4), x, 0.4, z); put(town, cyl(0.42, 0.06, IRON, 10), x, 0.55, z); colAt(x, z, 0.7, 0.7); }
  for (const [x, z] of [[-17.5, 6.3], [26.2, 6.4], [56, 21.6]]) { put(town, box(0.7, 0.6, 0.7, WOOD), x, 0.3, z).rotation.y = rand(0, 1); colAt(x, z, 0.7, 0.7); }
  put(town, box(2.3, 0.08, 0.36, WOOD), 16.5, 0.45, 6.25); for (const sx of [-0.95, 0.95]) put(town, box(0.08, 0.45, 0.3, DARK), 16.5 + sx, 0.22, 6.25);
  colAt(16.5, 6.25, 2.3, 0.4);
  bake(town);

  // ================= village life =================
  const person = (look, x, z, rot = 0, s = 1) => { const g = makePerson(look); g.position.set(x, 0, z); g.rotation.y = rot; g.scale.setScalar(s); return g; };
  const sit = (g, y = -0.25) => { g.position.y = y; g.userData.legL.rotation.x = g.userData.legR.rotation.x = -1.5; };
  // props that walkers carry
  const giveBasket = g => { put(g, box(0.36, 0.22, 0.28, 0xc9a56a), 0.47, 0.72, 0.1); put(g, box(0.3, 0.1, 0.22, pick([0xd0342c, 0x6fbf4a, 0xe9c46a, 0xf4efe2])), 0.47, 0.86, 0.1); };
  const giveYoke = g => { put(g, box(1.5, 0.07, 0.12, WOOD), 0, 1.42, 0); for (const s of [-1, 1]) { put(g, box(0.02, 0.6, 0.02, 0xd9c9a0), s * 0.7, 1.1, 0); put(g, cyl(0.16, 0.26, WOOD, 8, 0.19), s * 0.7, 0.7, 0); } };
  const giveSack = g => put(g, box(0.4, 0.5, 0.34, 0xd9c9a0), 0.12, 1.5, -0.26).rotation.z = 0.3;

  // Townsfolk who stroll along the street and around the market.
  const folk = [];
  const gate = () => [34.8, rand(8, 12.4)];
  const spot = zone => zone ? [rand(36, 56.5), rand(2.5, 21.5)] : [rand(-37, 32), rand(7.2, 13)];
  for (let i = 0; i < 16; i++) {
    const g = makePerson(LOOKS[i % LOOKS.length]); scene.add(g);
    if (i % 4 === 0) giveBasket(g); else if (i % 4 === 1 && i % 8 === 1) giveYoke(g); else if (i % 5 === 2) giveSack(g);
    const market = i >= 7, f = { g, market, zone: market ? 1 : 0, x: 0, z: 0, tx: 0, tz: 0, wait: 0, phase: rand(0, 6), sp: rand(1.2, 1.7) };
    [f.x, f.z] = spot(f.zone); [f.tx, f.tz] = spot(f.zone); folk.push(f);
  }
  const pose = (g, ph, amt) => { const u = g.userData, s = Math.sin(ph) * 0.7 * amt; u.legL.rotation.x = s; u.legR.rotation.x = -s; u.armL.rotation.x = -s; u.armR.rotation.x = s; };
  function stepFolk(f, dt, c) {
    f.g.visible = c.day && (!f.market || c.we) && Math.hypot(f.x - c.px, f.z - c.pz) < 85;
    if (!f.g.visible) return;
    if (f.wait > 0) { f.wait -= dt; pose(f.g, 0, 0); return; }
    const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
    if (d < 0.3) {
      if (f.via) { f.via = false; f.zone = 1 - f.zone; [f.tx, f.tz] = spot(f.zone); return; }
      f.wait = rand(0.5, 5);
      const want = f.market ? (Math.random() < 0.85 ? 1 : 0) : (Math.random() < 0.25 ? 1 : 0);
      if (want !== f.zone) { f.via = true; [f.tx, f.tz] = gate(); } else [f.tx, f.tz] = spot(f.zone);
      return;
    }
    f.x += dx / d * dt * f.sp; f.z += dz / d * dt * f.sp;
    const fx = f.x - MARKET.x, fz = f.z - MARKET.z, fd = Math.hypot(fx, fz);   // walk around the well
    if (fd < 2.8) { f.x = MARKET.x + fx / fd * 2.8; f.z = MARKET.z + fz / fd * 2.8; }
    f.phase += dt * f.sp * 4.6; f.g.position.set(f.x, 0, f.z); f.g.rotation.y = Math.atan2(dx, dz); pose(f.g, f.phase, 1);
  }
  // People who follow a set path, back and forth: over the bridge, along the far quay.
  const walker = (g, nodes, sp, when = daytime) => {
    const a = { x: nodes[0][0], z: nodes[0][1], i: 1, dir: 1, ph: rand(0, 6), wait: rand(0, 4) };
    g.position.set(a.x, 0, a.z);
    act(g, when, dt => {
      if (a.wait > 0) { a.wait -= dt; pose(g, 0, 0); return; }
      const [tx, tz] = nodes[a.i], dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
      if (d < 0.2) { a.i += a.dir; if (a.i >= nodes.length || a.i < 0) { a.dir *= -1; a.i += a.dir * 2; a.wait = rand(2, 7); } return; }
      a.x += dx / d * sp * dt; a.z += dz / d * sp * dt; a.ph += dt * sp * 4.6;
      g.position.set(a.x, groundY(a.x, a.z), a.z); g.rotation.y = Math.atan2(dx, dz); pose(g, a.ph, 0.9);
    });
    return g;
  };
  const bx = BRIDGE.x;
  { const g = makePerson(LOOKS[2]); giveBasket(g); walker(g, [[-30, 22.6], [bx, 22.4], [bx, 12.6], [8, 11.5], [30, 11]], 1.5); }
  { const g = makePerson(LOOKS[0]); giveSack(g); walker(g, [[26, 22.5], [bx + 0.6, 22.3], [bx + 0.6, 12.8], [-30, 11.8]], 1.35); }
  { const g = makePerson({ tunic: 0x4a3a2a, legs: 0x2a2a2a, hair: 0x888888, hat: 'hood', hatColor: 0x4a3a2a }); walker(g, [[40, 2.5], [44, 0.8], [51, 2], [56, 22], [38, 21.5]], 1.1); }
  // The night watchman walks the street with his lantern.
  {
    const g = makePerson({ tunic: 0x2f3e6b, legs: 0x2a2a2a, hair: 0x3b2413, hat: 'cap', hatColor: 0x2a2a2a });
    put(g, box(0.05, 2.2, 0.05, DARK), 0.45, 1.1, 0.3); put(g, box(0.2, 0.26, 0.2, new THREE.MeshBasicMaterial({ color: 0xffd98a })), 0.45, 2.2, 0.3);
    walker(g, [[-34, 10], [-12, 9], [10, 10.5], [31, 9.5]], 1.0, c => !c.day);
  }
  // Children chase each other up the street, with the dog running after them.
  {
    const kids = [person(LOOKS[3], 0, 0, 0, 0.62), person({ tunic: 0xc98a2b, legs: 0x4a3b2a, hair: 0xd9a441 }, 0, 0, 0, 0.6)], dog = animal('dog');
    const at = (t, lag) => { const a = t * 0.55 - lag; return [-27 + Math.sin(a) * 6.5, 9.6 + Math.sin(a * 2) * 1.5]; };
    kids.forEach((k, i) => act(k, daytime, (dt, t) => {
      const [x, z] = at(t, i * 0.5), [x2, z2] = at(t + 0.05, i * 0.5);
      k.position.set(x, 0, z); k.rotation.y = Math.atan2(x2 - x, z2 - z); animPerson(k, t * 13 + i, 1.2);
    }));
    act(dog, daytime, (dt, t) => {
      const [x, z] = at(t, 1.25), [x2, z2] = at(t + 0.05, 1.25);
      dog.position.set(x, Math.abs(Math.sin(t * 11)) * 0.08, z); dog.rotation.y = Math.atan2(x2 - x, z2 - z); trot(dog, t * 16, 0.9);
    });
  }
  // A goodwife sweeps her doorstep.
  {
    const g = person(LOOKS[4], -23.6, 6.9, 0.4);
    const broom = new THREE.Group(); put(broom, box(0.04, 1.5, 0.04, WOOD), 0, -0.5, 0.25); put(broom, box(0.3, 0.26, 0.1, 0xc9a56a), 0, -1.3, 0.25); g.userData.armR.add(broom);
    act(g, daytime, (dt, t) => { g.userData.armR.rotation.x = -0.5 + Math.sin(t * 3.2) * 0.35; g.userData.armL.rotation.x = -0.4; g.rotation.y = 0.4 + Math.sin(t * 0.4) * 0.5; });
  }
  // Two friends sit on the bench outside the inn.
  [[16.0, LOOKS[5]], [17.1, LOOKS[1]]].forEach(([x, look], i) => {
    const g = person(look, x, 6.25, 0); sit(g); put(g.userData.armR, cyl(0.07, 0.14, 0xb8bcc2, 7), 0, -0.6, 0.12);
    act(g, c => c.hour > 10 && c.hour < 21.5, (dt, t) => { g.userData.armR.rotation.x = -0.9 - Math.max(0, Math.sin(t * 0.7 + i * 2.2)) * 1.3; g.userData.armL.rotation.x = -0.5; });
  });
  // A washerwoman scrubs linen at the water's edge.
  {
    const g = person(LOOKS[6], 21.5, CANAL.z1 + 0.75, 0);
    g.position.y = -0.92; g.userData.legL.rotation.x = g.userData.legR.rotation.x = 1.5;
    const cloth = box(0.5, 0.04, 0.4, 0xf4efe2); cloth.position.set(21.5, -0.5, CANAL.z1 + 1.75); cloth.castShadow = false; scene.add(cloth);
    act(g, c => c.hour > 7.5 && c.hour < 17, (dt, t) => { g.rotation.x = 0.5 + Math.sin(t * 4) * 0.12; g.userData.armL.rotation.x = g.userData.armR.rotation.x = -1.2 + Math.sin(t * 4) * 0.3; cloth.position.z = CANAL.z1 + 1.75 + Math.sin(t * 4) * 0.12; cloth.visible = true; });
  }
  // A fisherman sits on the quay with his cat.
  {
    const g = person({ tunic: 0x5a6a4a, legs: 0x3a3028, hair: 0x888888, hat: 'straw' }, -26, CANAL.z1 + 0.42, 0); g.position.y = -0.62;
    const rod = new THREE.Group(); put(rod, box(0.03, 0.03, 3.0, WOOD), 0, 0, 1.5); put(rod, box(0.01, 1.7, 0.01, 0xf4efe2), 0, -0.85, 3.0); rod.position.set(0.2, 1.0, 0.3); rod.rotation.x = -0.45; g.add(rod);
    act(g, daytime, (dt, t) => { g.userData.armL.rotation.x = g.userData.armR.rotation.x = -1.1; rod.rotation.x = -0.45 + Math.sin(t * 0.9) * 0.04; });
    const cat = animal('cat'); cat.position.set(-24.9, 0.12, CANAL.z1); cat.rotation.y = 0.5; act(cat, daytime, (dt, t) => { cat.children[4].rotation.y = Math.sin(t * 2) * 0.4; });
  }
  // Geese waddle along the quay in a line, and ducks paddle in the canal.
  for (let i = 0; i < 4; i++) {
    const gs = animal('goose');
    act(gs, daytime, (dt, t) => {
      const a = t * 0.22 - i * 0.23, x = 6 + Math.sin(a) * 5.5, z = 13.3 + Math.cos(a) * 0.45, x2 = 6 + Math.sin(a + 0.02) * 5.5, z2 = 13.3 + Math.cos(a + 0.02) * 0.45;
      gs.position.set(x, 0, z); gs.rotation.y = Math.atan2(x2 - x, z2 - z); gs.rotation.z = Math.sin(t * 7 + i) * 0.12; trot(gs, t * 9 + i, 0.5);
    });
    const dk = animal('duck');
    act(dk, always, (dt, t) => {
      const a = t * 0.3 + i * 1.7, x = 3 + i * 2.2 + Math.sin(a) * 1.5, z = 17.5 + Math.cos(a * 0.8) * 1.6 + (i % 2 ? 0.8 : -0.8);
      dk.rotation.y = Math.atan2(Math.cos(a) * 1.5, -Math.sin(a * 0.8) * 1.28); dk.position.set(x, -0.55 + Math.sin(t * 2 + i) * 0.02, z);
    });
  }
  // A barge full of peat is poled slowly along the canal.
  {
    const g = boat(0, 17.4, 0, 5.2, b => {
      for (let i = 0; i < 12; i++) put(b, box(0.5, 0.22, 0.34, pick([0x2a1c12, 0x33241a, 0x3a2a1c])), -0.3 + (i % 2) * 0.6, 0.45 + Math.floor(i / 6) * 0.22, -0.6 + (i % 6 % 3) * 0.6);
      put(b, cyl(0.3, 0.6, 0x7a5230, 9), 0, 0.65, 1.8);
    });
    bake(g);
    const man = person(LOOKS[5], 0, 0, 0); man.position.set(0, 0.35, -2.1); g.add(man);
    const pole = box(0.05, 4.6, 0.05, WOOD); pole.position.set(0.5, 1.2, -2.4); g.add(pole);
    const B = { x: 0, dir: 1, turn: 0 };
    act(g, always, (dt, t) => {
      if (B.turn > 0) { B.turn -= dt; g.rotation.y += dt * Math.PI / 4; }
      else { B.x += B.dir * 1.0 * dt; if ((B.dir > 0 && B.x > 27) || (B.dir < 0 && B.x < -5)) { B.dir *= -1; B.turn = 4; } g.rotation.y = B.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      g.position.set(B.x, -0.5 + Math.sin(t * 1.3) * 0.03, 17.4);
      const k = Math.sin(t * 1.4); pole.rotation.x = 0.35 + k * 0.3; man.userData.armL.rotation.x = man.userData.armR.rotation.x = -1.0 + k * 0.4;
    }, true);
  }
  // A horse and cart brings goods along the street to the market, then goes home again.
  {
    const g = new THREE.Group(), horse = animal('horse'); horse.position.z = 2.3; g.add(horse);
    const body = new THREE.Group(); g.add(body);
    put(body, box(1.5, 0.12, 2.6, WOOD), 0, 1.0, -0.9); for (const sx of [-0.75, 0.75]) put(body, box(0.08, 0.5, 2.6, DARK), sx, 1.3, -0.9);
    put(body, box(1.5, 0.5, 0.08, DARK), 0, 1.3, -2.2); for (const sx of [-0.55, 0.55]) put(body, box(0.08, 0.08, 2.6, DARK), sx, 1.15, 1.6);
    put(body, cyl(0.34, 0.7, 0x7a5230, 9), -0.3, 1.45, -1.5); put(body, cyl(0.34, 0.7, 0x7a5230, 9), 0.35, 1.45, -1.6); put(body, box(0.6, 0.4, 0.5, 0xd9c9a0), 0.2, 1.3, -0.6); put(body, box(0.6, 0.4, 0.5, 0xd9c9a0), -0.35, 1.3, -0.7);
    put(body, box(1.4, 0.1, 0.4, WOOD), 0, 1.45, 0.25);
    bake(body);
    const wheels = [-0.85, 0.85].map(sx => { const w = new THREE.Group(); put(w, cyl(0.7, 0.1, DARK, 12), 0, 0, 0).rotation.z = Math.PI / 2; for (let i = 0; i < 4; i++) put(w, box(0.12, 1.3, 0.08, WOOD), 0, 0, 0).rotation.x = i * Math.PI / 4; w.position.set(sx, 0.7, -0.9); g.add(w); return w; });
    const drv = person(LOOKS[0], 0, 0, 0); drv.position.set(0, 1.0, 0.2); sit(drv, 0.8); drv.userData.armL.rotation.x = drv.userData.armR.rotation.x = -1.0; g.add(drv);
    const K = { x: -100, st: 'east', t: 0 }; g.position.set(-100, 0, 8.1); g.rotation.y = Math.PI / 2;
    act(g, c => c.hour > 7 && c.hour < 19.5, (dt, t, c) => {
      let moving = true;
      if (K.st === 'east') { K.x += 2.3 * dt; g.rotation.y = Math.PI / 2; g.position.z = 8.1; if (K.x > 29.5) { K.st = 'stop'; K.t = 22; } }
      else if (K.st === 'stop') { moving = false; K.t -= dt; if (K.t <= 0) { K.st = 'turn'; K.t = 3; } }
      else if (K.st === 'turn') { K.t -= dt; g.rotation.y += dt * Math.PI / 3; g.position.z += dt * 0.9; if (K.t <= 0) K.st = 'west'; }
      else if (K.st === 'west') { K.x -= 2.3 * dt; g.rotation.y = -Math.PI / 2; if (K.x < -100) { K.st = 'away'; K.t = rand(20, 50); } }
      else { moving = false; K.t -= dt; if (K.t <= 0) K.st = 'east'; }
      g.position.x = K.x;
      if (moving) { trot(horse, t * 7, 0.5); horse.position.y = Math.abs(Math.sin(t * 7)) * 0.05; for (const w of wheels) w.rotation.x += dt * 3.2; } else trot(horse, 0, 0);
      // nudge the cobbler out of the way
      if (c.me) for (const off of [2.4, -0.6]) {
        const hx = K.x + Math.sin(g.rotation.y) * off, hz = g.position.z + Math.cos(g.rotation.y) * off, dx = c.me.x - hx, dz = c.me.z - hz, d = Math.hypot(dx, dz);
        if (d < 1.5 && d > 0.01) { c.me.x = hx + dx / d * 1.5; c.me.z = hz + dz / d * 1.5; }
      }
    }, true);
  }
  // On market days a juggler shows off by the well.
  {
    const g = person({ tunic: 0xd0342c, legs: 0x2f5fa8, hair: 0x2a1a10, hat: 'cap', hatColor: 0xf2c94c }, 43.2, 14.2, -0.6);
    const balls = [0xf2c94c, 0x3f7d3a, 0xf4efe2].map(c => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(c)); g.add(m); return m; });
    act(g, c => c.day && c.we, (dt, t) => {
      g.userData.armL.rotation.x = -1.1 + Math.sin(t * 7) * 0.25; g.userData.armR.rotation.x = -1.1 - Math.sin(t * 7) * 0.25;
      balls.forEach((b, i) => { const p = (t * 1.1 + i / 3) % 1; b.position.set(-0.4 + p * 0.8, 1.3 + Math.sin(p * Math.PI) * 1.3, 0.45); });
    });
  }
  // Gulls wheel over the water.
  const gullM = mat(0xf4f4f0);
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(), wings = [-1, 1].map(s => { const p = new THREE.Group(); const w = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.22), gullM); w.position.x = s * 0.35; p.add(w); g.add(p); return p; });
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.5), gullM));
    const cx = rand(-30, 45), cz = rand(8, 26), r = rand(7, 14), h = rand(11, 18), sp = rand(0.25, 0.45) * (i % 2 ? 1 : -1);
    act(g, daytime, (dt, t) => {
      const a = t * sp + i * 2; g.position.set(cx + Math.cos(a) * r, h + Math.sin(t * 0.7 + i) * 1.5, cz + Math.sin(a) * r);
      g.rotation.y = -a + (sp > 0 ? 0 : Math.PI); const f = Math.sin(t * 6 + i) * 0.5; wings[0].rotation.z = -f; wings[1].rotation.z = f;
    });
  }
  // Smoke curls from the chimneys.
  const PUFFS = 3, smokeMat = new THREE.MeshLambertMaterial({ color: 0xd8d4cc, transparent: true, opacity: 0.55, depthWrite: false });
  const smoke = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), smokeMat, smokes.length * PUFFS); smoke.frustumCulled = false; scene.add(smoke);
  const sm = new THREE.Matrix4(), sq = new THREE.Quaternion(), sv = new THREE.Vector3(), ss = new THREE.Vector3();

  let waterT = 0;
  return {
    update(dt, t, hour, we, me, homeFire) {
      const c = { hour, we, day: hour > 6.6 && hour < 20.5, px: me ? me.x : 0, pz: me ? me.z : 8, me, quiet: !me };
      for (const a of acts) {
        const on = a.when(c);
        if (on || a.always) a.fn(dt, t, c);
        a.g.visible = on && (a.g.position.x - c.px) ** 2 + (a.g.position.z - c.pz) ** 2 < 95 * 95;
      }
      for (const f of folk) stepFolk(f, dt, c);
      W.mills.forEach((m, i) => { m.rotation.z -= dt * (0.5 + i * 0.07); });
      waterT += dt; waterTex.offset.x = waterT * 0.012; waterTex.offset.y = Math.sin(waterT * 0.4) * 0.02;
      smokes.forEach((s, i) => {
        const on = i === 0 ? homeFire : (hour > 5.5 && hour < 22);
        for (let k = 0; k < PUFFS; k++) {
          const f = (t * 0.22 + k / PUFFS + i * 0.37) % 1, sc = on ? 0.35 + f * 1.1 : 0;
          sv.set(s[0] + f * f * 2.2 + Math.sin(i + f * 5) * 0.2, s[1] + f * 3.6, s[2] + Math.sin(i * 2 + f * 4) * 0.25);
          sm.compose(sv, sq, ss.setScalar(sc * (1 - f * f * 0.6))); smoke.setMatrixAt(i * PUFFS + k, sm);
        }
      });
      smoke.instanceMatrix.needsUpdate = true;
    },
  };
}
