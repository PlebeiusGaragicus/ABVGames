import { THREE } from './common.js';

// Everything here is built from simple low-poly shapes with flat shading.
export const flat = (color, o = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...o });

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
export function makePistol() {
  const g = new THREE.Group();
  part(new THREE.BoxGeometry(0.16, 0.2, 0.55), 0xff6b2c, g);
  part(new THREE.BoxGeometry(0.13, 0.3, 0.16), 0x2b6fff, g, 0, -0.22, -0.16);
  const barrel = part(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6), 0x2b6fff, g, 0, 0.02, 0.4);
  barrel.rotation.x = Math.PI / 2;
  const tip = part(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 6), 0xffd23f, g, 0, 0.02, 0.57);
  tip.rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(0.06, 0.07, 0.3), 0xffd23f, g, 0, 0.13, -0.05);
  return g;
}

// The hero. Feet at the origin, facing +z, about 1.7 tall.
export function makePigeon() {
  const g = new THREE.Group();
  const body = new THREE.Group();
  g.add(body);
  const GREY = 0xa9b2c6, DARK = 0x6c7691, WING = 0x7f89a3, TIP = 0x474d66;

  const torso = part(ICO1, GREY, body, 0, 0.78, -0.05);
  torso.scale.set(0.5, 0.48, 0.72);
  const chest = part(ICO1, 0xcfd5e2, body, 0, 0.74, 0.3);
  chest.scale.set(0.38, 0.36, 0.36);
  const neck = part(new THREE.CylinderGeometry(0.19, 0.3, 0.42, 7), 0x2fa98c, body, 0, 1.14, 0.36);
  neck.rotation.x = 0.3;
  const collar = part(new THREE.CylinderGeometry(0.26, 0.32, 0.14, 7), 0x8e5bd0, body, 0, 1.0, 0.32);
  collar.rotation.x = 0.3;

  const head = new THREE.Group();
  head.position.set(0, 1.42, 0.44);
  body.add(head);
  part(ICO1, DARK, head).scale.setScalar(0.27);
  const beak = part(new THREE.ConeGeometry(0.085, 0.28, 5), 0xffa62b, head, 0, -0.04, 0.34);
  beak.rotation.x = Math.PI / 2;
  part(new THREE.BoxGeometry(0.12, 0.07, 0.1), 0xf4f4f4, head, 0, 0.03, 0.25);
  for (const s of [-1, 1]) {
    part(ICO0, 0xff8a1f, head, s * 0.2, 0.06, 0.14).scale.setScalar(0.085);
    const pupil = part(ICO0, 0x16161d, head, s * 0.255, 0.06, 0.17);
    pupil.scale.setScalar(0.045);
    pupil.castShadow = false;
  }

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
    part(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 5), 0xff7a59, pivot, 0, -0.2, 0);
    part(new THREE.BoxGeometry(0.2, 0.06, 0.32), 0xff7a59, pivot, 0, -0.39, 0.08);
    legs.push(pivot);
  }

  const hand = new THREE.Group();
  hand.position.set(0.66, 0.92, 0.42);
  hand.add(makePistol());
  hand.scale.setScalar(1.25);
  hand.visible = false;
  body.add(hand);

  g.userData = { body, head, wings, legs, hand };
  return g;
}

// wing: 0 = folded, about 1.5 = spread flat. walk and bob are in radians.
export function posePigeon(g, { wing = 0, walk = 0, bob = 0, tilt = 0 }) {
  const { body, head, wings, legs } = g.userData;
  for (const w of wings) w.pivot.rotation.z = w.s * wing;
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

// A slice of bread: the giant power-up.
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

export function makeRainbow(R) {
  const g = new THREE.Group();
  [0xff5d5d, 0xff9f43, 0xffd23f, 0x4cd97b, 0x46a6ff, 0xa66bff].forEach((c, i) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(R - i * 0.7, 0.36, 4, 28, Math.PI),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 }));
    g.add(m);
  });
  return g;
}
