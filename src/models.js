import { THREE, clamp } from './common.js';
import { PIGEON_SKINS, PISTOL_SKINS } from './skins.js';

// Everything here is built from simple low-poly shapes with flat shading.
export const flat = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });

// Glowing parts shine a bit by themselves.
const glowy = (color, on) => on ? flat(color, { emissive: color, emissiveIntensity: 0.55 }) : color;

function part(geo, color, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? flat(color) : color);
  m.castShadow = true;
  m.position.set(x, y, z);
  parent?.add(m);
  return m;
}

// Glue several shapes into one mesh so a whole cloud is a single draw.
function merge(parts) {
  const pos = [];
  for (const [geo, m] of parts) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i++) pos.push(a[i]);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

const ICO0 = new THREE.IcosahedronGeometry(1, 0);
const ICO1 = new THREE.IcosahedronGeometry(1, 1);

// A fluffy cloud you can stand on. The flat top is at y = 0, radius about r.
export function cloudGeometry(r, rng) {
  const parts = [];
  const add = (geo, x, y, z, sx, sy, sz) => parts.push([geo, new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * 6.28, 0)),
    new THREE.Vector3(sx, sy, sz))]);
  add(new THREE.CylinderGeometry(r * 0.92, r * 0.7, 0.9, 11), 0, -0.45, 0, 1, 1, 1);
  const n = Math.round(r * 2) + 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng() * 0.4;
    const p = (0.75 + rng() * 0.5) * Math.min(1.5, 0.55 + r * 0.22);
    add(ICO1, Math.cos(a) * r * 0.8, -p * 0.62 + rng() * 0.12 - 0.03, Math.sin(a) * r * 0.8, p, p * 0.62, p);
  }
  for (let i = 0; i < 3; i++)
    add(ICO1, (rng() - 0.5) * r * 0.8, -1.0 - rng() * 0.4, (rng() - 0.5) * r * 0.8, r * 0.55, r * 0.3, r * 0.55);
  return merge(parts);
}

// A toy blaster, pointing along +z.
export function makePistol(k = PISTOL_SKINS[0]) {
  const g = new THREE.Group();
  const tipCol = glowy(k.tip, k.glow);
  // Shiny skins glow a little all over, like polished gold.
  const c = hex => k.shine ? flat(hex, { emissive: hex, emissiveIntensity: 0.28 }) : hex;
  const gripCol = c(k.grip);
  part(new THREE.BoxGeometry(0.16, 0.2, 0.55), c(k.body), g);
  part(new THREE.BoxGeometry(0.13, 0.3, 0.16), gripCol, g, 0, -0.22, -0.16);
  const barrel = part(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6), k.barrel ? c(k.barrel) : gripCol, g, 0, 0.02, 0.4);
  barrel.rotation.x = Math.PI / 2;
  const tip = part(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 6), tipCol, g, 0, 0.02, 0.57);
  tip.rotation.x = Math.PI / 2;
  const sightCol = k.sight ? glowy(k.sight, k.glow) : tipCol;
  part(new THREE.BoxGeometry(0.06, 0.07, 0.3), sightCol, g, 0, 0.13, -0.05);
  // Iron sights: a notch at the back and a post at the front. Line them up to aim.
  for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.024, 0.07, 0.04), gripCol, g, s * 0.042, 0.165, -0.24);
  part(new THREE.BoxGeometry(0.026, 0.12, 0.03), sightCol, g, 0, 0.14, 0.56);
  g.userData = { sightY: 0.2, rearZ: -0.24, muzzleZ: 0.8 };
  return g;
}

// A chunky toy rocket launcher, pointing along +z. It has the same handle
// as the pistol, so the pigeon holds it the same way. Only for the owner.
export function makeRocketLauncher(k = PISTOL_SKINS[0]) {
  const g = new THREE.Group();
  const tipCol = glowy(k.tip, k.glow);
  const c = hex => k.shine ? flat(hex, { emissive: hex, emissiveIntensity: 0.28 }) : hex;
  const gripCol = c(k.grip), sightCol = k.sight ? glowy(k.sight, k.glow) : tipCol;
  const tube = part(new THREE.CylinderGeometry(0.13, 0.13, 1.15, 8), c(k.body), g, 0, 0.03, 0.08);
  tube.rotation.x = Math.PI / 2;
  const back = part(new THREE.CylinderGeometry(0.19, 0.13, 0.2, 8), gripCol, g, 0, 0.03, -0.58);   // the flared back end
  back.rotation.x = -Math.PI / 2;
  for (const z of [-0.3, 0.42]) {                                                                 // two bands round the tube
    const band = part(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 8), k.barrel ? c(k.barrel) : gripCol, g, 0, 0.03, z);
    band.rotation.x = Math.PI / 2;
  }
  const mouth = part(new THREE.CylinderGeometry(0.17, 0.15, 0.12, 8), tipCol, g, 0, 0.03, 0.68);
  mouth.rotation.x = Math.PI / 2;
  const nose = part(new THREE.ConeGeometry(0.1, 0.24, 6), 0xe23b3b, g, 0, 0.03, 0.8);              // the rocket peeking out
  nose.rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(0.13, 0.3, 0.16), gripCol, g, 0, -0.22, -0.16);                      // handle
  part(new THREE.BoxGeometry(0.1, 0.2, 0.12), gripCol, g, 0, -0.18, 0.3);                         // front handle
  // Iron sights, like the pistol's but taller.
  for (const s of [-1, 1]) part(new THREE.BoxGeometry(0.024, 0.14, 0.04), gripCol, g, s * 0.042, 0.21, -0.26);
  part(new THREE.BoxGeometry(0.11, 0.04, 0.04), gripCol, g, 0, 0.16, -0.26);
  part(new THREE.BoxGeometry(0.026, 0.14, 0.03), sightCol, g, 0, 0.21, 0.5);
  g.userData = { sightY: 0.28, rearZ: -0.26, muzzleZ: 1.05 };
  return g;
}

// weapon is 'pistol' or 'rocket'.
export const makeWeapon = (weapon, k) => weapon === 'rocket' ? makeRocketLauncher(k) : makePistol(k);

// A little rocket, pointing along +z.
export function makeRocket(color = 0xe23b3b) {
  const g = new THREE.Group();
  const body = part(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 7), 0xf4f4f4, g);
  body.rotation.x = Math.PI / 2;
  const nose = part(new THREE.ConeGeometry(0.16, 0.34, 7), color, g, 0, 0, 0.47);
  nose.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const fin = part(new THREE.BoxGeometry(0.04, 0.3, 0.24), color, g, 0, 0, -0.24);
    fin.rotation.z = i * Math.PI / 2;
    fin.translateY(0.18);
  }
  const fire = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 6), new THREE.MeshBasicMaterial({ color: 0xffb02e }));
  fire.rotation.x = -Math.PI / 2;
  fire.position.z = -0.55;
  g.add(fire);
  g.userData = { fire };
  return g;
}

// The flash that pops out of the end of a blaster for a blink when it fires.
export function makeFlash(shot) {
  const flash = new THREE.Group();
  const bright = new THREE.MeshBasicMaterial({ color: new THREE.Color(shot).lerp(new THREE.Color(0xffffff), 0.45) });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const spike = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), bright);
  spike.scale.set(1, 1, 2.6);
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), bright);
  star.scale.set(1.5, 1.5, 0.25);
  const star2 = star.clone();
  star2.rotation.z = Math.PI / 4;
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), white);
  flash.add(spike, star, star2, core);
  flash.visible = false;
  flash.userData = { mat: bright };
  return flash;
}

// A little crown that sits on a pigeon's head.
function makeCrown() {
  const g = new THREE.Group();
  const gold = flat(0xffd23f, { emissive: 0xffa800, emissiveIntensity: 0.45 });
  part(new THREE.CylinderGeometry(0.2, 0.17, 0.13, 8), gold, g, 0, 0.3, 0);
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2, x = Math.sin(a) * 0.16, z = Math.cos(a) * 0.16;
    part(new THREE.ConeGeometry(0.06, 0.2, 4), gold, g, x, 0.45, z);
    part(ICO0, flat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.4 }), g, x, 0.56, z).scale.setScalar(0.035);
    const gem = part(ICO0, flat(i % 2 ? 0x2b8cff : 0xe23b3b, { emissive: i % 2 ? 0x2b8cff : 0xe23b3b, emissiveIntensity: 0.5 }), g, Math.sin(a) * 0.2, 0.3, Math.cos(a) * 0.2);
    gem.scale.setScalar(0.045);
  }
  g.position.set(0, -0.03, -0.02);
  g.rotation.x = -0.12;
  return g;
}

// The hero. Feet at the origin, facing +z, about 1.7 tall.
export function makePigeon(k = PIGEON_SKINS[0], gun = PISTOL_SKINS[0], weapon = 'pistol') {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  // Shiny skins glow a little all over, like polished gold.
  const c = hex => k.shine ? flat(hex, { emissive: hex, emissiveIntensity: 0.28 }) : hex;
  const GREY = c(k.body), DARK = c(k.head), WING = c(k.wing), TIP = c(k.tip);

  const torso = part(ICO1, GREY, body, 0, 0.78, -0.05);
  torso.scale.set(0.5, 0.48, 0.72);
  const chest = part(ICO1, c(k.chest), body, 0, 0.74, 0.3);
  chest.scale.set(0.38, 0.36, 0.36);
  const neck = part(new THREE.CylinderGeometry(0.19, 0.3, 0.42, 7), glowy(k.neck, k.glow), body, 0, 1.14, 0.36);
  neck.rotation.x = 0.3;
  const collar = part(new THREE.CylinderGeometry(0.26, 0.32, 0.14, 7), glowy(k.collar, k.glow), body, 0, 1.0, 0.32);
  collar.rotation.x = 0.3;

  const head = new THREE.Group();
  head.position.set(0, 1.42, 0.44);
  body.add(head);
  part(ICO1, DARK, head).scale.setScalar(0.27);
  const beak = part(new THREE.ConeGeometry(0.085, 0.28, 5), k.beak, head, 0, -0.04, 0.34);
  beak.rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(0.12, 0.07, 0.1), 0xf4f4f4, head, 0, 0.03, 0.25);
  for (const s of [-1, 1]) {
    part(ICO0, glowy(k.eye, k.glow), head, s * 0.2, 0.06, 0.14).scale.setScalar(0.085);
    const pupil = part(ICO0, 0x16161d, head, s * 0.255, 0.06, 0.17);
    pupil.scale.setScalar(0.045);
    pupil.castShadow = false;
  }
  if (k.crown) head.add(makeCrown());

  // Wings hang folded from the shoulders. Turning the pivot swings them out.
  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.47, 1.02, -0.05);
    body.add(pivot);
    part(new THREE.BoxGeometry(0.1, 0.62, 1.0), WING, pivot, s * 0.03, -0.31, -0.12);
    part(new THREE.BoxGeometry(0.12, 0.6, 0.09), TIP, pivot, s * 0.03, -0.31, -0.3);
    part(new THREE.BoxGeometry(0.12, 0.6, 0.09), TIP, pivot, s * 0.03, -0.31, -0.5);
    part(new THREE.BoxGeometry(0.1, 0.22, 0.9), TIP, pivot, s * 0.03, -0.72, -0.2);
    wings.push({ pivot, s });
  }
  const tail = part(new THREE.BoxGeometry(0.42, 0.1, 0.6), TIP, body, 0, 0.76, -0.88);
  tail.rotation.x = -0.2;

  const legs = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.2, 0.42, 0);
    g.add(pivot);
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 5), k.legs, pivot, 0, -0.2, 0);
    part(new THREE.BoxGeometry(0.2, 0.06, 0.32), k.legs, pivot, 0, -0.39, 0.08);
    legs.push(pivot);
  }

  // The pistol arm: a small front wing that reaches out from the shoulder.
  // At its end is a hand of feather fingers cupped around the pistol handle.
  // It only shows while the pigeon has a pistol.
  const arm = new THREE.Group();
  arm.position.set(0.5, 1.0, 0.1);
  body.add(arm);
  part(new THREE.BoxGeometry(0.1, 0.58, 0.26), WING, arm, 0, -0.27, 0);
  part(new THREE.BoxGeometry(0.12, 0.09, 0.27), TIP, arm, 0, -0.3, 0);
  part(new THREE.BoxGeometry(0.12, 0.09, 0.27), TIP, arm, 0, -0.46, 0);
  const hand = new THREE.Group();          // the wrist
  hand.position.set(0, -0.56, 0);
  hand.rotation.order = 'ZYX';
  hand.scale.setScalar(1.2);
  arm.add(hand);
  const held = new THREE.Group();          // pistol + fingers, measured from the pistol
  held.position.set(0, 0.22, 0.28);
  hand.add(held);
  const blaster = makeWeapon(weapon, gun);
  held.add(blaster);
  part(new THREE.BoxGeometry(0.21, 0.32, 0.08), WING, held, 0, -0.22, -0.285);      // palm, behind the handle
  [-0.125, -0.215, -0.305].forEach((y, i) => {                                       // three feather fingers
    const col = i === 1 ? WING : TIP;
    part(new THREE.BoxGeometry(0.05, 0.075, 0.24), col, held, 0.095, y, -0.165);     // along the side
    part(new THREE.BoxGeometry(0.17, 0.075, 0.05), col, held, 0.035, y, -0.05);      // curled round the front
  });
  part(new THREE.BoxGeometry(0.05, 0.085, 0.2), TIP, held, -0.095, -0.115, -0.2);    // thumb feather
  const flash = makeFlash(gun.shot);
  flash.position.set(0, 0.02, blaster.userData.muzzleZ);
  held.add(flash);
  arm.visible = false;

  g.userData = { body, head, wings, legs, arm, hand, held, flash, flashMat: flash.userData.mat };
  return g;
}

// wing: 0 = folded, about 1.5 = spread flat. walk and bob are in radians.
// hold: how far the pistol arm swings forward (0 = no pistol, so the arm is
// hidden; about 1.2 = pointing ahead; about 2.3 = up in the air).
// aim: tips the pistol up (negative) or down, whatever the arm is doing.
// kick: 1 right after a shot, fading to 0. The arm jumps up and back, and
// the flash shows for the first blink.
export function posePigeon(g, { wing = 0, walk = 0, bob = 0, tilt = 0, hold = 0, aim = 0, kick = 0 }) {
  const { body, head, wings, legs, arm, hand, held, flash } = g.userData;
  for (const w of wings) w.pivot.rotation.z = w.s * wing;
  arm.visible = hold > 0;
  if (hold) {
    const out = 0.22;                       // the arm leans out a little from the body
    const swing = hold + kick * 0.4;
    arm.rotation.set(-swing, 0, out);
    hand.rotation.set(swing + aim - kick * 0.75, 0, -out); // turn the wrist back so the pistol stays level
    held.position.z = 0.28 - kick * 0.1;
    flash.visible = kick > 0.55;
    if (flash.visible) {
      flash.scale.setScalar(0.8 + Math.random() * 0.8);
      flash.rotation.z = Math.random() * 6.28;
    }
  }
  legs[0].rotation.x = walk; legs[1].rotation.x = -walk;
  head.position.z = 0.44 + bob * 0.09;
  body.rotation.x = tilt;
}

// The baddie. Centre at the origin, facing +z.
export function makeCrow() {
  const g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const BLACK = 0x2b2b3c, DARK = 0x1d1d2a;
  part(ICO1, BLACK, g).scale.set(0.55, 0.5, 0.85);
  part(ICO1, BLACK, g, 0, 0.3, 0.75).scale.setScalar(0.37);
  const beak = part(new THREE.ConeGeometry(0.13, 0.5, 5), 0xf2b632, g, 0, 0.24, 1.25);
  beak.rotation.x = Math.PI / 2;
  for (const s of [-1, 1]) {
    part(ICO0, 0xffffff, g, s * 0.2, 0.4, 0.98).scale.setScalar(0.12);
    const pupil = part(ICO0, 0xe23b3b, g, s * 0.22, 0.4, 1.07);
    pupil.scale.setScalar(0.06);
    const brow = part(new THREE.BoxGeometry(0.26, 0.07, 0.1), DARK, g, s * 0.2, 0.53, 1.02);
    brow.rotation.z = -s * 0.5;
  }
  const wings = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.4, 0.15, 0);
    g.add(pivot);
    part(new THREE.BoxGeometry(1.3, 0.09, 0.95), BLACK, pivot, s * 0.65, 0, 0);
    part(new THREE.BoxGeometry(0.6, 0.08, 0.7), DARK, pivot, s * 1.5, 0, -0.1);
    wings.push({ pivot, s });
  }
  part(new THREE.BoxGeometry(0.5, 0.08, 0.75), DARK, g, 0, 0.05, -1.05);
  g.userData = { wings };
  return g;
}

export const SKY_TOP = new THREE.Color(0x2f7fe8), SKY_LOW = new THREE.Color(0xd4ecff);

// A big ball of sky around everything: deep blue up top, pale at the horizon.
export function makeSky() {
  const geo = new THREE.SphereGeometry(480, 20, 14);
  const p = geo.attributes.position, col = [], c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(SKY_LOW).lerp(SKY_TOP, clamp(p.getY(i) / 480 * 1.6, 0, 1) ** 0.8);
    col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

// A surprise crate with a big question mark on every side.
export function makeCrate(color = 0x3f8cff, trim = 0x1d3f8a) {
  const g = new THREE.Group();
  part(new THREE.BoxGeometry(0.9, 0.9, 0.9), color, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    part(new THREE.BoxGeometry(0.14, 1.0, 0.14), trim, g, sx * 0.42, 0, sz * 0.42);
  for (const sy of [-1, 1]) {
    part(new THREE.BoxGeometry(1.0, 0.12, 0.14), trim, g, 0, sy * 0.44, 0.42);
    part(new THREE.BoxGeometry(1.0, 0.12, 0.14), trim, g, 0, sy * 0.44, -0.42);
    part(new THREE.BoxGeometry(0.14, 0.12, 1.0), trim, g, 0.42, sy * 0.44, 0);
    part(new THREE.BoxGeometry(0.14, 0.12, 1.0), trim, g, -0.42, sy * 0.44, 0);
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  x.font = '900 110px system-ui, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 12; x.strokeStyle = '#0006'; x.strokeText('?', 64, 70);
  x.fillStyle = '#fff'; x.fillText('?', 64, 70);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  for (let i = 0; i < 4; i++) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), mat);
    q.rotation.y = i * Math.PI / 2;
    q.translateZ(0.46);
    g.add(q);
  }
  return g;
}

// A slice of bread: eat it to get one heart back.
export function makeBread() {
  const g = new THREE.Group();
  const CRUST = flat(0xd9903a, { emissive: 0x3a2206 }), CRUMB = flat(0xffe9b0, { emissive: 0x5a4416 });
  part(new THREE.BoxGeometry(0.9, 0.6, 0.34), CRUST, g, 0, -0.15, 0);
  part(new THREE.BoxGeometry(0.74, 0.5, 0.38), CRUMB, g, 0, -0.14, 0);
  const top = part(new THREE.CylinderGeometry(0.52, 0.52, 0.34, 9), CRUST, g, 0, 0.17, 0);
  top.rotation.x = Math.PI / 2;
  const face = part(new THREE.CylinderGeometry(0.4, 0.4, 0.38, 9), CRUMB, g, 0, 0.17, 0);
  face.rotation.x = Math.PI / 2;
  return g;
}

export function makeNest() {
  const g = new THREE.Group();
  const ring = part(new THREE.TorusGeometry(1.25, 0.45, 5, 9), 0x9a6a3a, g, 0, 0.35, 0);
  ring.rotation.x = Math.PI / 2;
  part(new THREE.CylinderGeometry(1.2, 1.0, 0.25, 9), 0x7b5230, g, 0, 0.15, 0);
  for (const [x, z] of [[-0.4, 0.1], [0.35, 0.3], [0.1, -0.4]])
    part(ICO1, 0xf7f3e3, g, x, 0.5, z).scale.set(0.28, 0.36, 0.28);
  return g;
}

export function makeFlag() {
  const g = new THREE.Group();
  part(new THREE.CylinderGeometry(0.07, 0.07, 2.8, 6), 0xf4f4f4, g, 0, 1.4, 0);
  part(ICO0, 0xffd23f, g, 0, 2.85, 0).scale.setScalar(0.14);
  const cloth = part(new THREE.BoxGeometry(1.0, 0.6, 0.06), 0xff5d5d, g, 0.55, 2.4, 0);
  g.userData = { cloth };
  return g;
}

// A trampoline to sit on top of a bouncy cloud that is r big.
export function makeTrampoline(r) {
  const g = new THREE.Group(), R = r * 0.62;
  const ring = part(new THREE.TorusGeometry(R, 0.16, 5, 18), 0xff5d5d, g, 0, 0.1, 0);
  ring.rotation.x = Math.PI / 2;
  const pad = part(new THREE.CylinderGeometry(R, R, 0.06, 18), 0x2f4fb5, g, 0, 0.07, 0);
  pad.receiveShadow = true;
  const star = part(new THREE.CylinderGeometry(R * 0.4, R * 0.4, 0.06, 5), 0xffd23f, g, 0, 0.09, 0);
  star.castShadow = false;
  return g;
}

// A lightning bolt in a ring, to sit on top of a speed cloud that is r big.
export function makeSpeedPad(r) {
  const g = new THREE.Group(), R = r * 0.6;
  const ring = part(new THREE.TorusGeometry(R, 0.13, 5, 18), 0xff8a1f, g, 0, 0.08, 0);
  ring.rotation.x = Math.PI / 2;
  const shape = new THREE.Shape([[0.15, 1], [-0.45, 0.05], [-0.05, 0.05], [-0.2, -1], [0.45, 0.1], [0.05, 0.1]].map(([x, y]) => new THREE.Vector2(x * R * 0.8, y * R * 0.8)));
  const bolt = part(new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: false }),
    flat(0xffe14d, { emissive: 0xffc400, emissiveIntensity: 0.5 }), g, 0, 0.14, 0);
  bolt.rotation.x = Math.PI / 2;
  bolt.castShadow = false;
  return g;
}

export function makeRainbow(R) {
  const g = new THREE.Group();
  [0xff5d5d, 0xff9f43, 0xffd23f, 0x4cd97b, 0x46a6ff, 0xa66bff].forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R - i * 0.7, 0.36, 4, 28, Math.PI),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
    g.add(m);
  });
  return g;
}
