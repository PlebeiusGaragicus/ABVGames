// The countryside around Lindendijk: a ring of dirt roads, pastures full of animals, crop fields, orchards,
// ponds and woods, and a fence at the far border so nobody walks off the edge of the world.
import { THREE, box, cyl, put, mat, partsMesh, clamp, lerp, wrapAngle } from './common.js';
import { decal, decalMat, plant, bake, tmat, textTex, WORLD, CANAL, PLANK, C } from './kit.js';
import { addActor } from './actors.js';
import { animalSound, hear, mayTalk } from './voice.js';
import { NODES, EDGES } from './nav.js';

// The same "random" numbers every time, so the land is the same land every day.
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(1500), rr = (a, b) => a + R() * (b - a), rp = arr => arr[Math.floor(R() * arr.length)];

// ---------- the map ----------
// Dirt roads, as boxes [x1, z1, x2, z2]. A ring road runs round the village, and spokes lead out to the gates.
export const ROADS = [
  [-104, 8.6, -46, 11.9], [-73.6, -46, -70.4, 14.2], [-73.6, 20.8, -70.4, 46], [-73.6, -47.6, 94.6, -44.4], [-73.6, 44.4, 94.6, 47.6], [91.4, -46, 94.6, 46],
  [8.8, -100, 11.8, -10.6], [30.7, 23.9, 33.7, 100], [60.5, 23, 63.5, 44.4], [-45.5, -46, -42.5, -9], [-42.5, -11.5, -38.2, -8.9], [-73.6, 20.9, -40, 23.6],
  [-80, -53, -72, -50.4], [-88, -60, -78, -57.4],
];
// Fenced pastures. `gate` is the side with the gap in the fence, and where along that side it is.
export const PASTURES = {
  sheep: { box: [-66, -94, -22, -52], gate: ['s', -44], grass: 0x86bd58 },
  cows: { box: [38, 50, 70, 95], gate: ['n', 62], grass: 0x7fb650 },
  paddock: { box: [15, -42, 38, -30.5], gate: ['w', -36], grass: 0x8cbf5c },
  pigs: { box: [-69, 30, -60, 43], gate: ['n', -64.5], grass: 0x8a6e4c },
  reds: { box: [-60, 50, -6, 95], gate: ['n', -30], grass: 0x82b955 },
  horses: { box: [16, -94, 58, -52], gate: ['s', 36], grass: 0x88bc5a },
};
// Crop fields and meadows: [kind, x1, z1, x2, z2]
const FIELDS = [
  ['wheat', -18, -94, 6, -52], ['meadow', 62, -94, 80, -50], ['wheat', 82, -96, 104, -72], ['cabbage', -68, -42, -47.5, -14], ['hay', -40, -42, 6, -29],
  ['cabbage', 54, -42, 76, -20], ['flowers', 79, -42, 90, -8], ['orchard', 79.5, -5, 90, 42.5], ['orchard', -40, 37, 28, 43.4], ['cabbage', 34.5, 35.6, 59, 43.4],
  ['flax', -102, -42, -77, -14], ['grove', -102, -12, -77, 6], ['marsh', -102, 24.5, -77, 44], ['wheat', 0, 50, 28, 78], ['meadow', 74, 50, 104, 97],
];
const PONDS = [[71, -74, 6.5], [88, 68, 8], [-90, 34, 5]];
export const MILLS = [[-56, -2, 1.1, 1], [86, -62, -0.5, 0.9], [14, 88, 2.6, 0.9]];
export const FARMS = [[-52, 34, Math.PI, 12, 17, { roof: 'thatch', pitch: 0.6, door: -3.5 }], [72, 36.5, 0, 12, 11, { roof: 'thatch', pitch: 0.62, door: 3.2, wall: 0xe9dcc0 }]];
export const CAMP = [-88, -60];
// Where the roads meet the border fence. The gates stay shut.
export const GATES = [{ x: WORLD.x1, z: 10.25, side: 'w', to: 'TO AMSTERDAM' }, { x: 10.3, z: WORLD.z1, side: 'n', to: 'TO THE SEA' }, { x: 32.2, z: WORLD.z2, side: 's', to: 'TO UTRECHT' }];

// ---------- animals ----------
// Blocky animals with a head that can dip down to graze. Front legs swing together, and so do the back legs.
const SPEC = {
  cow: { r: 0.85, give: 0.12, sp: 0.7, run: 2.4, graze: 1.15, legs: 0.68, flee: 0, calm: 1 },
  sheep: { r: 0.5, give: 0.45, sp: 0.8, run: 4.2, graze: 1.2, legs: 0.4, flee: 3.6 },
  goat: { r: 0.45, give: 0.5, sp: 1.0, run: 4.6, graze: 1.2, legs: 0.5, flee: 3.2 },
  horse: { r: 0.9, give: 0.12, sp: 1.0, run: 5.5, graze: 2.5, legs: 0.98, flee: 0, calm: 1, head0: 0.5 },
  pig: { r: 0.5, give: 0.4, sp: 0.6, run: 3.4, graze: 0.7, legs: 0.3, flee: 2.6 },
  chicken: { r: 0.24, give: 1, sp: 1.0, run: 4.5, graze: 1.25, legs: 0.16, flee: 2.4, hop: 1 },
  goose: { r: 0.3, give: 0.85, sp: 0.9, run: 3.2, graze: 0.9, legs: 0.27, flee: 0, hop: 1, cross: 1 },
  duck: { r: 0.25, give: 1, sp: 0.5, run: 1.6, graze: 0.6, legs: 0, flee: 0, swim: 1 },
  rabbit: { r: 0.2, give: 1, sp: 1.6, run: 6.5, graze: 0.8, legs: 0.1, flee: 6, hop: 1, shy: 1 },
  deer: { r: 0.6, give: 0.6, sp: 1.1, run: 7.5, graze: 2.3, legs: 0.8, flee: 11, shy: 1, head0: 0.45 },
  dog: { r: 0.34, give: 0.8, sp: 1.6, run: 5, graze: 0.5, legs: 0.35, flee: 0 },
};
const COATS = [0x7a4a26, 0x3a2a1c, 0xd9d2c4, 0x9a6a3a, 0x6a6660];
export function beast(kind, o = {}) {
  const g = new THREE.Group(), u = g.userData = { kind };
  const piv = (x, y, z, parts) => { const p = new THREE.Group(); p.position.set(x, y, z); p.add(partsMesh(parts)); g.add(p); return p; };
  const legs = (h, zf, zb, x, w, c) => {
    const pair = z => piv(0, h, z, [[w, h, w, c, -x, -h / 2, 0], [w, h, w, c, x, -h / 2, 0]]);
    u.front = pair(zf); u.back = pair(zb);
  };
  const K = 0x1c1a1a, WH = 0xf4efe2, PINK = 0xe8b8a8;
  if (kind === 'cow') {
    if (o.red) {                   // a red-and-white cow
      const B = 0x8a4a2a;
      g.add(partsMesh([[0.76, 0.8, 1.9, B, 0, 1.05, 0], [0.78, 0.5, 0.6, WH, 0, 1.22, -0.2], [0.3, 0.16, 0.3, PINK, 0, 0.6, -0.5], [0.07, 0.7, 0.07, B, 0, 1.0, -1.0]]));
      u.head = piv(0, 1.25, 0.9, [[0.36, 0.38, 0.5, B, 0, -0.05, 0.22], [0.42, 0.44, 0.55, B, 0, -0.05, 0.7], [0.2, 0.46, 0.5, WH, 0, -0.05, 0.74], [0.3, 0.2, 0.16, PINK, 0, -0.16, 1.02], [0.08, 0.2, 0.08, 0xe8e0c8, -0.2, 0.26, 0.55], [0.08, 0.2, 0.08, 0xe8e0c8, 0.2, 0.26, 0.55]]);
      legs(0.68, 0.6, -0.7, 0.25, 0.18, B);
    } else {                       // a Lakenvelder: black with a white belt, an old Dutch breed
      g.add(partsMesh([[0.75, 0.8, 0.6, K, 0, 1.05, 0.62], [0.77, 0.82, 0.7, WH, 0, 1.05, -0.03], [0.75, 0.8, 0.6, K, 0, 1.05, -0.65], [0.3, 0.16, 0.3, PINK, 0, 0.6, -0.5], [0.07, 0.7, 0.07, K, 0, 1.0, -1.0]]));
      u.head = piv(0, 1.25, 0.9, [[0.36, 0.38, 0.5, K, 0, -0.05, 0.22], [0.42, 0.44, 0.55, K, 0, -0.05, 0.7], [0.3, 0.2, 0.16, PINK, 0, -0.16, 1.02], [0.08, 0.2, 0.08, 0xe8e0c8, -0.2, 0.26, 0.55], [0.08, 0.2, 0.08, 0xe8e0c8, 0.2, 0.26, 0.55]]);
      legs(0.68, 0.6, -0.7, 0.25, 0.18, K);
    }
  } else if (kind === 'sheep') {
    const wool = o.black ? 0x3a3632 : 0xf1ead8, D = o.black ? 0x1c1a1a : 0x3a3028;
    g.add(partsMesh([[0.62, 0.55, 0.95, wool, 0, 0.66, 0], [0.5, 0.2, 0.7, wool, 0, 0.98, -0.02], [0.16, 0.16, 0.14, wool, 0, 0.7, -0.52]]));
    u.head = piv(0, 0.82, 0.42, [[0.28, 0.3, 0.36, D, 0, 0, 0.2], [0.34, 0.14, 0.2, wool, 0, 0.16, 0.08], [0.44, 0.07, 0.07, D, 0, 0.06, 0.1]]);
    legs(0.4, 0.32, -0.32, 0.2, 0.1, D);
  } else if (kind === 'goat') {
    const Cc = o.coat ?? 0xd9c9a0;
    g.add(partsMesh([[0.44, 0.48, 0.9, Cc, 0, 0.74, 0], [0.08, 0.2, 0.08, Cc, 0, 0.95, -0.5]]));
    u.head = piv(0, 0.98, 0.42, [[0.2, 0.3, 0.26, Cc, 0, 0.02, 0.08], [0.24, 0.26, 0.38, Cc, 0, 0.12, 0.26], [0.06, 0.26, 0.06, 0x5e3d22, -0.08, 0.36, 0.1], [0.06, 0.26, 0.06, 0x5e3d22, 0.08, 0.36, 0.1], [0.08, 0.18, 0.06, 0xf4efe2, 0, -0.08, 0.4]]);
    legs(0.5, 0.32, -0.32, 0.15, 0.09, Cc);
  } else if (kind === 'horse') {
    const Cc = o.coat ?? COATS[0], M = 0x2a1c12;
    g.add(partsMesh([[0.7, 0.8, 1.9, Cc, 0, 1.35, 0], [0.14, 0.9, 0.14, M, 0, 1.2, -1.0]]));
    u.head = piv(0, 1.6, 0.8, [[0.36, 1.1, 0.44, Cc, 0, 0.45, 0], [0.3, 0.72, 0.36, Cc, 0, 1.05, 0.18], [0.1, 0.9, 0.12, M, 0, 0.5, -0.26], [0.08, 0.14, 0.08, Cc, -0.1, 1.2, -0.02], [0.08, 0.14, 0.08, Cc, 0.1, 1.2, -0.02]]);
    legs(0.98, 0.75, -0.75, 0.24, 0.2, Cc);
  } else if (kind === 'pig') {
    const P = o.spot ? 0xd9a89a : 0xe8a8a0, DP = 0xd88a84;
    g.add(partsMesh([[0.5, 0.45, 0.9, P, 0, 0.5, 0], [0.06, 0.06, 0.12, DP, 0, 0.62, -0.5], ...(o.spot ? [[0.52, 0.3, 0.3, 0x4a3a34, 0, 0.56, -0.15]] : [])]));
    u.head = piv(0, 0.54, 0.44, [[0.4, 0.38, 0.32, P, 0, 0, 0.14], [0.2, 0.16, 0.1, DP, 0, -0.04, 0.34], [0.1, 0.12, 0.05, DP, -0.15, 0.22, 0.1], [0.1, 0.12, 0.05, DP, 0.15, 0.22, 0.1]]);
    legs(0.3, 0.3, -0.3, 0.15, 0.12, DP);
  } else if (kind === 'chicken') {
    const Cc = o.coat ?? 0xfaf6ea, OR = 0xf2a93b;
    g.add(partsMesh([[0.3, 0.28, 0.42, Cc, 0, 0.3, 0], [0.1, 0.22, 0.1, Cc, 0, 0.44, -0.24], [0.04, 0.16, 0.04, OR, -0.07, 0.08, 0], [0.04, 0.16, 0.04, OR, 0.07, 0.08, 0]]));
    u.head = piv(0, 0.42, 0.18, [[0.18, 0.22, 0.18, Cc, 0, 0.1, 0.02], [0.06, 0.05, 0.1, OR, 0, 0.08, 0.15], [0.05, o.rooster ? 0.16 : 0.08, 0.12, 0xd0342c, 0, o.rooster ? 0.27 : 0.23, 0.02]]);
  } else if (kind === 'goose') {
    const Wc = 0xfaf6ea, OR = 0xf2a93b;
    g.add(partsMesh([[0.3, 0.3, 0.55, Wc, 0, 0.42, 0], [0.2, 0.16, 0.2, Wc, 0, 0.5, -0.32], [0.06, 0.27, 0.06, OR, -0.08, 0.135, 0], [0.06, 0.27, 0.06, OR, 0.08, 0.135, 0]]));
    u.head = piv(0, 0.5, 0.24, [[0.1, 0.5, 0.1, Wc, 0, 0.25, 0], [0.14, 0.12, 0.2, Wc, 0, 0.52, 0.06], [0.08, 0.06, 0.14, OR, 0, 0.5, 0.22]]);
  } else if (kind === 'duck') {
    g.add(partsMesh([[0.22, 0.16, 0.36, 0x8a6a4a, 0, 0.08, 0], [0.12, 0.1, 0.1, 0x6a5038, 0, 0.14, -0.2]]));
    u.head = piv(0, 0.16, 0.14, [[0.13, 0.14, 0.14, o.drake ? 0x2f6b3a : 0x7a5c3e, 0, 0.07, 0.02], [0.08, 0.04, 0.1, 0xf2c94c, 0, 0.05, 0.13]]);
  } else if (kind === 'rabbit') {
    const Cc = o.coat ?? 0xb89a7a;
    g.add(partsMesh([[0.2, 0.2, 0.34, Cc, 0, 0.18, 0], [0.1, 0.1, 0.08, 0xfaf6ea, 0, 0.2, -0.2], [0.07, 0.1, 0.16, Cc, -0.08, 0.05, -0.08], [0.07, 0.1, 0.16, Cc, 0.08, 0.05, -0.08], [0.05, 0.1, 0.05, Cc, -0.06, 0.05, 0.12], [0.05, 0.1, 0.05, Cc, 0.06, 0.05, 0.12]]));
    u.head = piv(0, 0.3, 0.14, [[0.16, 0.16, 0.18, Cc, 0, 0.02, 0.04], [0.05, 0.24, 0.04, Cc, -0.05, 0.2, 0], [0.05, 0.24, 0.04, Cc, 0.05, 0.2, 0]]);
  } else if (kind === 'deer') {
    const Cc = 0xb0804a, AN = 0xe8e0c8;
    g.add(partsMesh([[0.48, 0.52, 1.25, Cc, 0, 1.06, 0], [0.12, 0.16, 0.1, 0xfaf6ea, 0, 1.2, -0.66]]));
    u.head = piv(0, 1.26, 0.56, [[0.22, 0.75, 0.26, Cc, 0, 0.3, 0], [0.24, 0.26, 0.46, Cc, 0, 0.7, 0.14], ...(o.stag ? [[0.05, 0.4, 0.05, AN, -0.12, 1.0, 0], [0.05, 0.4, 0.05, AN, 0.12, 1.0, 0], [0.24, 0.05, 0.05, AN, -0.22, 1.08, 0], [0.24, 0.05, 0.05, AN, 0.22, 1.08, 0]] : [[0.07, 0.14, 0.05, Cc, -0.12, 0.88, 0], [0.07, 0.14, 0.05, Cc, 0.12, 0.88, 0]])]);
    legs(0.8, 0.5, -0.5, 0.16, 0.1, Cc);
  } else if (kind === 'dog') {
    const Cc = o.coat ?? 0x26262c;
    g.add(partsMesh([[0.3, 0.32, 0.75, Cc, 0, 0.5, 0], [0.32, 0.2, 0.3, 0xf4efe2, 0, 0.44, 0.2], [0.07, 0.3, 0.07, Cc, 0, 0.72, -0.42]]));
    u.head = piv(0, 0.68, 0.4, [[0.26, 0.26, 0.3, Cc, 0, 0.04, 0.08], [0.14, 0.12, 0.16, 0xf4efe2, 0, -0.02, 0.28], [0.08, 0.14, 0.06, Cc, -0.12, 0.2, 0.02], [0.08, 0.14, 0.06, Cc, 0.12, 0.2, 0.02]]);
    legs(0.35, 0.28, -0.28, 0.11, 0.09, Cc);
  }
  if (o.s) g.scale.setScalar(o.s);
  return g;
}

// One animal with a mind of its own. It grazes, wanders about its field, sleeps at night, and gets out of your way.
class Animal {
  constructor(scene, kind, zone, o = {}) {
    const sp = SPEC[kind], s = o.s ?? 1;
    Object.assign(this, { kind, zone, sp, s, r: sp.r * s, give: Math.min(1, sp.give + (s < 0.8 ? 0.4 : 0)), level: 0, on: true, st: 'idle', t: rr(0, 6), ph: rr(0, 6), fleeT: 0, crossT: 0, voiceT: rr(2, 30), nod: 0 });
    this.g = beast(kind, o); scene.add(this.g);
    [this.x, this.z] = this.spot(); this.tx = this.x; this.tz = this.z; this.rot = rr(0, 6.28);
    addActor(this);
  }
  spot() {
    const z = this.zone;
    if (z.length === 3) { const a = rr(0, 6.28), d = Math.sqrt(R()) * (z[2] - 0.8); return [z[0] + Math.cos(a) * d, z[1] + Math.sin(a) * d]; }
    return [rr(z[0] + 1.2, z[2] - 1.2), rr(z[1] + 1.2, z[3] - 1.2)];
  }
  keepIn() {
    const z = this.zone;
    if (z.length === 3) { const dx = this.x - z[0], dz = this.z - z[1], d = Math.hypot(dx, dz), m = z[2] - 0.6; if (d > m) { this.x = z[0] + dx / d * m; this.z = z[1] + dz / d * m; } }
    else { this.x = clamp(this.x, z[0] + 0.9, z[2] - 0.9); this.z = clamp(this.z, z[1] + 0.9, z[3] - 0.9); }
  }
  push(dx, dz) { this.x += dx; this.z += dz; this.keepIn(); }
  cry(vol = 0.3, d = 0) { animalSound(this.kind, vol * hear(d, 26)); this.nod = 0.5; this.voiceT = rr(14, 40); }
  bump(speed) {
    if (this.st === 'sleep') this.st = 'idle';
    this.cry(0.36);
    if (this.sp.cross) { this.crossT = 4; this.st = 'chase'; }          // geese do not run away. They come after you!
    else if (speed > 1.2 || this.sp.flee) this.runFrom(this.px, this.pz, this.sp.calm ? 1.6 : 2.6);
  }
  runFrom(px, pz, secs) {
    const dx = this.x - px, dz = this.z - pz, d = Math.hypot(dx, dz) || 1, far = this.sp.shy ? 14 : 7;
    this.tx = this.x + dx / d * far + rr(-3, 3); this.tz = this.z + dz / d * far + rr(-3, 3); this.st = 'flee'; this.fleeT = secs;
  }
  update(dt, t, c) {
    const sp = this.sp, g = this.g, u = g.userData, dpx = c.px - this.x, dpz = c.pz - this.z, pd = Math.hypot(dpx, dpz);
    this.px = c.px; this.pz = c.pz;
    const night = c.hour >= 21.5 || c.hour < 5.4;
    if (night && this.st !== 'flee' && this.st !== 'sleep' && !sp.swim) { this.st = 'sleep'; }
    if (!night && this.st === 'sleep') { this.st = 'idle'; this.t = rr(0, 3); }
    // timid animals bolt when you run at them
    if (sp.flee && c.me && pd < sp.flee && this.st !== 'flee' && this.st !== 'sleep' && (sp.shy ? c.pv > 0.5 : c.pv > 5)) { this.runFrom(c.px, c.pz, 2.4); if (mayTalk(t, 0.5)) this.cry(0.3, pd); }
    let moving = 0, headDown = 0;
    if (this.st === 'sleep') headDown = 0.5;
    else if (this.st === 'idle' || this.st === 'graze') {
      this.t -= dt; headDown = this.st === 'graze' ? 1 : 0;
      if (this.t <= 0) {
        const k = R();
        if (k < 0.45) { this.st = 'graze'; this.t = rr(3, 9); }
        else if (k < 0.6) { this.st = 'idle'; this.t = rr(1.5, 4); }
        else { this.st = 'walk'; const a = rr(0, 6.28), d = rr(2, 9); this.tx = this.x + Math.cos(a) * d; this.tz = this.z + Math.sin(a) * d; }
      }
    } else if (this.st === 'chase') {
      this.crossT -= dt; this.tx = c.px; this.tz = c.pz;
      if (this.crossT <= 0 || pd > 9) { this.st = 'idle'; this.t = 1; }
    }
    if (this.st === 'walk' || this.st === 'flee' || this.st === 'chase') {
      const dx = this.tx - this.x, dz = this.tz - this.z, d = Math.hypot(dx, dz), v = this.st === 'walk' ? sp.sp : sp.run;
      if (this.st === 'flee') { this.fleeT -= dt; if (this.fleeT <= 0) { this.st = 'idle'; this.t = rr(0.5, 2); } }
      if (d < 0.4 && this.st !== 'chase') { if (this.st === 'walk') { this.st = R() < 0.6 ? 'graze' : 'idle'; this.t = rr(2, 7); } }
      else if (d > 0.4) {
        const bx = this.x, bz = this.z;
        this.x += dx / d * v * dt; this.z += dz / d * v * dt; this.keepIn();
        if (Math.hypot(this.x - bx, this.z - bz) < v * dt * 0.3 && this.st !== 'chase') { this.st = 'idle'; this.t = rr(0.5, 2); }   // it has reached the fence
        this.rot += wrapAngle(Math.atan2(dx, dz) - this.rot) * Math.min(1, dt * (this.st === 'walk' ? 3 : 8));
        moving = v / sp.sp; this.ph += dt * (4 + v * 2.2);
      }
    }
    // a moo, a baa or a cluck now and then, when you are close enough to hear it
    this.voiceT -= dt;
    if (this.voiceT <= 0) { if (c.me && pd < 20 && this.st !== 'sleep' && mayTalk(t, 1.6)) this.cry(0.26, pd); else this.voiceT = rr(6, 30); }
    this.nod = Math.max(0, this.nod - dt);
    // draw it
    const lie = this.st === 'sleep' && sp.legs > 0.2 ? sp.legs * 0.62 * this.s : 0;
    let y = sp.swim ? 0.045 + Math.sin(t * 2 + this.ph) * 0.012 : -lie;
    if (moving && sp.hop) y += Math.abs(Math.sin(this.ph * (this.kind === 'rabbit' ? 1 : 1.6))) * (this.kind === 'rabbit' ? 0.22 : 0.05);
    else if (moving > 1.5) y += Math.abs(Math.sin(this.ph)) * 0.07;
    g.position.set(this.x, y, this.z); g.rotation.y = this.rot;
    const sw = moving ? Math.sin(this.ph) * Math.min(0.8, 0.35 + moving * 0.12) : 0;
    if (u.front) { u.front.rotation.x = lie ? -1.35 : sw; u.back.rotation.x = lie ? 1.35 : -sw; }
    const want = (sp.head0 ?? 0) + headDown * sp.graze + (headDown === 1 ? Math.sin(t * 5 + this.ph) * 0.07 : 0) - (this.nod > 0 ? 0.5 * Math.sin(this.nod / 0.5 * Math.PI) : 0);
    u.head.rotation.x += (want - u.head.rotation.x) * Math.min(1, dt * 4);
    if (this.kind === 'goose' && this.st === 'chase') u.head.rotation.x = 0.9;      // neck out, hissing
  }
}

export function buildCountry(scene, W, col, colAt, round) {
  const land = new THREE.Group(), things = new THREE.Group(); scene.add(land, things);
  const { WOOD, DARK, STONE, IRON, BEAM } = C;
  const X1 = WORLD.x1, X2 = WORLD.x2, Z1 = WORLD.z1, Z2 = WORLD.z2;
  const taken = [];                // boxes where no wild tree, bush or rock may grow
  const keep = (x1, z1, x2, z2, m = 0) => taken.push([x1 - m, z1 - m, x2 + m, z2 + m]);
  const free = (x, z, m = 0) => !taken.some(b => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m);
  keep(-41, -29, 76, 36.6); keep(-140, 12.6, 34, 22.2);      // the village itself, and the canal
  for (const r of ROADS) keep(...r, 0.8);
  for (const [x, z, , s] of MILLS) keep(x - 7 * s, z - 7 * s, x + 7 * s, z + 7 * s);
  for (const [x, z, , w, d] of FARMS) keep(x - w / 2 - 1.5, z - d / 2 - 1.5, x + w / 2 + 1.5, z + d / 2 + 1.5);
  // nothing wild may grow on the ways the villagers walk (nav.js)
  for (const [a, b] of EDGES) {
    const [ax, az] = NODES[a], [bx, bz] = NODES[b], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.6);
    for (let i = 0; i <= n; i++) { const x = lerp(ax, bx, i / n), z = lerp(az, bz, i / n); keep(x - 1.1, z - 1.1, x + 1.1, z + 1.1); }
  }

  // ---------- roads ----------
  const DIRT = decalMat(0xb0905e, 3);
  for (const [x1, z1, x2, z2] of ROADS) land.add(decal(x2 - x1, z2 - z1, DIRT, (x1 + x2) / 2, (z1 + z2) / 2, 3));
  const RUT = decalMat(0x9a7c50, 4);                // wheel ruts on the long roads
  for (const [x1, z1, x2, z2] of ROADS.slice(0, 8)) {
    const along = x2 - x1 > z2 - z1;
    for (const s of [-0.7, 0.7]) land.add(along ? decal(x2 - x1 - 1, 0.28, RUT, (x1 + x2) / 2, (z1 + z2) / 2 + s, 4) : decal(0.28, z2 - z1 - 1, RUT, (x1 + x2) / 2 + s, (z1 + z2) / 2, 4));
  }

  // ---------- fences ----------
  const rail = (g, x1, z1, x2, z2, ys, postH, step, color = WOOD, pcol = DARK, th = 0.09) => {
    const len = Math.hypot(x2 - x1, z2 - z1), alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1), n = Math.max(1, Math.round(len / step));
    for (const y of ys) put(g, box(alongX ? len : th, 0.11, alongX ? th : len, color), (x1 + x2) / 2, y, (z1 + z2) / 2);
    for (let i = 0; i <= n; i++) put(g, box(0.16, postH, 0.16, pcol), lerp(x1, x2, i / n), postH / 2, lerp(z1, z2, i / n));
    alongX ? col(Math.min(x1, x2), z1 - 0.12, Math.max(x1, x2), z1 + 0.12) : col(x1 - 0.12, Math.min(z1, z2), x1 + 0.12, Math.max(z1, z2));
  };
  const fence = (x1, z1, x2, z2) => rail(things, x1, z1, x2, z2, [0.45, 0.9], 1.15, 2.6);
  // A fence with one gap in it. Two tall posts and a gate that stands open mark the way in.
  const pen = ([x1, z1, x2, z2], [side, at], GW = 3.4) => {
    const sides = { n: [x1, z1, x2, z1], s: [x1, z2, x2, z2], w: [x1, z1, x1, z2], e: [x2, z1, x2, z2] };
    for (const k in sides) {
      const [ax, az, bx, bz] = sides[k];
      if (k !== side) { fence(ax, az, bx, bz); continue; }
      const alongX = k === 'n' || k === 's';
      if (alongX) { fence(ax, az, at - GW / 2, az); fence(at + GW / 2, az, bx, az); } else { fence(ax, az, ax, at - GW / 2); fence(ax, at + GW / 2, ax, bz); }
      for (const s of [-1, 1]) put(things, box(0.24, 1.9, 0.24, DARK), alongX ? at + s * GW / 2 : ax, 0.95, alongX ? az : at + s * GW / 2);
      const leaf = new THREE.Group(), into = k === 'n' || k === 'w' ? 1 : -1;       // the gate leaf, swung open into the field
      for (const y of [0.4, 0.75, 1.1]) put(leaf, box(GW - 0.5, 0.1, 0.07, WOOD), (GW - 0.5) / 2, y, 0);
      put(leaf, box(GW - 0.4, 0.09, 0.06, WOOD), (GW - 0.5) / 2, 0.75, 0.01).rotation.z = 0.24;
      leaf.position.set(alongX ? at - GW / 2 : ax, 0, alongX ? az : at - GW / 2);
      leaf.rotation.y = alongX ? -into * 1.25 : (into > 0 ? -0.3 : Math.PI + 0.3) ; things.add(leaf);
    }
  };

  // ---------- pastures ----------
  for (const k in PASTURES) {
    const p = PASTURES[k], [x1, z1, x2, z2] = p.box;
    land.add(decal(x2 - x1, z2 - z1, decalMat(p.grass, 1), (x1 + x2) / 2, (z1 + z2) / 2, 1));
    pen(p.box, p.gate); keep(x1, z1, x2, z2, 1.2);
  }
  // a drinking trough and an open shed in every big field
  const trough = (x, z) => { put(things, box(2.2, 0.5, 0.7, 0x7a5230), x, 0.25, z); put(things, box(2.0, 0.04, 0.5, 0x4aa3d9), x, 0.5, z); colAt(x, z, 2.2, 0.7); };
  const shed = (x, z, w = 5, d = 3.4) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { put(things, box(0.2, 2.4, 0.2, DARK), x + sx * (w / 2 - 0.1), 1.2, z + sz * (d / 2 - 0.1)); colAt(x + sx * (w / 2 - 0.1), z + sz * (d / 2 - 0.1), 0.3, 0.3); }
    put(things, box(w + 0.8, 0.3, d + 1, tmat('thatch', 0xb09a62)), x, 2.6, z).rotation.x = 0.16;
    put(things, box(w - 0.4, 0.3, d - 0.6, 0xdcc36a), x, 0.15, z);            // straw to lie on
  };
  trough(-60, -55); shed(-28, -90); trough(22, -55); shed(52, -90); trough(20, -33); trough(-54, 53); shed(-12, 90); trough(44, 53); shed(64, 90);
  // the pigsty at Teun's farm
  put(things, box(2.6, 1.0, 1.8, tmat('planks', 0x8a6a45)), -66.5, 0.5, 41.6); put(things, box(3.0, 0.1, 2.2, tmat('thatch', 0xb09a62)), -66.5, 1.1, 41.6).rotation.x = -0.14;
  put(things, box(1.4, 0.18, 0.4, DARK), -62.4, 0.09, 32); colAt(-66.5, 41.6, 2.6, 1.8);

  // ---------- fields ----------
  const rows = (x1, z1, x2, z2, step, h, colors, w = 0.5) => {
    const along = x2 - x1 >= z2 - z1; let i = 0;
    if (along) for (let z = z1 + 1; z < z2 - 0.6; z += step) put(things, box(x2 - x1 - 1.6, h, w, colors[i++ % colors.length]), (x1 + x2) / 2, h / 2, z).castShadow = false;
    else for (let x = x1 + 1; x < x2 - 0.6; x += step) put(things, box(w, h, z2 - z1 - 1.6, colors[i++ % colors.length]), x, h / 2, (z1 + z2) / 2).castShadow = false;
  };
  const cabbages = [], flowers = [], tufts = [], reeds = [], rocks = [], stooks = [];
  const FLOWER = [0xe2463c, 0xf2c94c, 0xf4f1e6, 0xb05ac8, 0x5a8ae0, 0xf08ab0, 0xf2903c];
  const bloom = (x, z) => flowers.push([x, 0.2 + R() * 0.12, z, 0.7 + R() * 0.7, rp(FLOWER)]);
  const scarecrow = (x, z, rot) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = rot; things.add(g);
    put(g, box(0.1, 2.2, 0.1, DARK), 0, 1.1, 0); put(g, box(1.7, 0.09, 0.09, DARK), 0, 1.55, 0);
    put(g, box(0.62, 0.7, 0.3, 0x8a3a2a), 0, 1.3, 0); for (const s of [-1, 1]) put(g, box(0.5, 0.24, 0.26, 0x8a3a2a), s * 0.56, 1.55, 0);
    put(g, box(0.4, 0.4, 0.4, 0xe0b55a), 0, 1.92, 0); put(g, box(0.8, 0.05, 0.8, 0xdcc36a), 0, 2.14, 0); put(g, box(0.42, 0.18, 0.42, 0xdcc36a), 0, 2.24, 0);
    for (const s of [-1, 1]) put(g, box(0.07, 0.07, 0.02, 0x222233), s * 0.09, 1.96, 0.21);
    round(x, z, 0.3);
  };
  const haystack = (x, z, s = 1) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(1.5 * s, 2.5 * s, 8), mat(0xd9c36a)); m.castShadow = true; put(things, m, x, 1.25 * s, z);
    put(things, cyl(1.5 * s, 0.5 * s, 0xcfb85c, 8), x, 0.25 * s, z); round(x, z, 1.4 * s); keep(x - 2, z - 2, x + 2, z + 2);
  };
  for (const [kind, x1, z1, x2, z2] of FIELDS) {
    const w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
    if (kind !== 'grove' && kind !== 'marsh' && kind !== 'meadow') keep(x1, z1, x2, z2, 0.6);
    if (kind === 'wheat') {
      land.add(decal(w, d, decalMat(0xcdaa45, 1), cx, cz, 1)); rows(x1, z1, x2, z2, 1.5, 0.62, [0xdcbc4e, 0xd2b044, 0xe2c458], 0.8);
      scarecrow(cx + rr(-3, 3), cz + rr(-3, 3), rr(0, 6));
      for (let i = 0; i < 5; i++) stooks.push([x1 + 2 + R() * (w - 4), z1 + 2 + R() * (d - 4)]);
    } else if (kind === 'flax') {
      land.add(decal(w, d, decalMat(0x6f9c62, 1), cx, cz, 1)); rows(x1, z1, x2, z2, 1.4, 0.45, [0x6d9fd6, 0x7babde, 0x648fca], 0.75);
    } else if (kind === 'cabbage') {
      land.add(decal(w, d, decalMat(0x7d5d3c, 1), cx, cz, 1));
      const along = w >= d; let n = 0;
      for (let a = (along ? z1 : x1) + 1.2; a < (along ? z2 : x2) - 0.8; a += 1.9, n++) {
        const leek = n % 4 === 3;
        if (leek) { along ? put(things, box(w - 2, 0.5, 0.16, 0x6fbf4a), cx, 0.25, a) : put(things, box(0.16, 0.5, d - 2, 0x6fbf4a), a, 0.25, cz); continue; }
        for (let b = (along ? x1 : z1) + 1.2; b < (along ? x2 : z2) - 0.8; b += 1.15) cabbages.push([along ? b : a, 0.2, along ? a : b, 0.85 + R() * 0.35, rp([0x8fc46a, 0x7fb85c, 0x9acb72, 0x6fae5a])]);
      }
      scarecrow(cx, cz, rr(0, 6));
    } else if (kind === 'hay') {
      land.add(decal(w, d, decalMat(0xb5c96e, 1), cx, cz, 1));
      for (let i = 0; i < 6; i++) haystack(x1 + 4 + i * (w - 8) / 5 + rr(-1.2, 1.2), cz + (i % 2 ? 3 : -3) + rr(-0.6, 0.6), rr(0.8, 1.0));
    } else if (kind === 'flowers' || kind === 'meadow' || kind === 'grove' || kind === 'marsh') {
      land.add(decal(w, d, decalMat(kind === 'marsh' ? 0x6f9f58 : kind === 'grove' ? 0x7cb558 : 0x8cc060, 1), cx, cz, 1));
      const n = Math.round(w * d * (kind === 'flowers' ? 0.55 : kind === 'marsh' ? 0.05 : 0.16));
      for (let i = 0; i < n; i++) bloom(x1 + 0.6 + R() * (w - 1.2), z1 + 0.6 + R() * (d - 1.2));
    } else if (kind === 'orchard') {
      land.add(decal(w, d, decalMat(0x86bd5a, 1), cx, cz, 1));
      const along = w >= d;
      if (along) for (let x = x1 + 2; x < x2 - 1; x += 6.3) { plant('apple', x, cz, rr(0.95, 1.15)); round(x, cz, 0.3); }
      else for (let z = z1 + 3; z < z2 - 2; z += 6.2) for (const x of [x1 + 2.4, x2 - 2.6]) { plant('apple', x, z, rr(0.95, 1.2)); round(x, z, 0.3); }
      for (let i = 0; i < w * d * 0.06; i++) bloom(x1 + R() * w, z1 + R() * d);
    }
  }
  // beehives in the flower meadow: straw skeps on a bench
  for (const [bx, bz] of [[84.5, -26], [84.5, -16]]) {
    put(things, box(3.2, 0.1, 0.7, WOOD), bx, 0.5, bz); for (const s of [-1.4, 1.4]) put(things, box(0.1, 0.5, 0.6, DARK), bx + s, 0.25, bz);
    for (const s of [-1, 0, 1]) { put(things, cyl(0.34, 0.34, 0xd9b55a, 9, 0.26), bx + s, 0.72, bz); put(things, cyl(0.26, 0.2, 0xd9b55a, 9, 0.1), bx + s, 0.98, bz); put(things, box(0.1, 0.07, 0.04, 0x2a1c12), bx + s, 0.62, bz + 0.33); }
    colAt(bx, bz, 3.2, 0.8); keep(bx - 2, bz - 1, bx + 2, bz + 1);
  }

  // ---------- ponds ----------
  const waterM = decalMat(0x4a8fa8, 3), mudM = decalMat(0x6b8a4e, 2), padM = decalMat(0x4f9a4a, 5);
  for (const [x, z, r] of PONDS) {
    const disc = (rad, m, layer) => { const c = new THREE.Mesh(new THREE.CircleGeometry(rad, 22), m); c.rotation.x = -Math.PI / 2; c.position.set(x, 0.012 + layer * 0.012, z); c.receiveShadow = true; land.add(c); };
    disc(r + 1.3, mudM, 2); disc(r, waterM, 3);
    for (let i = 0; i < 7; i++) { const a = rr(0, 6.28), d = rr(0.2, 0.75) * r, c = new THREE.Mesh(new THREE.CircleGeometry(rr(0.25, 0.42), 7), padM); c.rotation.x = -Math.PI / 2; c.position.set(x + Math.cos(a) * d, 0.012 + 5 * 0.012, z + Math.sin(a) * d); land.add(c); }
    for (let i = 0; i < 46; i++) { const a = rr(0, 6.28), d = r + rr(-0.5, 1.2); if (i % 5) reeds.push([x + Math.cos(a) * d, z + Math.sin(a) * d, rr(0.8, 1.5)]); }
    round(x, z, r - 0.5); keep(x - r - 2, z - r - 2, x + r + 2, z + r + 2);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + rr(0, 0.8); plant('willow', x + Math.cos(a) * (r + 2.6), z + Math.sin(a) * (r + 2.6), rr(0.8, 1.05)); round(x + Math.cos(a) * (r + 2.6), z + Math.sin(a) * (r + 2.6), 0.4); }
  }
  // reeds along the canal out in the fields
  for (let x = -100; x < -44; x += 1.3) for (const z of [CANAL.z1 - 0.5, CANAL.z2 + 0.5]) if (R() < 0.5 && Math.abs(x - PLANK.x) > 3.4) reeds.push([x, z + rr(-0.2, 0.2), rr(0.7, 1.3)]);

  // ---------- the plank bridge over the canal, west of the village ----------
  {
    const g = new THREE.Group(); g.position.set(PLANK.x, 0, (CANAL.z1 + CANAL.z2) / 2); things.add(g);
    const L = CANAL.z2 - CANAL.z1 + 1.4, w = PLANK.w;
    for (let i = 0; i < 14; i++) put(g, box(w, 0.1, L / 14 - 0.05, i % 2 ? 0x8a5a33 : 0x7d5230), 0, 0.09, -L / 2 + (i + 0.5) * L / 14);
    for (const s of [-1, 1]) {
      put(g, box(0.2, 0.24, L, DARK), s * (w / 2 - 0.1), -0.06, 0);
      for (const y of [0.55, 1.0]) put(g, box(0.09, 0.1, L, WOOD), s * (w / 2 - 0.06), y, 0);
      for (const z of [-L / 2 + 0.1, -L / 6, L / 6, L / 2 - 0.1]) { put(g, box(0.18, 1.3, 0.18, DARK), s * (w / 2 - 0.06), 0.55, z); put(g, box(0.22, 1.5, 0.22, DARK), s * (w / 2 - 0.1), -0.7, z); }
      col(PLANK.x + s * (w / 2 - 0.06) - 0.1, CANAL.z1 - 0.7, PLANK.x + s * (w / 2 - 0.06) + 0.1, CANAL.z2 + 0.7);
    }
  }

  // ---------- the woodcutter's camp, in the north-west woods ----------
  {
    const [cx, cz] = CAMP;
    land.add(decal(11, 9, decalMat(0x9a8358, 2), cx, cz, 2)); keep(cx - 6.5, cz - 5.5, cx + 6.5, cz + 5.5);
    put(things, box(3.4, 2.2, 2.8, tmat('planks', 0x6a4a32)), cx - 3, 1.1, cz - 2.6); put(things, box(4.2, 0.2, 3.6, tmat('thatch', 0xb09a62)), cx - 3, 2.5, cz - 2.6).rotation.x = 0.2;
    put(things, box(0.9, 1.7, 0.08, DARK), cx - 3, 0.85, cz - 1.17); colAt(cx - 3, cz - 2.6, 3.4, 2.8);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6 - r; i++) put(things, cyl(0.2, 2.2, rp([0x8a5a33, 0x7a5230, 0x9a6a3a]), 7), cx + 3.2, 0.2 + r * 0.36, cz - 3.4 + i * 0.42 + r * 0.21).rotation.z = Math.PI / 2;
    colAt(cx + 3.2, cz - 2.4, 2.3, 2.7);
    put(things, cyl(0.5, 0.6, 0x7a5230, 10), cx + 0.6, 0.3, cz + 0.6); round(cx + 0.6, cz + 0.6, 0.5);                       // the chopping block
    for (const [sx, sz] of [[-4.6, 2.6], [4.4, 3.4], [1.8, 3.8], [-1.6, 3.4]]) { put(things, cyl(0.42, 0.34, 0x7a5a3a, 9), cx + sx, 0.17, cz + sz); put(things, cyl(0.38, 0.02, 0xd9b77c, 9), cx + sx, 0.35, cz + sz); round(cx + sx, cz + sz, 0.42); }
    put(things, cyl(0.6, 0.12, STONE, 9), cx - 0.6, 0.06, cz + 2.2); for (let i = 0; i < 3; i++) put(things, box(0.7, 0.12, 0.12, 0x3a2a1c), cx - 0.6, 0.16, cz + 2.2).rotation.y = i * 1.05;      // a cold campfire
  }

  // ---------- farmyards ----------
  haystack(-43, 26.8, 0.9); haystack(77.2, 28.8, 0.8);
  put(things, cyl(0.75, 0.8, tmat('brick'), 12), -63, 0.4, 27); put(things, cyl(0.82, 0.1, STONE, 12), -63, 0.82, 27); put(things, cyl(0.58, 0.05, 0x1a2f3a, 12), -63, 0.86, 27); round(-63, 27, 0.85);
  for (const s of [-1, 1]) put(things, box(0.12, 2.0, 0.12, DARK), -63 + s * 0.75, 1.0, 27); put(things, box(1.7, 0.1, 0.1, WOOD), -63, 1.95, 27);
  { const g = new THREE.Group(); g.position.set(64.5, 0, 41); g.rotation.y = 0.5; things.add(g);                              // a hay cart at Dirk's farm
    put(g, box(1.5, 0.12, 2.6, WOOD), 0, 0.9, 0); put(g, box(1.4, 0.7, 2.3, 0xd9c36a), 0, 1.3, 0);
    for (const sx of [-0.85, 0.85]) put(g, cyl(0.6, 0.1, DARK, 12), sx, 0.6, -0.3).rotation.z = Math.PI / 2; put(g, box(0.1, 0.1, 2.0, DARK), 0, 0.8, 2.2); colAt(64.5, 41, 2.6, 2.8); }
  keep(62, 38.5, 67.5, 43.5); keep(-65, 25, -61, 29);

  // ---------- the border fence, its gates and signposts ----------
  {
    const palisade = (x1, z1, x2, z2) => rail(things, x1, z1, x2, z2, [0.5, 1.0, 1.5], 1.9, 3, 0x7a5230, DARK, 0.11);
    const gaps = { w: [], n: [], s: [], e: [] };
    for (const g of GATES) gaps[g.side].push(g.side === 'w' || g.side === 'e' ? g.z : g.x);
    const side = (k, a1, a2, fixed) => {
      const cuts = [...gaps[k].map(c => [c - 2.6, c + 2.6]), ...(k === 'w' ? [[CANAL.z1 - 0.4, CANAL.z2 + 0.4]] : [])].sort((p, q) => p[0] - q[0]);
      let a = a1;
      for (const [c1, c2] of cuts) { k === 'w' || k === 'e' ? palisade(fixed, a, fixed, c1) : palisade(a, fixed, c1, fixed); a = c2; }
      k === 'w' || k === 'e' ? palisade(fixed, a, fixed, a2) : palisade(a, fixed, a2, fixed);
    };
    side('w', Z1, Z2, X1); side('e', Z1, Z2, X2); side('n', X1, X2, Z1); side('s', X1, X2, Z2);
    for (const gt of GATES) {
      const g = new THREE.Group(), ns = gt.side === 'n' || gt.side === 's'; g.position.set(gt.x, 0, gt.z); g.rotation.y = ns ? 0 : Math.PI / 2; things.add(g);
      for (const s of [-1, 1]) { put(g, box(0.4, 3.0, 0.4, DARK), s * 2.6, 1.5, 0); put(g, box(0.52, 0.16, 0.52, STONE), s * 2.6, 3.06, 0); }
      for (const s of [-1, 1]) {         // two leaves, shut
        for (const y of [0.3, 0.9, 1.5, 2.0]) put(g, box(2.36, 0.14, 0.1, 0x7a5230), s * 1.25, y, 0);
        for (const dx of [-1.0, 0, 1.0]) put(g, box(0.16, 2.0, 0.12, 0x6a4628), s * 1.25 + dx, 1.1, 0);
        put(g, box(2.7, 0.12, 0.08, 0x5e3d22), s * 1.25, 1.1, 0.06).rotation.z = s * 0.6;
      }
      put(g, box(0.5, 0.1, 0.16, IRON), 0, 1.2, 0.08);
      ns ? col(gt.x - 2.8, gt.z - 0.2, gt.x + 2.8, gt.z + 0.2) : col(gt.x - 0.2, gt.z - 2.8, gt.x + 0.2, gt.z + 2.8);
      // the signpost stands a few steps inside, beside the road
      const inx = gt.side === 'w' ? 5 : 0, inz = gt.side === 'n' ? 5 : gt.side === 's' ? -5 : 0, sx = gt.x + inx + (ns ? 3.2 : 0), sz = gt.z + inz + (ns ? 0 : -3.2);
      put(things, box(0.16, 2.6, 0.16, DARK), sx, 1.3, sz); round(sx, sz, 0.25);
      const sm = new THREE.MeshBasicMaterial({ map: textTex(gt.to, '#e9d7a6', '#4a2f1b', 384, 96, 'bold 40px Georgia') });
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), sm); m.position.set(sx + (ns ? 0 : s * 0.06), 2.2, sz + (ns ? s * 0.06 : 0)); m.rotation.y = ns ? (s > 0 ? 0 : Math.PI) : s * Math.PI / 2; scene.add(m); }
      put(things, box(ns ? 2.0 : 0.1, 0.56, ns ? 0.1 : 2.0, 0x3a2a1c), sx, 2.2, sz);
      gt.pos = [gt.x + inx * 0.4, gt.z + inz * 0.4];
    }
    keep(X1 - 1, Z1 - 1, X1 + 1.6, Z2 + 1); keep(X2 - 1.6, Z1 - 1, X2 + 1, Z2 + 1); keep(X1, Z1 - 1, X2, Z1 + 1.6); keep(X1, Z2 - 1.6, X2, Z2 + 1);
  }

  // ---------- trees ----------
  const trees = [];
  const grow = (kind, x, z, s, m = 2.6) => {
    if (!free(x, z, 0.7) || trees.some(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 < m * m)) return false;
    plant(kind, x, z, s); if (kind !== 'bush') { round(x, z, (kind === 'willow' ? 0.4 : 0.3) * s); trees.push([x, z]); }
    return true;
  };
  const wood = ([x1, z1, x2, z2], n, mix, holes = []) => {
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const x = rr(x1, x2), z = rr(z1, z2);
      if (holes.some(([hx, hz, hr]) => (x - hx) ** 2 + (z - hz) ** 2 < hr * hr)) continue;
      if (grow(mix[Math.floor(R() * mix.length)], x, z, rr(0.85, 1.45), 3.1)) i++;
    }
  };
  wood([-102.5, -98.5, -75, -49], 80, ['pine', 'pine', 'pine', 'oak', 'oak', 'birch'], [[CAMP[0], CAMP[1], 8], [-78, -53, 4]]);
  wood([-102.5, 49, -64.5, 98.5], 105, ['pine', 'pine', 'pine', 'pine', 'birch', 'oak'], [[-84, 74, 9]]);
  wood([-101.5, -11.5, -77.5, 5.5], 22, ['birch', 'birch', 'birch', 'oak']);
  wood([-101.5, 25, -77.5, 43.5], 9, ['willow', 'willow', 'birch'], [[-90, 34, 8]]);
  wood([96.5, -98, 106.5, 98], 26, ['birch', 'oak', 'poplar', 'oak']);
  wood([62.5, -93.5, 79.5, -50.5], 7, ['birch', 'oak'], [[71, -74, 10]]);
  wood([74.5, 50.5, 103.5, 96.5], 12, ['birch', 'oak', 'willow'], [[88, 68, 12]]);
  // poplars along the outside of the ring road, the way Dutch roads are planted
  const set = (kind, x, z, s) => { plant(kind, x, z, s); round(x, z, 0.3 * s); trees.push([x, z]); };
  for (let z = -40; z <= 40; z += 9.5) if (z < 5 || z > 27) { set('poplar', -75.3, z, rr(0.95, 1.2)); set('poplar', 96.4, z + 3, rr(0.95, 1.2)); }
  for (let x = -66; x <= 88; x += 11) { if (Math.abs(x - 10.3) > 4 && Math.abs(x + 44) > 4 && Math.abs(x - 36) > 4) set('poplar', x, -49.8, rr(0.95, 1.2)); if (Math.abs(x - 28.2) > 4 && Math.abs(x + 34) > 4 && Math.abs(x - 58) > 4) set('poplar', x + 4, 48.8, rr(0.95, 1.2)); }
  for (let z = -92; z < -50; z += 10) set('poplar', 13.6, z, rr(0.9, 1.1));
  for (let z = 52; z < 98; z += 10) set('poplar', 35.6, z, rr(0.9, 1.1));
  // shade trees in the pastures, oaks dotted about, and bushes everywhere
  for (const [x, z] of [[-62, -90], [-26, -56], [20, -90], [54, -56], [-56, 91], [-10, 54], [42, 91], [66, 54], [34, -39]]) { plant('oak', x, z, rr(1.2, 1.5)); round(x, z, 0.4); trees.push([x, z]); }
  for (let i = 0, tries = 0; i < 46 && tries < 900; tries++) if (grow(rp(['oak', 'oak', 'birch', 'pine']), rr(X1 + 3, X2 - 3), rr(Z1 + 3, Z2 - 3), rr(0.9, 1.4), 5)) i++;
  for (let i = 0, tries = 0; i < 150 && tries < 1500; tries++) { const x = rr(X1 + 1.5, X2 - 1.5), z = rr(Z1 + 1.5, Z2 - 1.5); if (free(x, z, 0.3)) { plant('bush', x, z, rr(0.7, 1.5)); i++; } }
  for (let i = 0, tries = 0; i < 420 && tries < 3000; tries++) { const x = rr(X1 + 1, X2 - 1), z = rr(Z1 + 1, Z2 - 1); if (free(x, z, 0.2)) { bloom(x, z); i++; } }
  for (let i = 0, tries = 0; i < 900 && tries < 5000; tries++) { const x = rr(X1 - 30, X2 + 30), z = rr(Z1 - 30, Z2 + 30); if (free(x, z, 0)) { tufts.push([x, z, rr(0.7, 1.5)]); i++; } }
  for (let i = 0, tries = 0; i < 46 && tries < 600; tries++) { const x = rr(X1 + 2, X2 - 2), z = rr(Z1 + 2, Z2 - 2), s = rr(0.4, 1.3); if (free(x, z, 1)) { rocks.push([x, z, s]); if (s > 0.75) round(x, z, 0.5 * s); i++; } }

  // ---------- beyond the fence: more fields, and woods as far as you can see ----------
  {
    const PATCH = [0x86bd58, 0xcdaa45, 0x8cc060, 0xb5c96e, 0x7fb650, 0x9ab86a, 0x6f9c62, 0xc9c27a];
    const strip = (along, fixed, a1, a2, out) => {
      for (let a = a1; a < a2;) {
        const len = rr(22, 44), depth = rr(16, 30), b = Math.min(a2, a + len), m = decalMat(rp(PATCH), 1), c = fixed + out * (2.5 + depth / 2);
        land.add(along ? decal(b - a - 1, depth, m, (a + b) / 2, c, 1) : decal(depth, b - a - 1, m, c, (a + b) / 2, 1));
        a = b;
      }
    };
    strip(true, Z1, X1 - 30, X2 + 30, -1); strip(true, Z2, X1 - 30, X2 + 30, 1); strip(false, X1, Z1, CANAL.z1 - 3, -1); strip(false, X1, CANAL.z2 + 3, Z2, -1); strip(false, X2, Z1, Z2, 1);
    const far = [];
    const belt = (n, dmin, dmax, mix, smin, smax, gap) => {
      for (let i = 0, tries = 0; i < n && tries < n * 10; tries++) {
        const sideK = Math.floor(R() * 4), d = rr(dmin, dmax), a = R();
        let x, z;
        if (sideK === 0) { x = lerp(X1 - dmax, X2 + dmax, a); z = Z1 - d; } else if (sideK === 1) { x = lerp(X1 - dmax, X2 + dmax, a); z = Z2 + d; }
        else if (sideK === 2) { x = X1 - d; z = lerp(Z1, Z2, a); } else { x = X2 + d; z = lerp(Z1, Z2, a); }
        if (z > CANAL.z1 - 2 && z < CANAL.z2 + 2 && x < X1) continue;          // not in the canal
        if (sideK === 0 && R() < 0.55) continue;                                 // thinner to the north, so you can see the sea dike and the ships
        if (far.some(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 < gap * gap)) continue;
        far.push([x, z]); plant(mix[Math.floor(R() * mix.length)], x, z, rr(smin, smax), true); i++;
      }
    };
    belt(330, 3, 20, ['oak', 'oak', 'pine', 'birch', 'poplar', 'pine'], 1.0, 1.7, 3.4);
    belt(300, 20, 95, ['oak', 'pine', 'pine', 'birch', 'oak'], 1.2, 2.2, 6);
    for (let i = 0; i < 130; i++) { const k = Math.floor(R() * 4), a = R(), d = rr(1.5, 5); plant('bush', k < 2 ? lerp(X1, X2, a) : (k === 2 ? X1 - d : X2 + d), k < 2 ? (k ? Z2 + d : Z1 - d) : lerp(Z1, Z2, a), rr(0.9, 1.8), true); }
  }

  // ---------- the little things, each kind drawn in one go ----------
  const many = (geo, material, items, place, shadow = false) => {
    if (!items.length) return;
    const m = new THREE.InstancedMesh(geo, material, items.length), d = new THREE.Object3D(), c = new THREE.Color();
    items.forEach((it, i) => { place(d, it); d.updateMatrix(); m.setMatrixAt(i, d.matrix); const k = it.at(-1); if (typeof k === 'number' && k > 255) m.setColorAt(i, c.set(k)); });
    m.castShadow = shadow; m.receiveShadow = false; m.computeBoundingSphere(); scene.add(m);
  };
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff }), flat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  many(new THREE.BoxGeometry(0.2, 0.2, 0.2), white, flowers, (d, [x, y, z, s]) => { d.position.set(x, y, z); d.rotation.set(0, x * 7, 0); d.scale.setScalar(s); });
  many(new THREE.IcosahedronGeometry(0.34, 0), flat, cabbages, (d, [x, y, z, s]) => { d.position.set(x, y, z); d.rotation.set(0, z * 3, 0); d.scale.set(s, s * 0.75, s); });
  many(new THREE.ConeGeometry(0.2, 0.55, 4), new THREE.MeshLambertMaterial({ color: 0x5f9d43, flatShading: true }), tufts, (d, [x, z, s]) => { d.position.set(x, 0.25 * s, z); d.rotation.set(0, x, 0); d.scale.set(s, s, s); });
  many(new THREE.BoxGeometry(0.07, 1.5, 0.07), new THREE.MeshLambertMaterial({ color: 0x8fa85a }), reeds, (d, [x, z, s]) => { d.position.set(x, 0.75 * s - 0.25, z); d.rotation.set((x % 1) * 0.3 - 0.15, 0, (z % 1) * 0.3 - 0.15); d.scale.set(1, s, 1); });
  many(new THREE.BoxGeometry(0.13, 0.36, 0.13), new THREE.MeshLambertMaterial({ color: 0x6b4a2b }), reeds.filter((_, i) => i % 2 === 0), (d, [x, z, s]) => { d.position.set(x, 1.5 * s - 0.3, z); d.rotation.set(0, 0, 0); d.scale.setScalar(1); });
  many(new THREE.IcosahedronGeometry(0.6, 0), new THREE.MeshLambertMaterial({ color: 0x9a968c, flatShading: true }), rocks, (d, [x, z, s]) => { d.position.set(x, 0.14 * s, z); d.rotation.set(x, z, 0); d.scale.set(s, s * 0.62, s * 0.85); }, true);
  many(new THREE.ConeGeometry(0.45, 1.2, 6), new THREE.MeshLambertMaterial({ color: 0xdcbc4e, flatShading: true }), stooks, (d, [x, z]) => { d.position.set(x, 0.6, z); d.rotation.set(0, x, 0); d.scale.setScalar(1); }, true);
  things.traverse(o => { if (o.isMesh && o.geometry.type === 'BoxGeometry' && o.geometry.parameters.height < 0.13 && o.position.y < 0.2) o.castShadow = false; });
  bake(things); bake(land);

  // ---------- the animals ----------
  const beasts = [], herd = (kind, zone, n, opts = () => ({})) => { const list = []; for (let i = 0; i < n; i++) { const a = new Animal(scene, kind, zone, opts(i)); beasts.push(a); list.push(a); } return list; };
  const P = PASTURES;
  const flock = herd('sheep', P.sheep.box, 11, i => ({ black: i === 4 })); herd('sheep', P.sheep.box, 4, () => ({ s: 0.55 }));
  herd('cow', P.cows.box, 8); herd('cow', P.cows.box, 2, () => ({ s: 0.55 }));
  herd('horse', P.paddock.box, 3, i => ({ coat: COATS[i + 1] }));
  const sty = [-69, 30, -60, 40.6]; herd('pig', sty, 4, i => ({ spot: i % 2 })); herd('pig', sty, 2, () => ({ s: 0.5 }));
  herd('cow', P.reds.box, 7, () => ({ red: 1 })); herd('cow', P.reds.box, 2, () => ({ red: 1, s: 0.55 }));
  herd('horse', P.horses.box, 4, i => ({ coat: COATS[(i * 2) % 5] })); herd('horse', P.horses.box, 1, () => ({ s: 0.6, coat: COATS[3] })); herd('goat', P.horses.box, 4, i => ({ coat: i % 2 ? 0x8a6a4a : 0xd9c9a0 }));
  herd('chicken', [-45.4, 29.5, -40.5, 43.5], 6, i => ({ coat: [0xfaf6ea, 0xc98a3a, 0x3a3028][i % 3], rooster: i === 0 }));
  herd('chicken', [63.8, 42.8, 80, 49.5], 5, i => ({ coat: [0xc98a3a, 0xfaf6ea][i % 2], rooster: i === 0 }));
  herd('goose', [76, 78, 100, 93], 5); herd('duck', PONDS[1], 4, i => ({ drake: i % 2 })); herd('duck', PONDS[0], 3, i => ({ drake: i % 2 })); herd('duck', PONDS[2], 2, i => ({ drake: i }));
  herd('rabbit', [79.5, -41.5, 89.5, -8.5], 3); herd('rabbit', [-101, -11, -78, 5], 3, i => ({ coat: i ? 0x8a7a6a : 0xb89a7a })); herd('rabbit', [62.5, -93, 79.5, -51], 2); herd('rabbit', [-39, -41.5, 5, -29.5], 2);
  herd('deer', [-93, 65, -75, 83], 3, i => ({ stag: i === 0 }));
  // Bas the sheepdog trots round the flock
  const bas = new Animal(scene, 'dog', P.sheep.box); bas.name = 'Bas'; beasts.push(bas);

  W.gates = GATES; W.beasts = beasts; W.flock = flock; W.sheepdog = bas;
  return {
    update(dt, t, hour, me, pv) {
      const c = { hour, me: !!me, px: me ? me.x : 1e6, pz: me ? me.z : 1e6, pv: me ? pv : 0 };
      for (const a of beasts) {
        const far = me ? (a.x - me.x) ** 2 + (a.z - me.z) ** 2 > 150 * 150 : false;
        a.on = !far; if (far) continue;
        a.update(dt, t, c);
      }
    },
  };
}
