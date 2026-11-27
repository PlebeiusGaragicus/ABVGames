// The 3D card table: the cozy room, the table, the 52 card meshes, the blocky
// players around it, and all the animation. It knows nothing about turns or
// the network. main.js hands it a game state and it moves every card to where
// that state says it should be.
import { THREE, clamp, lerp, rand, ease, hash01, box, canvasTexture, sounds, isPhone } from './common.js';
import { createCard, CARD_H } from './cards.js';
import { newDeck, rankOf, suitOf, RANKS } from './rules.js';

const TABLE_R = 4.8, FLOOR_Y = -3.4;
const DRAW_POS = new THREE.Vector3(-1.4, 0, -0.55), DISCARD_POS = new THREE.Vector3(1.4, 0, -0.55);
const PILE_SCALE = 1.45, OPP_SCALE = 0.95, STACK = 0.009;
const HAND_DIST = 5.5;                 // how far in front of the camera your own hand floats
const HAND_R = 3.25, BUDDY_R = TABLE_R + 1.35;
export const SEAT_COLORS = ['#4b8bff', '#ff8a3d', '#3ddc84', '#ff5fa2'];
// Where each seat sits, in degrees (90 = the bottom of the screen), going clockwise from you.
const SEAT_ANGLES = { 2: [90, 270], 3: [90, 205, 335], 4: [90, 180, 270, 0] };
const SUIT_ORDER = { S: 0, H: 1, C: 2, D: 3 };
const UP = new THREE.Vector3(0, 1, 0);
const rad = d => d * Math.PI / 180;

export const sortHand = hand => hand.slice().sort((a, b) =>
  SUIT_ORDER[suitOf(a)] - SUIT_ORDER[suitOf(b)] || RANKS.indexOf(rankOf(a)) - RANKS.indexOf(rankOf(b)));

// ---------- the room ----------
function buildRoom(scene) {
  const wood = canvasTexture(512, 512, (c, w, h) => {
    c.fillStyle = '#a8703f'; c.fillRect(0, 0, w, h);
    for (let row = 0; row < 8; row++) {
      const y = row * 64, shift = (row % 2) * 128;
      for (let i = -1; i < 3; i++) {
        const x = i * 256 + shift;
        c.fillStyle = ['#b57a45', '#a66d3c', '#bd8450', '#9c6436'][(row * 3 + i + 4) % 4];
        c.fillRect(x + 2, y + 2, 252, 60);
        c.fillStyle = '#0000001c';
        for (let k = 0; k < 5; k++) c.fillRect(x + 10 + k * 47, y + 10 + ((k * 23 + row * 7) % 40), 34, 2);
      }
    }
  });
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(9, 9);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ map: wood }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = FLOOR_Y;
  floor.receiveShadow = true;
  scene.add(floor);

  const rugTex = canvasTexture(512, 512, (c, w) => {
    const rings = [['#f4e3c1', 256], ['#c8433f', 244], ['#f4e3c1', 206], ['#e8a13c', 196], ['#c8433f', 160], ['#7d2a3a', 96]];
    for (const [col, r] of rings) { c.fillStyle = col; c.beginPath(); c.arc(w / 2, w / 2, r, 0, 7); c.fill(); }
    c.fillStyle = '#f4e3c1';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      c.beginPath(); c.arc(w / 2 + Math.cos(a) * 225, w / 2 + Math.sin(a) * 225, 7, 0, 7); c.fill();
    }
  });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(10.5, 48), new THREE.MeshLambertMaterial({ map: rugTex }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.y = FLOOR_Y + 0.03;
  rug.receiveShadow = true;
  scene.add(rug);

  // walls with a wooden strip along the bottom
  const wallMat = new THREE.MeshLambertMaterial({ color: 0x46427e });
  const trimMat = new THREE.MeshLambertMaterial({ color: 0x7a4a2c });
  const wall = (w, x, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 26), wallMat);
    m.position.set(x, FLOOR_Y + 13, z); m.rotation.y = ry; scene.add(m);
    const t = new THREE.Mesh(new THREE.BoxGeometry(w, 2.2, 0.3), trimMat);
    t.position.set(x, FLOOR_Y + 1.1, z); t.rotation.y = ry; scene.add(t);
  };
  wall(70, 0, -18, 0);
  wall(60, -24, 0, Math.PI / 2);
  wall(60, 24, 0, -Math.PI / 2);

  // fireplace (back left)
  const fire = new THREE.Group();
  fire.position.set(-10.5, FLOOR_Y, -17.2);
  const brick = canvasTexture(256, 256, (c, w, h) => {
    c.fillStyle = '#6e3b30'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
      c.fillStyle = ['#b5523f', '#a8482f', '#c15f47'][(x + y * 2 + 9) % 3];
      c.fillRect(x * 64 + (y % 2) * 32 + 3, y * 32 + 3, 58, 26);
    }
  });
  const brickMat = new THREE.MeshLambertMaterial({ map: brick });
  const part = (w, h, d, x, y, z, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; fire.add(m); return m;
  };
  part(1.6, 5, 1.6, -2.3, 2.5, 0, brickMat); part(1.6, 5, 1.6, 2.3, 2.5, 0, brickMat); part(6.2, 1.6, 1.6, 0, 4.2, 0, brickMat);
  part(7, 0.4, 2.1, 0, 5.2, 0.1, trimMat);
  part(3.2, 3.4, 0.3, 0, 1.7, -0.5, new THREE.MeshLambertMaterial({ color: 0x1a1216 }));
  part(2.6, 0.5, 0.7, 0, 0.3, 0.2, new THREE.MeshLambertMaterial({ color: 0x4a2c1c }));
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1, 0.5), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd23f : 0xff7a1a }));
    f.position.set(-1 + i * 0.4, 0.9, 0.2 + (i % 2) * 0.2);
    fire.add(f); flames.push(f);
  }
  const fireLight = new THREE.PointLight(0xff8a3d, 120, 40, 1.6);
  fireLight.position.set(0, 2, 2.5);
  fire.add(fireLight);
  scene.add(fire);

  // bookshelf (back right)
  const shelf = new THREE.Group();
  shelf.position.set(10.5, FLOOR_Y, -17.2);
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x6b3f22 });
  const sp = (w, h, d, x, y, z, mat = woodMat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; shelf.add(m); return m;
  };
  sp(7, 5.6, 0.3, 0, 2.8, -0.5, new THREE.MeshLambertMaterial({ color: 0x4a2c1c }));
  sp(0.35, 5.6, 1.5, -3.5, 2.8, 0); sp(0.35, 5.6, 1.5, 3.5, 2.8, 0);
  for (const y of [0.2, 1.95, 3.7, 5.5]) sp(7.3, 0.3, 1.6, 0, y, 0);
  const bookColors = [0xff5a5a, 0xffd23f, 0x3ddc84, 0x3db8ff, 0x8a6bff, 0xff8a3d, 0xff5fa2, 0xf4e3c1];
  for (let row = 0; row < 3; row++) {
    let x = -3.15;
    for (let i = 0; x < 3.0; i++) {
      const w = 0.28 + hash01('b' + row + i) * 0.3, h = 1.0 + hash01('h' + row + i) * 0.5;
      if (hash01('gap' + row + i) > 0.13) {
        sp(w, h, 1.0, x + w / 2, 0.35 + row * 1.75 + h / 2, 0.1,
          new THREE.MeshLambertMaterial({ color: bookColors[Math.floor(hash01('c' + row + i) * bookColors.length)] }));
      }
      x += w + 0.04;
    }
  }
  scene.add(shelf);

  // plants and cushions
  const plant = (x, z, s) => {
    const g = new THREE.Group();
    g.position.set(x, FLOOR_Y, z); g.scale.setScalar(s);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.65, 1.3, 10), new THREE.MeshLambertMaterial({ color: 0xd9734a }));
    pot.position.y = 0.65; pot.castShadow = true; g.add(pot);
    const leaf = new THREE.MeshLambertMaterial({ color: 0x2fa866, flatShading: true });
    [[0, 2.3, 0, 1.2], [-0.7, 1.8, 0.2, 0.8], [0.7, 1.9, -0.1, 0.85], [0.1, 3.2, 0.1, 0.8]].forEach(([px, py, pz, r]) => {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), leaf);
      b.position.set(px, py, pz); b.castShadow = true; g.add(b);
    });
    scene.add(g);
  };
  plant(-17.5, -15.5, 1.5); plant(17.5, -15.5, 1.3); plant(-3.6, -16.3, 1.0);
  const cushion = (x, z, color, s) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 8), new THREE.MeshLambertMaterial({ color, flatShading: true }));
    m.scale.set(s, 0.5 * s, s); m.position.set(x, FLOOR_Y + 0.7 * s, z); m.castShadow = true; scene.add(m);
  };
  cushion(-12.5, -9, 0x3db8ff, 1.2); cushion(13, -9.5, 0xffd23f, 1.3); cushion(15.5, -6.5, 0xff5fa2, 0.9); cushion(-15, -5.5, 0x8a6bff, 1.0);
  cushion(3.4, -15.4, 0x3ddc84, 1.0);

  // a string of party lights along the back wall
  const bulbs = [];
  const lightColors = [0xff5a5a, 0xffd23f, 0x3ddc84, 0x3db8ff, 0xff5fa2];
  for (let i = 0; i <= 28; i++) {
    const u = i / 28, x = -21 + u * 42;
    const y = FLOOR_Y + 5.6 + Math.abs(Math.sin(u * Math.PI * 4)) * -0.8 + 0.8;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: lightColors[i % 5] }));
    b.position.set(x, y, -17.7);
    scene.add(b); bulbs.push(b);
  }

  // lights: soft all-round light, a warm lamp above the table that casts the shadows
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x5a4a78, 1.25));
  const lamp = new THREE.DirectionalLight(0xfff0d0, 1.9);
  lamp.position.set(5, 16, 7);
  lamp.castShadow = true;
  lamp.shadow.mapSize.setScalar(isPhone() ? 1024 : 2048);   // phones: a smaller shadow picture is plenty
  const sc = lamp.shadow.camera;
  sc.left = -13; sc.right = 13; sc.top = 13; sc.bottom = -13; sc.near = 1; sc.far = 50;
  lamp.shadow.bias = -0.0006;
  lamp.shadow.radius = 4;
  scene.add(lamp);
  return { flames, fireLight, bulbs };
}

function buildTable(scene) {
  const felt = canvasTexture(1024, 1024, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 40, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#2fb777'); g.addColorStop(0.75, '#1f9a62'); g.addColorStop(1, '#167a4d');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
    for (let i = 0; i < 9000; i++) {   // felt fuzz
      c.fillStyle = i % 2 ? '#ffffff0b' : '#0000000d';
      c.fillRect(hash01('fx' + i) * w, hash01('fy' + i) * w, 2, 2);
    }
    c.strokeStyle = '#ffffff38'; c.lineWidth = 6;
    c.beginPath(); c.arc(w / 2, w / 2, w * 0.455, 0, 7); c.stroke();
    c.strokeStyle = '#ffffff1e'; c.lineWidth = 3;
    c.beginPath(); c.arc(w / 2, w / 2, w * 0.44, 0, 7); c.stroke();
  });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R, TABLE_R, 0.14, 72),
    [new THREE.MeshLambertMaterial({ color: 0x167a4d }), new THREE.MeshLambertMaterial({ map: felt }), new THREE.MeshLambertMaterial({ color: 0x167a4d })]);
  top.position.y = -0.07;
  top.receiveShadow = true;
  scene.add(top);
  const walnut = new THREE.MeshLambertMaterial({ color: 0x7a4526 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(TABLE_R + 0.22, 0.3, 14, 72), new THREE.MeshLambertMaterial({ color: 0x9a5a30 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = -0.1; rim.castShadow = true; rim.receiveShadow = true;
  scene.add(rim);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(TABLE_R + 0.3, TABLE_R + 0.1, 0.6, 72), walnut);
  skirt.position.y = -0.45; skirt.castShadow = true; scene.add(skirt);
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, 2.6, 16), walnut);
  leg.position.y = -2.0; leg.castShadow = true; scene.add(leg);
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.3, 24), walnut);
  foot.position.y = FLOOR_Y + 0.15; foot.castShadow = true; foot.receiveShadow = true; scene.add(foot);
}

// ---------- the blocky players ----------
const faceCache = new Map();
function faceMaterial(emoji) {
  if (!faceCache.has(emoji)) {
    faceCache.set(emoji, new THREE.MeshLambertMaterial({ map: canvasTexture(128, 128, (c, w) => {
      c.fillStyle = '#fff3d6'; c.fillRect(0, 0, w, w);
      c.font = '86px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(emoji, w / 2, w / 2 + 6);
    }) }));
  }
  return faceCache.get(emoji);
}
function buildBuddy(color, emoji) {
  const g = new THREE.Group();
  const chair = box(2.1, 4.6, 0.35, 0x6b3f22); chair.position.set(0, -0.6, -0.85); g.add(chair);
  const body = box(1.6, 2.6, 1.0, color); body.position.y = -0.3; g.add(body);
  const plain = new THREE.MeshLambertMaterial({ color: 0xfff3d6 });
  const face = faceMaterial(emoji);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.45, 1.45), [face, face, plain, plain, face, face]);
  head.castShadow = true; head.position.y = 1.78; g.add(head);
  const arms = [-1, 1].map(side => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.0, 0.75, 0.1);
    const arm = box(0.42, 0.42, 1.5, color); arm.position.z = 0.65; pivot.add(arm);
    const hand = box(0.46, 0.46, 0.4, 0xfff3d6); hand.position.z = 1.5; pivot.add(hand);
    pivot.rotation.x = 0.35;
    g.add(pivot);
    return pivot;
  });
  return { group: g, head, body, arms, emoji, jump: 0, phase: rand(0, 6) };
}

// ---------- the table itself ----------
export function createTable() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x282448);
  scene.fog = new THREE.Fog(0x282448, 30, 70);
  const camera = new THREE.PerspectiveCamera(42, 1.6, 0.5, 140);
  const room = buildRoom(scene);
  buildTable(scene);

  // glow under the player whose turn it is
  const glowTex = canvasTexture(256, 256, (c, w) => {
    const g = c.createRadialGradient(w / 2, w / 2, 10, w / 2, w / 2, w / 2);
    g.addColorStop(0, '#fff3a0ff'); g.addColorStop(0.5, '#ffe14d66'); g.addColorStop(1, '#ffe14d00');
    c.fillStyle = g; c.fillRect(0, 0, w, w);
  });
  const glowMat = () => new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const turnGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.2), glowMat());
  turnGlow.rotation.x = -Math.PI / 2; turnGlow.position.y = 0.012; turnGlow.visible = false;
  scene.add(turnGlow);
  const drawGlow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 4.2), glowMat());
  drawGlow.rotation.x = -Math.PI / 2; drawGlow.position.set(DRAW_POS.x, 0.014, DRAW_POS.z); drawGlow.visible = false;
  scene.add(drawGlow);
  // faint outlines where the two piles go
  const spotTex = canvasTexture(128, 180, (c, w, h) => {
    c.strokeStyle = '#ffffff55'; c.lineWidth = 5; c.setLineDash([12, 9]);
    c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 12); c.stroke();
  });
  for (const p of [DRAW_POS, DISCARD_POS]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PILE_SCALE * 1.08, PILE_SCALE * CARD_H * 1.06),
      new THREE.MeshBasicMaterial({ map: spotTex, transparent: true, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, 0.008, p.z); scene.add(m);
  }
  const drawHit = new THREE.Mesh(new THREE.BoxGeometry(PILE_SCALE * 1.25, 0.9, PILE_SCALE * CARD_H * 1.15), new THREE.MeshBasicMaterial({ visible: false }));
  drawHit.position.set(DRAW_POS.x, 0.4, DRAW_POS.z);
  scene.add(drawHit);

  // confetti and sparkles
  const MAXP = 420;
  const pMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.17, 0.27), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), MAXP);
  pMesh.frustumCulled = false;
  pMesh.count = 0;
  pMesh.setColorAt(0, new THREE.Color(1, 1, 1));
  scene.add(pMesh);
  const parts = [];
  const dummy = new THREE.Object3D(), tmpColor = new THREE.Color();
  const PARTY = [0xff5a5a, 0xffd23f, 0x3ddc84, 0x3db8ff, 0x8a6bff, 0xff5fa2, 0xffffff, 0xff8a3d];
  function spawn(pos, vel, color, life, size = 1) {
    if (parts.length >= MAXP) parts.shift();
    parts.push({ p: pos.clone(), v: vel.clone(), c: color, life, age: 0, size, r: new THREE.Vector3(rand(0, 6), rand(0, 6), rand(0, 6)), rv: new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9)) });
  }

  // ---------- cards ----------
  const cards = new Map();
  for (const id of newDeck()) {
    const c = createCard(id);
    Object.assign(c, {
      pos: new THREE.Vector3(DRAW_POS.x, 0.02, DRAW_POS.z), quat: new THREE.Quaternion(), scale: PILE_SCALE,
      target: null, anim: null, zone: 'draw', own: false, lift: 0, liftTo: 0, dim: 0, dimTo: 0, hover: 0, hoverTo: 0,
    });
    scene.add(c.group);
    cards.set(id, c);
  }
  const qFaceUp = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const qFaceDown = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  const qYaw = a => new THREE.Quaternion().setFromAxisAngle(UP, a);

  let seats = [], seatKey = '', viewN = 2, current = null, mySeat = -1;
  let handCardH = 1;      // how tall a card in your own hand is, in world units
  let handTopFrac = 0.28; // how far up the screen your hand reaches (0 = bottom, 1 = top)
  let screenW = 1280;     // the screen width in CSS pixels
  let hoverLift = 0.1;    // how far the card under the mouse (or finger) rises, in card heights
  const MIN_STRIP = 40;   // a finger needs at least this many pixels of each card to hit the right one
  let turnRel = -1, turnAt = new THREE.Vector3(), drawHint = 0, partyUntil = 0, partyRel = -1;
  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();

  function seatAngle(rel, n) { return rad(SEAT_ANGLES[n][rel]); }
  function seatSpot(rel, n, r) { const a = seatAngle(rel, n); return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r); }

  function setSeats(state, view) {
    const n = state.seats.length;
    const key = n + ':' + view + ':' + state.seats.map(s => s.id).join(',');
    if (key !== seatKey) {
      for (const b of seats) if (b) scene.remove(b.group);
      seatKey = key; viewN = n;
      seats = state.seats.map((s, i) => {
        const rel = (i - view + n) % n;
        if (rel === 0 && mySeat >= 0) return null;        // that is you: no buddy, you are the camera
        const b = buildBuddy(SEAT_COLORS[i], s.avatar);
        const a = seatAngle(rel, n);
        b.group.position.set(Math.cos(a) * BUDDY_R, 0, Math.sin(a) * BUDDY_R);
        b.group.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        b.rel = rel;
        scene.add(b.group);
        return b;
      });
    }
    state.seats.forEach((s, i) => {      // a robot face when a robot has taken the seat over
      const b = seats[i];
      const emoji = s.gone || s.out ? '🤖' : s.avatar;
      if (b && b.emoji !== emoji) {
        b.emoji = emoji;
        const face = faceMaterial(emoji);
        b.head.material = [face, face, b.head.material[2], b.head.material[3], face, face];
      }
    });
  }

  function pileSlot(base, i, faceUp, id) {
    const pos = new THREE.Vector3(base.x, 0.02 + i * STACK, base.z);
    let quat;
    if (faceUp) {
      pos.x += (hash01(id, 1) - 0.5) * 0.22; pos.z += (hash01(id, 2) - 0.5) * 0.22;
      quat = qYaw((hash01(id, 3) - 0.5) * 0.4).multiply(qFaceUp);
    } else quat = qYaw((hash01(id, 4) - 0.5) * 0.05).multiply(qFaceDown);
    return { pos, quat, scale: PILE_SCALE, zone: faceUp ? 'discard' : 'draw', own: false };
  }
  function ownSlots(hand, out) {
    const k = hand.length;
    const viewH = 2 * HAND_DIST * Math.tan(rad(camera.fov / 2)), viewW = viewH * camera.aspect;
    const hC = Math.min(viewH * 0.26, viewW * 0.3), wC = hC / CARD_H;
    handCardH = hC;
    // A big hand on a narrow screen leaves only a thin strip of each card showing. Then the hand
    // goes into two (or three) rows, so every card keeps a strip wide enough for a finger.
    const minStep = MIN_STRIP / screenW * viewW, ROW = 0.42;
    let rows = 1, per = k, step = 0;
    for (;;) {
      per = Math.ceil(k / rows);
      step = Math.min(wC * 0.68, (viewW * 0.9 - wC) / Math.max(1, per - 1));
      if (step >= minStep || rows === 3) break;
      rows++;
    }
    handTopFrac = (hC * (1.12 + ROW * (rows - 1)) + viewH * 0.012) / viewH;
    sortHand(hand).forEach((id, i) => {
      const row = Math.floor(i / per), inRow = row < rows - 1 ? per : k - per * (rows - 1), j = i - row * per;
      const x = (j - (inRow - 1) / 2) * step, u = x / viewW;
      const up = (rows - 1 - row) * ROW * hC;      // the back rows sit higher, showing their corners
      const local = new THREE.Vector3(x, -viewH / 2 + hC * 0.5 + viewH * 0.012 + up - u * u * hC * 0.55, -HAND_DIST + i * 0.012);
      const quat = camera.quaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -u * 0.34));
      out.set(id, { pos: camera.localToWorld(local), quat, scale: hC / CARD_H, zone: 'hand', own: true });
    });
  }
  function oppSlots(hand, rel, n, out) {
    const a = seatAngle(rel, n), k = hand.length;
    const base = seatSpot(rel, n, HAND_R);
    const tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
    const step = Math.min(0.5, 3.2 / Math.max(1, k - 1));
    const tilt = 0.5;
    hand.forEach((id, i) => {
      const off = (i - (k - 1) / 2) * step;
      const pos = base.clone().addScaledVector(tangent, off);
      pos.y = 0.04 + OPP_SCALE * CARD_H * 0.5 * Math.sin(tilt) + i * 0.004;
      const quat = qYaw(Math.PI / 2 - a - off * 0.09)
        .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2 - tilt));
      out.set(id, { pos, quat, scale: OPP_SCALE, zone: 'hand', own: false });
    });
  }

  function targetsFor(state, me) {
    const n = state.seats.length, view = me >= 0 ? me : 0, out = new Map();
    state.draw.forEach((id, i) => out.set(id, pileSlot(DRAW_POS, i, false, id)));
    state.discard.forEach((id, i) => out.set(id, pileSlot(DISCARD_POS, i, true, id)));
    state.hands.forEach((hand, s) => {
      const rel = (s - view + n) % n;
      if (rel === 0 && me >= 0) ownSlots(hand, out); else oppSlots(hand, rel, n, out);
    });
    return out;
  }

  function snap(c, t) {
    c.pos.copy(t.pos); c.quat.copy(t.quat); c.scale = t.scale; c.anim = null;
  }
  function go(c, t, now, delay, dur, arc, sound) {
    c.anim = { p0: c.pos.clone(), q0: c.quat.clone(), s0: c.scale, p1: t.pos, q1: t.quat, s1: t.scale, start: now + delay, dur, arc, sound, begun: false };
  }

  /**
   * Shows a game state. Cards slide from wherever they are to wherever the
   * state puts them. mode: 'deal' (fly out from the pile one by one),
   * 'snap' (jump there, no animation) or nothing (a normal move).
   */
  function sync(state, me, mode) {
    current = state; mySeat = me;
    camera.updateMatrixWorld();
    setSeats(state, me >= 0 ? me : 0);
    const now = performance.now();
    const tg = targetsFor(state, me);
    const n = state.seats.length;

    if (mode === 'deal') {
      // Everything starts in one neat pile, then flies out in dealing order.
      const order = [...state.draw, ...state.discard, ...state.hands.flat()];
      order.forEach((id, i) => { const c = cards.get(id); snap(c, pileSlot(DRAW_POS, i, false, id)); c.target = null; c.zone = 'draw'; c.own = false; });
      const size = state.hands[0].length;
      const first = state.last?.seat ?? 0;
      state.hands.forEach((hand, s) => hand.forEach((id, j) => {
        cards.get(id).dealDelay = 350 + (j * n + ((s - first + n) % n)) * 95;
      }));
      for (const id of state.discard) cards.get(id).dealDelay = 350 + size * n * 95 + 250;
    }
    let moved = 0;
    for (const [id, t] of tg) {
      const c = cards.get(id);
      const old = c.target;
      const same = old && old.zone === t.zone && old.own === t.own && old.pos.distanceToSquared(t.pos) < 1e-6 && Math.abs(old.quat.dot(t.quat)) > 0.99999 && Math.abs(old.scale - t.scale) < 1e-4;
      const zoneChanged = !old || old.zone !== t.zone || old.own !== t.own;
      if (!t.own) { c.liftTo = 0; c.dimTo = 0; c.hoverTo = 0; c.glow.visible = false; }
      c.zone = t.zone; c.own = t.own; c.target = t;
      c.front.castShadow = c.back.castShadow = !t.own;
      if (same) continue;
      if (mode === 'snap') { snap(c, t); continue; }
      if (mode === 'deal') {
        if (t.zone === 'draw') { snap(c, t); continue; }
        go(c, t, now, c.dealDelay || 0, 420, 1.3, 'deal');
        continue;
      }
      const dist = c.pos.distanceTo(t.pos);
      if (zoneChanged) go(c, t, now, t.zone === 'draw' ? (moved++) * 14 : 0, 460, clamp(dist * 0.18, 0.4, 1.6), null);
      else go(c, t, now, 0, 240, 0, null);
    }
  }

  /** Which of your cards glow (a Set of ids, or null for none), and how hard the draw pile hints (0, 1 or 2). */
  function setPlayable(set, hint = 0) {
    drawHint = hint;
    for (const c of cards.values()) {
      if (!c.own) continue;
      const on = !!set && set.has(c.id);
      c.liftTo = on ? 0.12 : 0;
      c.dimTo = set && !on ? 1 : 0;
      c.glow.visible = on;
      if (!on) c.hoverTo = 0;
    }
  }
  /** The card under the mouse (or the finger) rises a little; `lift` is how far, in card heights. */
  function setHover(id, lift = 0.1) {
    if (id) hoverLift = lift;
    for (const c of cards.values()) c.hoverTo = c.own && c.id === id ? 1 : 0;
  }
  function setTurn(rel) {
    turnRel = rel;
    turnGlow.visible = rel >= 0;
    if (rel >= 0) {
      const a = seatAngle(rel, viewN);
      turnAt.copy(seatSpot(rel, viewN, rel === 0 ? 3.9 : HAND_R));
      turnGlow.rotation.z = Math.atan2(-Math.cos(a), -Math.sin(a));
    }
  }

  function pick(clientX, clientY, rect) {
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    // Pick against where the cards rest, not where the hovered card has risen to, so a finger sliding
    // along the hand always lands on the card that was under it.
    const mine = [];
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    for (const c of cards.values()) {
      if (!c.own) continue;
      c.group.position.copy(c.pos).addScaledVector(camUp, c.lift * handCardH);
      c.group.quaternion.copy(c.quat);
      c.group.scale.setScalar(c.scale);
      c.group.updateMatrixWorld(true);
      mine.push(c.front);
    }
    const hit = raycaster.intersectObjects(mine, false)[0];
    if (hit) return { type: 'card', card: hit.object.userData.card };
    if (raycaster.intersectObject(drawHit, false).length) return { type: 'draw' };
    return null;
  }

  // ---------- effects ----------
  function sparkle(big) {
    const at = new THREE.Vector3(DISCARD_POS.x, 0.4, DISCARD_POS.z);
    for (let i = 0; i < (big ? 70 : 12); i++) {
      const a = rand(0, Math.PI * 2), sp = rand(1.5, big ? 7 : 3.5);
      spawn(at, new THREE.Vector3(Math.cos(a) * sp, rand(2, big ? 8 : 4), Math.sin(a) * sp), big ? PARTY[i % PARTY.length] : 0xffe14d, rand(0.5, big ? 1.5 : 0.8), big ? 1 : 0.7);
    }
  }
  function party(rel) {
    partyUntil = performance.now() + 6000;
    partyRel = rel;
    for (let i = 0; i < 220; i++) {
      spawn(new THREE.Vector3(rand(-6, 6), rand(6, 13), rand(-5, 4)), new THREE.Vector3(rand(-1.5, 1.5), rand(-3, 1), rand(-1.5, 1.5)), PARTY[i % PARTY.length], rand(2.5, 5), 1.3);
    }
    const from = seatSpot(rel, viewN, rel === 0 ? 4.2 : HAND_R);
    for (let i = 0; i < 120; i++) {
      spawn(new THREE.Vector3(from.x, 0.5, from.z), new THREE.Vector3(rand(-4, 4), rand(7, 15), rand(-4, 4)), PARTY[i % PARTY.length], rand(1.5, 3.5), 1.2);
    }
  }
  function stopParty() { partyUntil = 0; partyRel = -1; parts.length = 0; }

  // ---------- every frame ----------
  const camUp = new THREE.Vector3(), tmpV = new THREE.Vector3();
  const DIM = new THREE.Color(0x8d8d9d), WHITE = new THREE.Color(0xffffff);
  function update(dt, now) {
    const t = now / 1000;
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
    for (const c of cards.values()) {
      const a = c.anim;
      if (a && now >= a.start) {
        if (!a.begun) { a.begun = true; a.p0.copy(c.pos); a.q0.copy(c.quat); a.s0 = c.scale; if (a.sound) sounds[a.sound](); }
        const u = clamp((now - a.start) / a.dur, 0, 1), e = ease(u);
        c.pos.lerpVectors(a.p0, a.p1, e);
        c.pos.y += Math.sin(Math.PI * e) * a.arc;
        c.quat.slerpQuaternions(a.q0, a.q1, e);
        c.scale = lerp(a.s0, a.s1, e);
        if (u >= 1) c.anim = null;
      }
      const k = Math.min(1, dt * 14);
      c.lift += (c.liftTo - c.lift) * k;
      c.hover += (c.hoverTo - c.hover) * k;
      c.dim += (c.dimTo - c.dim) * k;
      c.group.position.copy(c.pos);
      if (c.own) c.group.position.addScaledVector(camUp, (c.lift + c.hover * hoverLift) * handCardH);
      c.group.quaternion.copy(c.quat);
      c.group.scale.setScalar(c.scale * (1 + c.hover * 0.05));
      c.frontMat.color.lerpColors(WHITE, DIM, c.dim);
    }

    // players: a little bobbing, bouncing on their turn, jumping when they win
    for (const b of seats) {
      if (!b) continue;
      const active = b.rel === turnRel, won = b.rel === partyRel && now < partyUntil;
      const bob = Math.sin(t * 2 + b.phase);
      b.head.position.y = 1.78 + bob * 0.03 + (active ? Math.abs(Math.sin(t * 5)) * 0.1 : 0);
      b.head.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.05;
      b.head.rotation.y = active ? Math.sin(t * 2.5) * 0.25 : 0;
      b.group.position.y = won ? Math.abs(Math.sin(t * 7 + b.phase)) * 0.8 : 0;
      b.arms.forEach((arm, i) => {
        const want = won ? -1.9 + Math.sin(t * 14 + i * 3) * 0.3 : 0.35 + (active ? Math.sin(t * 8 + i * 3) * 0.08 : 0);
        arm.rotation.x += (want - arm.rotation.x) * Math.min(1, dt * 10);
      });
    }

    // glows
    if (turnGlow.visible) {
      turnGlow.position.x += (turnAt.x - turnGlow.position.x) * Math.min(1, dt * 7);
      turnGlow.position.z += (turnAt.z - turnGlow.position.z) * Math.min(1, dt * 7);
      turnGlow.material.opacity = 0.55 + Math.sin(t * 4) * 0.2;
    }
    drawGlow.visible = drawHint > 0;
    if (drawHint) drawGlow.material.opacity = drawHint === 2 ? 0.75 + Math.sin(t * 7) * 0.25 : 0.3 + Math.sin(t * 3) * 0.1;

    // the fire and the party lights
    room.flames.forEach((f, i) => {
      const s = 0.7 + Math.abs(Math.sin(t * (5 + i) + i * 1.7)) * 0.9;
      f.scale.y = s; f.position.y = 0.55 + s * 0.5;
    });
    room.fireLight.intensity = 110 + Math.sin(t * 9) * 18 + Math.sin(t * 23) * 10;
    room.bulbs.forEach((b, i) => b.scale.setScalar(0.85 + 0.3 * Math.max(0, Math.sin(t * 2 + i * 1.3))));

    // particles
    if (now < partyUntil && Math.random() < dt * 40) {
      spawn(new THREE.Vector3(rand(-7, 7), 12, rand(-6, 4)), new THREE.Vector3(rand(-1, 1), rand(-2, 0), rand(-1, 1)), PARTY[Math.floor(rand(0, PARTY.length))], rand(2.5, 4.5), 1.3);
    }
    let live = 0;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.age += dt;
      if (p.age > p.life) { parts.splice(i, 1); continue; }
      p.v.y -= 9 * dt;
      p.v.multiplyScalar(1 - dt * 1.4);
      p.p.addScaledVector(p.v, dt);
      if (p.p.y < 0.03 && Math.hypot(p.p.x, p.p.z) < TABLE_R) { p.p.y = 0.03; p.v.set(0, 0, 0); p.rv.set(0, 0, 0); }
      p.r.addScaledVector(p.rv, dt);
    }
    for (const p of parts) {
      dummy.position.copy(p.p);
      dummy.rotation.set(p.r.x, p.r.y, p.r.z);
      dummy.scale.setScalar(p.size * Math.min(1, (p.life - p.age) * 3));
      dummy.updateMatrix();
      pMesh.setMatrixAt(live, dummy.matrix);
      pMesh.setColorAt(live, tmpColor.set(p.c));
      live++;
    }
    pMesh.count = live;
    pMesh.instanceMatrix.needsUpdate = true;
    if (pMesh.instanceColor) pMesh.instanceColor.needsUpdate = true;
  }

  function resize(w, h) {
    screenW = w;
    camera.aspect = w / h;
    // On tall, narrow screens step back so the whole table still fits.
    const back = Math.max(1, 1.15 / camera.aspect);
    camera.position.set(0, 10.2 * back, 11.6 * back);
    camera.lookAt(0, 0, -1.0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (current) sync(current, mySeat, 'snap');
  }

  /** Where things are on the screen (0..1 across and down), for the HTML labels. */
  function project(v) {
    tmpV.copy(v).project(camera);
    return { x: (tmpV.x + 1) / 2, y: (1 - tmpV.y) / 2 };
  }
  function anchors() {
    const n = viewN, below = DISCARD_POS.z + PILE_SCALE * CARD_H * 0.5 + 0.42;
    return {
      seats: Array.from({ length: n }, (_, rel) => {
        const p = seatSpot(rel, n, BUDDY_R), deg = SEAT_ANGLES[n][rel];
        // Players in the far corners and straight across sit near the top of
        // the screen, so their name tag goes beside their head, not above it.
        const align = deg === 270 || deg === 205 ? 'right' : deg === 335 ? 'left' : 'above';
        if (align === 'above') p.y = 3.0; else { p.y = 1.9; p.x += align === 'right' ? 1.25 : -1.25; }
        return { ...project(p), align };
      }),
      suit: project(new THREE.Vector3(DISCARD_POS.x, 0.05, below)),
      draw: project(new THREE.Vector3(DRAW_POS.x, 0.05, below)),
    };
  }

  /** A pretty pile of cards for behind the menu: the four eights fanned out, face up. */
  function attract() {
    stopParty();
    const eights = ['8S', '8H', '8C', '8D'];
    const rest = newDeck().filter(c => !eights.includes(c));
    const fake = { seats: [{ id: 'a', avatar: '🦊' }, { id: 'b', avatar: '🤖' }], hands: [[], []], draw: rest, discard: [], last: null };
    current = null; mySeat = -1;
    setSeats(fake, 0);
    for (const b of seats) if (b) scene.remove(b.group);
    seats = []; seatKey = '';
    setTurn(-1); setPlayable(null, 0);
    rest.forEach((id, i) => { const c = cards.get(id); const t = pileSlot(new THREE.Vector3(-2.6, 0, -0.6), i, false, id); snap(c, t); c.target = null; c.own = false; c.zone = 'draw'; c.glow.visible = false; c.dim = c.dimTo = 0; c.lift = c.liftTo = 0; });
    eights.forEach((id, i) => {
      const c = cards.get(id);
      const t = { pos: new THREE.Vector3(0.2 + i * 1.25, 0.03 + i * 0.01, 0.3 - Math.abs(i - 1.5) * -0.25), quat: qYaw((1.5 - i) * 0.22).multiply(qFaceUp), scale: 1.9 };
      snap(c, t); c.target = null; c.own = false; c.zone = 'discard'; c.glow.visible = false; c.dim = c.dimTo = 0; c.lift = c.liftTo = 0;
      c.front.castShadow = c.back.castShadow = true;
    });
  }

  /** How far up the screen your own hand reaches (0 = bottom, 1 = top). */
  const handTop = () => handTopFrac;
  return { scene, camera, sync, update, resize, pick, setPlayable, setHover, setTurn, anchors, handTop, sparkle, party, stopParty, attract, cards };
}
