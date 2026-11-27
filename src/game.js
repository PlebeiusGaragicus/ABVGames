import { THREE, TOUCH_DEVICE, touchUI, keys, wasPressed, mouse, axisX, axisY, lookX, lookY, edgeLook, clamp, wrapAngle, rand, sfx, jingle, mulberry } from './common.js';
import { KIND_NAMES, SLIDE, LIFT, CROW_UP, BOUNCE_V, ZOOM_X } from './levels.js';
import { flat, cloudGeometry, makePigeon, posePigeon, makeCrow, makeWeapon, makeRocket, makeFlash, makeBread, makeNest, makeFlag, makeTrampoline, makeSpeedPad, makeRainbow, makeSky, SKY_LOW } from './models.js';

// ---------- the upgrade rules ----------
export const MAX_UPGRADE = 5;
export const FLY_TIME = [0, 0.6, 1.2, 2, 3, 4.5];   // seconds of flapping at each Wings level
export const AMMO_CAP = [1, 2, 3, 4, 6, 8];         // shots per pistol at each Ammo level
export const upgradeCost = lvl => 2 * 2 ** lvl;     // 2, 4, 8, 16, 32 pigeon bucks

const GRAVITY = 28, JUMP_V = 11.5, RUN = 8, FLY_SPEED = 9, FLY_UP = 5.5;
const FALL_Y = -24, BULLET_V = 55, MAX_HEARTS = 2;
const WHITE = new THREE.Color(0xffffff);
const GIANT_TIME = 8, GIANT_SIZE = 2.6;   // giant mode (nothing turns it on right now; bread crumbs heal instead)
const ZOOM_TIME = 4;                      // seconds of super speed after a speed cloud
const ROCKET_V = 34, BOOM_R = 7;          // the owner's rocket launcher: slower shots, but a big boom
const POOF_BACK = 3;                     // seconds a vanishing cloud stays gone


// Lots of little tumbling bits (feathers, puffs, confetti) drawn in one go.
export class Particles {
  constructor(scene, max = 600, geo = new THREE.BoxGeometry(1, 0.3, 0.7), mat = flat(0xffffff)) {
    this.max = max;
    this.list = [];
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();
    scene.add(this.mesh);
  }
  // base: a starting push shared by every bit, like the speed of whatever dropped it
  emit(pos, n, { color = 0xffffff, speed = 4, up = 2, size = 0.25, life = 0.8, gravity = 9, spread = 0.3, base = null } = {}) {
    const colors = Array.isArray(color) ? color : [color];
    for (let i = 0; i < n && this.list.length < this.max; i++) {
      const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * Math.PI;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.list.push({
        x: pos.x + rand(-spread, spread), y: pos.y + rand(-spread, spread), z: pos.z + rand(-spread, spread),
        vx: Math.cos(a) * Math.cos(e) * s + (base?.x ?? 0), vy: Math.sin(e) * s + up + (base?.y ?? 0), vz: Math.sin(a) * Math.cos(e) * s + (base?.z ?? 0),
        rx: rand(0, 6), ry: rand(0, 6), spin: rand(-8, 8),
        life: life * rand(0.7, 1.2), age: 0, size: size * rand(0.7, 1.3), gravity,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }
  update(dt) {
    const { list, mesh, dummy, color } = this;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= p.gravity * dt;
      p.vx *= 1 - 1.5 * dt; p.vz *= 1 - 1.5 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
      const k = p.size * Math.min(1, (1 - p.age / p.life) * 3);
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, 0);
      dummy.scale.setScalar(k);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, color.setHex(p.color));
      list[n++] = p;
    }
    list.length = n;
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}

// Gold coins: little discs that glow a bit so they always look shiny.
export const makeCoins = (scene, max) => new Particles(scene, max,
  new THREE.CylinderGeometry(0.5, 0.5, 0.14, 10), flat(0xffffff, { emissive: 0xb88a00, emissiveIntensity: 0.9 }));

export function createGame(opts) {
  const level = opts.level;
  const rocket = opts.weapon === 'rocket';
  const gunName = rocket ? 'Rocket Launcher' : 'Pigeon Pistol';
  const SHOT_V = rocket ? ROCKET_V : BULLET_V;
  const noFly = !!opts.custom?.noFly;   // a made level can switch flying off
  let flyMax = noFly ? 0 : FLY_TIME[opts.fly], ammoCap = AMMO_CAP[opts.ammo];
  const rng = mulberry(level * 7919 + 13);
  const R = (a, b) => a + rng() * (b - a);

  // ---------- sky, light, far-away stuff ----------
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY_LOW.getHex(), 70, 270);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 700);
  scene.add(camera);   // so the blaster you aim with can ride on it

  const sky = makeSky();
  scene.add(sky);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x7fa2e0, 1.4));
  const sun = new THREE.DirectionalLight(0xfffaf0, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(TOUCH_DEVICE ? 1024 : 2048);   // iPads and phones get a lighter shadow
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 220 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0006;
  scene.add(sun, sun.target);
  const SUN_OFF = new THREE.Vector3(34, 80, 22);
  const sunBall = new THREE.Mesh(new THREE.IcosahedronGeometry(22, 1), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
  scene.add(sunBall);

  const sea = new THREE.Mesh(new THREE.CircleGeometry(600, 28), flat(0xb9d6fb));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -38;
  scene.add(sea);

  // ---------- the course ----------
  const clouds = [], path = [], pistolSpots = [], crumbSpots = [], flags = [];
  const mats = {
    start: flat(0xf6f9ff), normal: flat(0xf6f9ff), side: flat(0xf6f9ff),
    moving: flat(0xd9c4ff), checkpoint: flat(0xffefb8), goal: flat(0xffdf8a), decor: flat(0xe6f0ff), bounce: flat(0xa8f0d2), speed: flat(0x8fdcff),
  };
  mats.vanish = mats.normal;   // a vanishing cloud is a trap: it looks just like a normal cloud
  function addCloud(c) {
    c.mesh = new THREE.Mesh(cloudGeometry(c.r, rng), mats[c.kind]);
    c.mesh.position.set(c.x, c.y, c.z);
    c.mesh.castShadow = c.mesh.receiveShadow = true;
    scene.add(c.mesh);
    c.bx = c.x; c.by = c.y; c.bz = c.z; c.dx = c.dy = c.dz = 0;
    c.R = c.r + 0.2;
    clouds.push(c);
    return c;
  }
  function addFlag(c) {
    c.flag = makeFlag();
    c.mesh.add(c.flag);
    flags.push(c);
  }
  const crowHomes = [];   // only for levels from the Level Maker
  if (opts.custom) {
    // A level somebody built: put every cloud exactly where they put it.
    opts.custom.clouds.forEach((d, i) => {
      const kind = i === 0 ? 'start' : KIND_NAMES[d.k] ?? 'normal';
      const c = addCloud({ x: d.x, y: d.y, z: d.z, r: d.r, kind, idx: i });
      if (kind === 'moving') {
        c.move = d.k === 'my' ? { ax: 0, ay: 1, az: 0, amp: LIFT, sp: 1.2, ph: i * 1.7 }
          : { ax: d.k === 'mx' ? 1 : 0, ay: 0, az: d.k === 'mz' ? 1 : 0, amp: SLIDE, sp: 1.2, ph: i * 1.7 };
      }
      path.push(c);
      if (kind === 'checkpoint') addFlag(c);
      if (kind === 'bounce') c.mesh.add(makeTrampoline(c.r));
      if (kind === 'speed') c.mesh.add(makeSpeedPad(c.r));
      if (d.i === 'p') pistolSpots.push(c);
      if (d.i === 'b') crumbSpots.push(c);
    });
    // Each crow flies in a small loop around the spot it was put.
    for (const k of opts.custom.crows ?? []) crowHomes.push({ x: k.x, y: k.y - CROW_UP, z: k.z, loop: 3.5 });
  } else {
    const n = Math.min(24 + level * 5, 64);
    let x = 0, y = 0, z = 0, h = 0;
    path.push(addCloud({ x, y, z, r: 5, kind: 'start', idx: 0 }));
    for (let i = 1; i <= n; i++) {
      const prev = path[i - 1], last = i === n, cp = !last && i % 7 === 0;
      let kind = last ? 'goal' : cp ? 'checkpoint' : 'normal';
      if (kind === 'normal' && i > 3 && prev.kind !== 'moving' && rng() < Math.min(0.14 + level * 0.04, 0.34)) kind = 'moving';
      const r = last ? 6 : cp ? 4.6 : R(2.5, 3.9) - Math.min(0.5, (level - 1) * 0.08);
      h = clamp(h + R(-0.7, 0.7), -1.2, 1.2);
      const vert = kind === 'moving' && rng() < 0.4;
      const dy = vert ? R(-0.4, 0.2) : prev.move?.ay ? R(-0.9, 0) : R(-1.6, 1.4);
      const gap = Math.max(1.2, R(2.0, 3.6 + Math.min(1.2, (level - 1) * 0.2)) - Math.max(0, dy) * 0.9);
      const d = prev.r + r + gap;
      x += Math.sin(h) * d; z += Math.cos(h) * d; y = clamp(y + dy, -5, 12);
      const c = addCloud({ x, y, z, r, kind, idx: i });
      if (kind === 'moving') {
        c.move = vert ? { ax: 0, ay: 1, az: 0, amp: 1.4, sp: R(1.0, 1.5), ph: R(0, 6) }
          : { ax: Math.cos(h), ay: 0, az: -Math.sin(h), amp: 2.2, sp: R(0.9, 1.4), ph: R(0, 6) };
      }
      path.push(c);
      // A bread crumb on the main path, every so often.
      if (!last && !cp && i % 9 === 4) crumbSpots.push(c);
      if (cp) addFlag(c);
      // A little side cloud with a pigeon pistol on it, every so often.
      if (!last && i % 5 === 2) {
        const s = rng() < 0.5 ? -1 : 1, sr = R(2.3, 2.9), sd = r + sr + R(2.0, 3.0);
        pistolSpots.push(addCloud({ x: x + Math.cos(h) * s * sd, y: y + R(0.2, 1.1), z: z - Math.sin(h) * s * sd, r: sr, kind: 'side' }));
      }
    }
  }
  const goal = clouds.find(c => c.kind === 'goal') ?? path[path.length - 1];
  {
    const nest = makeNest();
    goal.mesh.add(nest);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 120, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.22, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    beam.position.y = 60;
    goal.mesh.add(beam);
    const prev = opts.custom ? path[0] : path[path.length - 2];
    const rb = makeRainbow(13);
    rb.position.set(0, -2, 0);
    rb.rotation.y = Math.atan2(goal.x - prev.x, goal.z - prev.z);
    rb.translateZ(5);
    goal.mesh.add(rb);
  }
  // Clouds just for looks: far below and high above, never at jumping height.
  {
    let minX = 0, maxX = 0, maxZ = 0;
    for (const c of path) { minX = Math.min(minX, c.x); maxX = Math.max(maxX, c.x); maxZ = Math.max(maxZ, c.z); }
    for (let i = 0; i < 46; i++) {
      const high = rng() < 0.3, r = R(6, 15);
      const m = new THREE.Mesh(cloudGeometry(r, rng), mats.decor);
      m.position.set(R(minX - 170, maxX + 170), high ? R(34, 80) : R(-36, -16), R(-120, maxZ + 200));
      m.scale.y = 1.6;
      scene.add(m);
    }
  }

  // ---------- pickups: pigeon pistols and bread crumbs ----------
  function makePickup(c, kind) {
    const g = new THREE.Group();
    const item = kind === 'bread' ? makeBread() : makeWeapon(opts.weapon, opts.pistolSkin);
    item.scale.setScalar(kind === 'bread' ? 1.5 : rocket ? 1.7 : 2.3);
    g.add(item);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 4, 20),
      new THREE.MeshBasicMaterial({ color: kind === 'bread' ? 0xff4d6d : 0xffe066, transparent: true, opacity: 0.8 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.9;
    g.add(ring);
    g.position.set(c.x, c.y + 1.5, c.z);
    scene.add(g);
    return { cloud: c, kind, g, item, ring, active: true, timer: 0 };
  }
  const pickups = [...pistolSpots.map(c => makePickup(c, 'pistol')), ...crumbSpots.map(c => makePickup(c, 'bread'))];

  // ---------- the pigeon ----------
  const pigeon = makePigeon(opts.pigeonSkin, opts.pistolSkin, opts.weapon);
  scene.add(pigeon);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.62, 14),
    new THREE.MeshBasicMaterial({ color: 0x1b2a55, transparent: true, opacity: 0.3, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2;
  scene.add(blob);

  // Start standing on the first cloud, looking at the nearest other cloud.
  const first = path[0];
  pigeon.position.set(first.x, first.y, first.z);
  const next = opts.custom
    ? path.slice(1).reduce((a, c) => !a || Math.hypot(c.x - first.x, c.z - first.z) < Math.hypot(a.x - first.x, a.z - first.z) ? c : a, null) ?? first
    : path[1];
  const startYaw = Math.atan2(next.x - first.x, next.z - first.z);
  const P = {
    pos: pigeon.position, vel: new THREE.Vector3(), yaw: startYaw,
    grounded: true, ground: path[0], coyote: 0, jumpBuf: 0,
    hearts: MAX_HEARTS, invuln: 0, flyE: flyMax, flapping: false, flapSfx: 0,
    ammo: 0, walk: 0, aimT: 0, checkpoint: path[0], spin: 0,
    zoom: 0,             // seconds of super speed left, from a speed cloud
    giant: 0, size: 1,   // giant = seconds of bread crumb power left, size = how big right now
    kick: 0,             // 1 right after a shot, fades to 0: the pistol kick-back
    ads: 0,              // 0 = normal view, 1 = looking down the sights (right mouse button)
  };

  // The blaster you see when you aim down the sights. It rides on the camera,
  // placed so the back notch and the front post line up on the middle of the screen.
  const view = new THREE.Group();
  const viewGun = makeWeapon(opts.weapon, opts.pistolSkin);
  const SIGHT = viewGun.userData;
  const viewFlash = makeFlash(shotColor0());
  viewFlash.position.set(0, 0.02, SIGHT.muzzleZ);
  viewGun.add(viewFlash);
  viewGun.traverse(o => { o.castShadow = false; });
  viewGun.rotation.y = Math.PI;
  view.add(viewGun);
  view.visible = false;
  camera.add(view);
  const ADS_FOV = rocket ? 46 : 40, EYE_BACK = rocket ? 0.72 : 1.0;
  function shotColor0() { return opts.pistolSkin?.shots?.[0] ?? opts.pistolSkin?.shot ?? 0xffe14d; }
  const cam = { yaw: startYaw, pitch: 0.3, target: new THREE.Vector3(first.x, first.y + 1.7, first.z), dir: new THREE.Vector3() };

  const particles = new Particles(scene);
  // The Golden King drops a trail of spinning gold coins when it flies.
  const coins = opts.pigeonSkin?.coinTrail ? makeCoins(scene, 240) : null;
  let coinT = 0, coinN = 0;
  const bullets = [], booms = [];
  const boomGeo = new THREE.IcosahedronGeometry(1, 1);
  let shake = 0;
  const bulletGeo = new THREE.OctahedronGeometry(0.24);
  // One colour for every shot, or the next colour from the skin's list each time.
  const shotColors = opts.pistolSkin?.shots ?? [opts.pistolSkin?.shot ?? 0xffe14d];
  const bulletMats = shotColors.map(color => new THREE.MeshBasicMaterial({ color }));
  let shotN = 0;
  const crows = [];
  let T = 0, phase = 'intro', phaseT = 0, grace = 0, kills = 0, spawnT = 6, cawT = 0, emptyT = 0, fullT = 0, progress = 0;
  const crowTarget = opts.custom ? crowHomes.length : Math.min(3 + level * 2, 13);
  const crowSpeed = Math.min(5.0 + level * 0.3, 7.2);
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

  function spawnCrow(home) {
    const g = makeCrow();
    if (home.loop) g.position.set(home.x + home.loop, home.y + CROW_UP, home.z);
    else g.position.set(home.x + rand(-4, 4), home.y + rand(5, 8), home.z + rand(-4, 4));
    scene.add(g);
    crows.push({ g, pos: g.position, vel: new THREE.Vector3(), state: 'patrol', home, a: home.loop ? 0 : rand(0, 6), fleeT: 0, flap: rand(0, 6) });
  }
  for (const home of crowHomes) spawnCrow(home);
  for (let i = 0; !opts.custom && i < crowTarget; i++) {
    const idx = Math.round(6 + (i + 0.5) * (path.length - 8) / crowTarget);
    spawnCrow(path[clamp(idx, 6, path.length - 2)]);
  }

  // ---------- helpers ----------
  const feathers = (pos, n, color) => particles.emit(pos, n, { color, speed: 5, up: 3, size: 0.32, life: 1.1, gravity: 7 });
  const center = () => tmp.copy(P.pos).setY(P.pos.y + 0.8 * P.size);

  function hurt(from) {
    P.hearts--;
    P.invuln = 2;
    const dx = P.pos.x - from.x, dz = P.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
    P.vel.set(dx / d * 5, 6.5, dz / d * 5);
    P.grounded = false; P.ground = null; P.coyote = 0;
    feathers(center(), 14, [0xa9b2c6, 0xcfd5e2, 0x6c7691]);
    sfx(180, 0.25, 'sawtooth', 0.09, -120);
    opts.onHurt?.();
    if (P.hearts <= 0) {
      phase = 'dying'; phaseT = 0;
      P.vel.y = 10;
      if (document.pointerLockElement) document.exitPointerLock();
      jingle([392, 330, 262, 196], 0.16, 'triangle', 0.08);
    }
  }

  function respawn() {
    const c = P.checkpoint;
    P.pos.set(c.x, c.y + 4, c.z);
    P.vel.set(0, 0, 0);
    P.grounded = false; P.ground = null;
    P.invuln = 2.5; P.zoom = 0;
    grace = 2.5;
    for (const k of crows) if (k.state === 'chase') k.state = 'patrol';
    sfx(300, 0.3, 'triangle', 0.07, -180);
    opts.toast?.('Whoops! Back to the last flag.');
  }

  function land(c, fallSpeed) {
    P.pos.y = c.y; P.vel.y = 0;
    P.grounded = true; P.ground = c; P.bounced = false;
    if (fallSpeed > 5) {
      const big = P.giant > 0;
      particles.emit(P.pos, big ? 26 : 8, { color: 0xffffff, speed: big ? 6 : 2.5, up: 1, size: big ? 0.6 : 0.3, life: 0.5, gravity: 2, spread: big ? 1 : 0.3 });
      big ? sfx(70, 0.25, 'sine', 0.14, -30) : sfx(140, 0.08, 'sine', 0.07, -60);
    }
    if (c.idx > progress) progress = c.idx;
    if (c.kind === 'speed') {
      if (P.zoom <= 0) { sfx(260, 0.4, 'sawtooth', 0.06, 900); jingle([784, 988, 1319], 0.06, 'square', 0.05); opts.toast?.('ZOOM! Super speed!'); }
      P.zoom = ZOOM_TIME;
    }
    if (c.kind === 'bounce' && phase !== 'winning') {   // boing! straight back up, much higher than a jump
      P.vel.y = BOUNCE_V; P.grounded = false; P.ground = null; P.coyote = 0; P.jumpBuf = 0;
      P.bounced = true; P.flyE = flyMax;
      c.boing = 0.5;
      particles.emit(P.pos, 12, { color: [0xa8f0d2, 0xffffff, 0xffd23f], speed: 4, up: 2, size: 0.28, life: 0.5, gravity: 3, spread: 0.6 });
      sfx(150, 0.3, 'sine', 0.12, 420); sfx(300, 0.22, 'triangle', 0.05, 500, 0.03);
    }
    if (c.kind === 'vanish') poof(c);
    if (c.kind === 'checkpoint' && P.checkpoint !== c && (opts.custom || c.idx > (P.checkpoint.idx ?? 0))) {
      P.checkpoint = c;
      c.flag.userData.cloth.material.color.setHex(0x3ddc84);
      const healed = P.hearts < MAX_HEARTS;
      P.hearts = MAX_HEARTS;
      particles.emit(tmp.set(c.x, c.y + 2.4, c.z), 20, { color: [0x3ddc84, 0xffffff, 0xffd23f], speed: 4, up: 3, size: 0.22, life: 1 });
      jingle([523, 659, 784], 0.09, 'triangle');
      opts.toast?.(healed ? 'Checkpoint! Hearts refilled.' : 'Checkpoint!');
    }
    if (c.kind === 'goal' && phase === 'play') {
      phase = 'winning'; phaseT = 0;
      P.vel.set(0, 0, 0);
      if (document.pointerLockElement) document.exitPointerLock();
      jingle([523, 659, 784, 1047, 784, 1047, 1319], 0.12, 'square', 0.07);
    }
  }

  function fire() {
    if (P.ammo <= 0) {
      if (emptyT <= 0) { emptyT = 1.5; sfx(120, 0.06, 'square', 0.05); opts.toast?.(rocket ? 'No rocket launcher! Look for one on a side cloud.' : 'No pistol! Look for one on a side cloud.'); }
      return;
    }
    P.ammo--;
    P.kick = 1;
    P.aimT = 0.45;
    P.yaw = cam.yaw;
    const start = new THREE.Vector3(P.pos.x + Math.sin(cam.yaw) * 0.8 * P.size, P.pos.y + P.size, P.pos.z + Math.cos(cam.yaw) * 0.8 * P.size);
    // Down the sights, the shot leaves from right in front of your eye.
    if (P.ads > 0.6) { start.copy(camera.position).addScaledVector(cam.dir, 2.2); start.y -= 0.14; }
    // A little aim help: if a crow is close to the crosshair, shoot where it's going.
    // The owner's aimbot always picks the crow it is locked on to.
    // (With the aimbot on, the shot also homes in on it: see updateBullets.)
    let best = opts.aimbot ? botTarget() ?? nearestCrow(start, Infinity) : null, bestAng = 0.14;
    if (!best) for (const c of crows) {
      tmp.copy(c.pos).sub(camera.position);
      const d = tmp.length();
      if (d > 75) continue;
      const ang = Math.acos(clamp(tmp.dot(cam.dir) / d, -1, 1));
      if (ang < bestAng && tmp2.copy(c.pos).sub(P.pos).dot(cam.dir) > 0) { best = c; bestAng = ang; }
    }
    const aim = new THREE.Vector3();
    if (best) aim.copy(best.pos).addScaledVector(best.vel, best.pos.distanceTo(start) / SHOT_V);
    else aim.copy(camera.position).addScaledVector(cam.dir, 60);
    const n = shotN++ % shotColors.length, color = shotColors[n];
    pigeon.userData.flashMat.color.set(color).lerp(WHITE, 0.45);
    viewFlash.userData.mat.color.set(color).lerp(WHITE, 0.45);
    const mesh = rocket ? makeRocket(color) : new THREE.Mesh(bulletGeo, bulletMats[n]);
    mesh.position.copy(start);
    if (rocket) mesh.lookAt(aim);
    scene.add(mesh);
    bullets.push({ mesh, pos: mesh.position, vel: aim.sub(start).normalize().multiplyScalar(SHOT_V), life: rocket ? 2.4 : 1.6, color, rocket, homing: !!opts.aimbot, target: opts.aimbot ? best : null, v: SHOT_V });
    if (P.ads <= 0.6) particles.emit(start, rocket ? 14 : 6, { color: rocket ? [0xffffff, 0xd9dee8, color] : [color, 0xffffff], speed: 3, up: 0.5, size: rocket ? 0.24 : 0.14, life: rocket ? 0.5 : 0.3, gravity: 0 });
    if (rocket) { sfx(160, 0.5, 'sawtooth', 0.08, 500); sfx(90, 0.25, 'square', 0.07, -40); }
    else sfx(900, 0.16, 'square', 0.07, -650);
    if (P.ammo === 0) opts.toast?.('Out of ammo!');
  }

  // The owner's aimbot: the nearest crow, as long as you have a shot to zap it with.
  const lock = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.09, 6, 28), new THREE.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false, transparent: true }));
  lock.renderOrder = 9; lock.visible = false;
  scene.add(lock);
  function nearestCrow(from, range) {
    let best = null, bd = range;
    for (const c of crows) {
      const d = c.pos.distanceTo(from);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  function botTarget() {
    if (!opts.aimbot || P.ammo <= 0 || phase !== 'play') return null;
    return nearestCrow(P.pos, 70);
  }
  // Turn the camera to the locked crow, and show a red ring around it.
  function aimbotLook(dt) {
    const c = botTarget();
    lock.visible = !!c;
    if (!c) return;
    lock.position.copy(c.pos);
    lock.quaternion.copy(camera.quaternion);
    lock.scale.setScalar(1 + 0.12 * Math.sin(T * 10));
    // Look a little ahead of the crow, where the shot will meet it.
    tmp.copy(c.pos).addScaledVector(c.vel, c.pos.distanceTo(camera.position) / SHOT_V).sub(camera.position);
    const k = Math.min(1, 12 * dt);
    cam.yaw += wrapAngle(Math.atan2(tmp.x, tmp.z) - cam.yaw) * k;
    cam.pitch += (clamp(-Math.asin(clamp(tmp.y / tmp.length(), -1, 1)), -0.95, 1.3) - cam.pitch) * k;
  }

  function killCrow(c) {
    crows.splice(crows.indexOf(c), 1);
    scene.remove(c.g);
    feathers(c.pos, 26, [0x2b2b3c, 0x1d1d2a, 0x55556a]);
    particles.emit(c.pos, 8, { color: 0xffd23f, speed: 3, up: 4, size: 0.2, life: 0.9 });
    sfx(220, 0.2, 'sawtooth', 0.07, -150);
    jingle([988, 1319], 0.08, 'square', 0.06);
    kills++;
    opts.onKill?.(c.pos);
  }

  // A rocket goes BOOM: a big cartoon puff that zaps every crow close by.
  function explode(pos, color) {
    for (const c of crows.filter(c => c.pos.distanceTo(pos) < BOOM_R)) killCrow(c);
    const mesh = new THREE.Mesh(boomGeo, new THREE.MeshBasicMaterial({ color: 0xffc23d, transparent: true, opacity: 0.85, depthWrite: false }));
    mesh.position.copy(pos);
    scene.add(mesh);
    booms.push({ mesh, t: 0 });
    particles.emit(pos, 40, { color: [0xff7a1a, 0xffd23f, 0xffffff, color], speed: 11, up: 3, size: 0.42, life: 0.9, gravity: 6, spread: 0.6 });
    particles.emit(pos, 22, { color: [0xffffff, 0xd9dee8, 0xaab3c6], speed: 4, up: 2, size: 0.5, life: 1.2, gravity: -1, spread: 1.2 });
    sfx(110, 0.6, 'sawtooth', 0.13, -80); sfx(55, 0.7, 'sine', 0.16, -25); sfx(300, 0.25, 'square', 0.06, -250);
    shake = Math.max(shake, clamp(1.3 - pos.distanceTo(P.pos) / 45, 0.2, 1));
  }
  function updateBooms(dt) {
    shake = Math.max(0, shake - dt * 2.6);
    for (let i = booms.length - 1; i >= 0; i--) {
      const b = booms[i];
      b.t += dt;
      const k = b.t / 0.4;
      b.mesh.scale.setScalar(BOOM_R * (0.25 + 0.75 * Math.sqrt(Math.min(1, k))));
      b.mesh.material.opacity = 0.85 * Math.max(0, 1 - k);
      b.mesh.material.color.setHex(k < 0.25 ? 0xffffff : 0xffb02e);
      if (k >= 1) { scene.remove(b.mesh); b.mesh.material.dispose(); booms.splice(i, 1); }
    }
  }

  // ---------- updates ----------
  function updateClouds(dt) {
    for (const c of clouds) {
      if (c.kind === 'vanish') updateVanish(c, dt);
      if (c.boing > 0) {                  // the trampoline squashes and wobbles
        c.boing = Math.max(0, c.boing - dt);
        const s = Math.sin(c.boing * 26) * c.boing * 0.9;
        c.mesh.scale.set(1 + s * 0.12, 1 - s * 0.45, 1 + s * 0.12);
      }
      if (!c.move) continue;
      const m = c.move, s = Math.sin(T * m.sp + m.ph) * m.amp;
      const nx = c.bx + m.ax * s, ny = c.by + m.ay * s, nz = c.bz + m.az * s;
      c.dx = nx - c.x; c.dy = ny - c.y; c.dz = nz - c.z;
      c.x = nx; c.y = ny; c.z = nz;
      c.mesh.position.set(nx, ny, nz);
    }
  }

  // A vanishing cloud looks just like a normal one, but it is gone the
  // moment you touch it. It pops back a few seconds later.
  function poof(c) {
    c.gone = POOF_BACK;
    c.mesh.visible = false;
    particles.emit(tmp.set(c.x, c.y - 0.3, c.z), 22, { color: [0xf6f9ff, 0xffffff, 0xdfe8fa], speed: 4, up: 1.5, size: 0.4, life: 0.6, gravity: 1, spread: c.r * 0.5 });
    sfx(700, 0.2, 'sine', 0.07, -450); sfx(380, 0.18, 'triangle', 0.07, -260, 0.04);
    if (P.ground === c) { P.grounded = false; P.ground = null; P.coyote = 0; }
  }
  function updateVanish(c, dt) {
    if (c.gone > 0) {
      c.gone -= dt;
      if (c.gone > 0) return;
      c.gone = 0; c.back = 0.3;
      c.mesh.visible = true;
    }
    if (c.back > 0) {
      c.back = Math.max(0, c.back - dt);
      c.mesh.scale.setScalar(1 - c.back / 0.3 * 0.65);
    }
  }

  function movePlayer(dt, mx, mz, wantJump, holdFly) {
    const speed = (P.flapping ? FLY_SPEED : RUN) * (P.zoom > 0 ? ZOOM_X : 1), k = Math.min(1, (P.grounded ? 14 : 7) * dt);
    P.vel.x += (mx * speed - P.vel.x) * k;
    P.vel.z += (mz * speed - P.vel.z) * k;

    if (wantJump) P.jumpBuf = 0.13;
    P.jumpBuf -= dt; P.coyote -= dt;
    if (P.grounded) P.coyote = 0.1;
    if (P.jumpBuf > 0 && P.coyote > 0) {
      P.vel.y = JUMP_V * (P.giant > 0 ? 1.12 : 1); P.grounded = false; P.ground = null; P.coyote = 0; P.jumpBuf = 0;
      sfx(520, 0.12, 'square', 0.05, 260);
    } else if ((wantJump || (touchUI.on && holdFly && P.vel.y < 0)) && !P.grounded && P.flyE > 0) {
      // (on a touch screen, keep holding JUMP and you start flying at the top of the jump)
      P.flapping = true;
    }
    if (!holdFly || P.flyE <= 0 || P.grounded) P.flapping = false;

    if (P.grounded) {
      const g = P.ground;
      P.pos.x += g.dx + P.vel.x * dt; P.pos.z += g.dz + P.vel.z * dt;
      P.pos.y = g.y; P.vel.y = 0;
      P.flyE = Math.min(flyMax, P.flyE + flyMax * 2.5 * dt);
      if (Math.hypot(P.pos.x - g.x, P.pos.z - g.z) > g.R) { P.grounded = false; P.ground = null; }
      return;
    }
    if (P.flapping) {
      P.flyE -= dt;
      // flapping must not slow down a trampoline bounce
      if (P.bounced && P.vel.y > FLY_UP) P.vel.y -= GRAVITY * dt;
      else { P.bounced = false; P.vel.y = Math.min(P.vel.y + 42 * dt, FLY_UP); }
      P.flapSfx -= dt;
      if (P.flapSfx <= 0) { P.flapSfx = 0.16; sfx(230, 0.07, 'triangle', 0.045, 90); }
    } else {
      P.vel.y = Math.max(P.vel.y - GRAVITY * dt, -32);
    }
    const prevY = P.pos.y;
    P.pos.x += P.vel.x * dt; P.pos.z += P.vel.z * dt; P.pos.y += P.vel.y * dt;
    if (P.vel.y <= 0) {
      for (const c of clouds) {
        if (c.gone > 0 || P.pos.y > c.y || prevY < c.y - c.dy - 0.4) continue;
        if (Math.hypot(P.pos.x - c.x, P.pos.z - c.z) > c.R) continue;
        land(c, -P.vel.y);
        break;
      }
    }
  }

  function updatePlay(dt) {
    const slow = 1 - 0.5 * P.ads;   // steadier while you aim down the sights
    cam.yaw -= (mouse.dx * 0.0026 + (lookX() * 2.3 + edgeLook() * 2.0) * dt) * slow;
    cam.pitch = clamp(cam.pitch + (mouse.dy * 0.0022 + lookY() * 1.4 * dt) * slow, -0.95, 1.3);
    aimbotLook(dt);
    const ix = axisX(), iy = axisY();
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    let mx = fx * iy - fz * ix, mz = fz * iy + fx * ix;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    movePlayer(dt, mx, mz, wasPressed('Space'), keys.has('Space'));

    P.aimT -= dt; emptyT -= dt;
    const aimHeld = mouse.aim || keys.has('KeyQ');
    if (aimHeld && P.ammo <= 0 && P.kick <= 0 && emptyT <= 0) { emptyT = 2.5; opts.toast?.(`You need a ${rocket ? 'rocket launcher' : 'pistol'} to aim. Look for one on a side cloud.`); }
    if (aimHeld && P.ammo > 0) P.aimT = 0.2;
    if (P.aimT > 0) P.yaw = cam.yaw;
    else if (ml > 0.1) P.yaw += wrapAngle(Math.atan2(mx, mz) - P.yaw) * Math.min(1, 12 * dt);
    if ((mouse.clicked || wasPressed('KeyF')) && phase === 'play') fire();

    if (P.pos.y < FALL_Y && phase === 'play') respawn();

    if (fullT > 0) fullT -= dt;
    for (const p of pickups) {
      if (!p.active) continue;
      if (Math.hypot(P.pos.x - p.g.position.x, P.pos.y + 0.8 * P.size - p.g.position.y, P.pos.z - p.g.position.z) > 1.9 * P.size) continue;
      // A bread crumb gives one heart back. With full hearts it stays put for later.
      if (p.kind === 'bread' && P.hearts >= MAX_HEARTS) {
        if (fullT <= 0) { fullT = 4; opts.toast?.('Your hearts are full. Save this bread crumb for later!'); }
        continue;
      }
      p.active = false; p.g.visible = false;
      if (p.kind === 'bread') {
        p.timer = 35;
        P.hearts = Math.min(MAX_HEARTS, P.hearts + 1);
        particles.emit(p.g.position, 26, { color: [0xff4d6d, 0xff9db0, 0xf9e7bd, 0xffffff], speed: 5, up: 3, size: 0.26, life: 0.9 });
        jingle([523, 659, 784, 1047], 0.08, 'triangle', 0.08);
        opts.toast?.('YUM! Bread crumb! You got a heart back!');
      } else {
        p.timer = 25;
        P.ammo = ammoCap;
        particles.emit(p.g.position, 16, { color: [0xffe14d, 0xff6b2c, 0xffffff], speed: 4, up: 3, size: 0.2, life: 0.8 });
        jingle([659, 880, 1175], 0.07, 'square');
        opts.toast?.(ammoCap > 1 ? `${gunName}! ${ammoCap} shots. Click to shoot.` : `${gunName}! 1 shot. Click to shoot.`);
      }
    }
  }

  function updateCrows(dt) {
    const px = P.pos.x, py = P.pos.y + 0.8 * P.size, pz = P.pos.z;
    const stomped = [];
    cawT -= dt; grace -= dt;
    for (const c of crows) {
      const dx = px - c.pos.x, dy = py - c.pos.y, dz = pz - c.pos.z, dist = Math.hypot(dx, dy, dz);
      // A giant pigeon squashes any crow it touches.
      if (P.giant > 0 && phase === 'play' && dist < 0.5 + 1.05 * P.size) { stomped.push(c); continue; }
      let tx, ty, tz, sp, turn;
      if (c.state === 'patrol') {
        c.a += dt * 0.7;
        const loop = c.home.loop ?? 6;
        tx = c.home.x + Math.cos(c.a) * loop; ty = c.home.y + 4.5 + Math.sin(c.a * 2.3); tz = c.home.z + Math.sin(c.a) * loop;
        sp = 4; turn = 2;
        if (phase === 'play' && dist < 22 && grace <= 0) {
          c.state = 'chase';
          if (cawT <= 0) { cawT = 1.2; sfx(520, 0.16, 'sawtooth', 0.05, -200); sfx(480, 0.2, 'sawtooth', 0.05, -220, 0.2); }
        }
      } else if (c.state === 'chase') {
        tx = px; ty = py; tz = pz; sp = crowSpeed; turn = 2.4;
        if (phase !== 'play' || dist > 46) c.state = 'patrol';
        else if (dist < 1.35 && P.invuln <= 0 && P.giant <= 0) { hurt(c.pos); c.state = 'flee'; c.fleeT = 3; }
      } else {
        c.fleeT -= dt;
        tx = c.pos.x - dx; ty = c.pos.y + 5; tz = c.pos.z - dz; sp = 7; turn = 4;
        if (c.fleeT <= 0) c.state = 'patrol';
      }
      tmp.set(tx - c.pos.x, ty - c.pos.y, tz - c.pos.z);
      const l = tmp.length() || 1;
      tmp.multiplyScalar(sp / l);
      c.vel.lerp(tmp, Math.min(1, turn * dt));
      c.pos.addScaledVector(c.vel, dt);
      c.g.rotation.y += wrapAngle(Math.atan2(c.vel.x, c.vel.z) - c.g.rotation.y) * Math.min(1, 8 * dt);
      c.g.rotation.x = clamp(-c.vel.y * 0.07, -0.6, 0.6);
      c.flap += dt * (c.state === 'patrol' ? 9 : 14);
      const f = Math.sin(c.flap) * 0.65;
      for (const w of c.g.userData.wings) w.pivot.rotation.z = w.s * f;
    }
    for (const c of stomped) { killCrow(c); sfx(80, 0.3, 'sine', 0.14, -40); }
    // Keep crows from stacking into one big crow.
    for (let i = 0; i < crows.length; i++) for (let j = i + 1; j < crows.length; j++) {
      const a = crows[i].pos, b = crows[j].pos, d = a.distanceTo(b);
      if (d < 2.4 && d > 0.001) { tmp.copy(a).sub(b).multiplyScalar((2.4 - d) / d * 0.5); a.add(tmp); b.sub(tmp); }
    }
    // New crows fly in from far away so there is always someone to chase you.
    spawnT -= dt;
    if (!opts.custom && phase === 'play' && crows.length < crowTarget && spawnT <= 0) {
      spawnT = 7;
      const far = path.filter(c => c.idx >= 3 && Math.hypot(c.x - px, c.z - pz) > 42);
      const ahead = far.filter(c => c.idx > progress);
      const pool = ahead.length ? ahead : far;
      if (pool.length) spawnCrow(pool[Math.floor(Math.random() * Math.min(pool.length, 8))]);
    }
  }

  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      // An aimbot shot is locked on: it turns to chase its crow, speeds up the
      // longer it flies, goes through clouds and never fizzles out on the way.
      // If its crow is already gone, it picks the next nearest one.
      if (b.homing && !crows.includes(b.target)) b.target = nearestCrow(b.pos, Infinity);
      const locked = b.homing && b.target;
      if (locked) {
        b.v += 40 * dt;
        tmp.copy(b.target.pos).sub(b.pos);
        const d = tmp.length();
        // Close enough to reach it this frame: land right on it.
        if (d <= b.v * dt) b.vel.copy(tmp).divideScalar(dt || 1);
        else b.vel.copy(tmp).multiplyScalar(b.v / d);
        if (b.rocket) { const spin = b.mesh.rotation.z; b.mesh.lookAt(tmp.add(b.pos)); b.mesh.rotation.z = spin; }
      }
      b.life -= dt;
      tmp2.copy(b.pos);
      b.pos.addScaledVector(b.vel, dt);
      if (b.rocket) {
        b.mesh.rotation.z += dt * 9;
        b.mesh.userData.fire.scale.setScalar(0.7 + Math.random() * 0.6);
        if (b.life < 2.3) particles.emit(tmp.copy(b.pos).addScaledVector(b.vel, -0.02), 2, { color: [0xffffff, 0xd9dee8, 0xffb02e], speed: 0.8, up: 0.3, size: 0.2, life: 0.5, gravity: -1, spread: 0.1 });
      } else {
        b.mesh.rotation.x += dt * 20; b.mesh.rotation.y += dt * 14;
        particles.emit(b.pos, 1, { color: b.color, speed: 0.5, up: 0, size: 0.12, life: 0.25, gravity: 0, spread: 0.05 });
      }
      // Did the shot pass close to a crow this frame?
      let hit = null;
      const seg = tmp.copy(b.pos).sub(tmp2), len2 = seg.lengthSq() || 1;
      for (const c of crows) {
        const t = clamp(((c.pos.x - tmp2.x) * seg.x + (c.pos.y - tmp2.y) * seg.y + (c.pos.z - tmp2.z) * seg.z) / len2, 0, 1);
        const d = Math.hypot(tmp2.x + seg.x * t - c.pos.x, tmp2.y + seg.y * t - c.pos.y, tmp2.z + seg.z * t - c.pos.z);
        if (d < 1.35) { hit = c; break; }
      }
      if (b.rocket) {
        // A rocket also pops when it bumps into a cloud, or runs out of puff.
        const bump = !locked && clouds.some(c => !(c.gone > 0) && b.pos.y < c.y && b.pos.y > c.y - 1.4 && Math.hypot(b.pos.x - c.x, b.pos.z - c.z) < c.r * 0.95);
        if (hit || bump || (b.life <= 0 && !locked)) { explode(b.pos, b.color); scene.remove(b.mesh); bullets.splice(i, 1); }
        continue;
      }
      if (hit) killCrow(hit);
      if (hit || (b.life <= 0 && !locked)) { scene.remove(b.mesh); bullets.splice(i, 1); }
    }
  }

  function updatePickups(dt) {
    for (const p of pickups) {
      if (!p.active) {
        p.timer -= dt;
        if (p.timer <= 0) { p.active = true; p.g.visible = true; }
        continue;
      }
      p.g.position.set(p.cloud.x, p.cloud.y + 1.5, p.cloud.z);
      p.item.rotation.y = T * 2.2;
      p.item.position.y = Math.sin(T * 2.5 + p.cloud.x) * 0.2;
      p.ring.scale.setScalar(1 + Math.sin(T * 4) * 0.08);
    }
  }

  function animate(dt) {
    const sp = Math.hypot(P.vel.x, P.vel.z);
    // Grow when the bread crumb kicks in, wobble when it is about to run out.
    if (P.giant > 0) {
      P.giant -= dt;
      if (P.giant <= 0) { P.invuln = 1.5; sfx(500, 0.35, 'triangle', 0.07, -380); }
    }
    // Super speed lasts while you stand on a speed cloud, and a few seconds after.
    if (P.ground?.kind === 'speed') P.zoom = ZOOM_TIME;
    else if (P.zoom > 0) {
      P.zoom -= dt;
      if (P.zoom <= 0) sfx(600, 0.3, 'triangle', 0.05, -400);
    }
    if (P.zoom > 0 && sp > RUN && Math.random() < dt * 40)
      particles.emit(center(), 1, { color: [0x8fdcff, 0xffffff, 0xffe14d], speed: 0.8, up: 0, size: 0.16, life: 0.35, gravity: 0, spread: 0.5 * P.size });
    const want = P.giant <= 0 ? 1 : P.giant < 1.6 && Math.sin(T * 22) > 0 ? GIANT_SIZE - 0.6 : GIANT_SIZE;
    P.size += (want - P.size) * Math.min(1, 7 * dt);
    pigeon.scale.setScalar(P.size);
    let wing = 0.08, walk = 0, bob = 0, tilt = 0;
    if (phase === 'winning' || (phase === 'over' && P.hearts > 0 && P.ground === goal)) {
      // happy dance
      const hop = Math.abs(Math.sin(T * 7));
      P.pos.y = goal.y + hop * 0.9;
      P.yaw += dt * 6;
      wing = 1.2 + Math.sin(T * 22) * 0.6;
    } else if (phase === 'dying' || (phase === 'over' && P.hearts <= 0)) {
      P.spin += dt * 9;
      wing = 1.4;
    } else if (!P.grounded) {
      wing = P.flapping ? 1.45 + Math.sin(T * 30) * 0.75 : 0.95 + Math.sin(T * 13) * 0.25;
      tilt = P.flapping ? 0.35 : 0.1;
    } else if (sp > 0.6) {
      const before = Math.sin(P.walk);
      P.walk += sp * dt * 2.4 / Math.sqrt(P.size);
      walk = Math.sin(P.walk) * 0.75;
      if (P.giant > 0 && before * walk < 0) sfx(75, 0.1, 'sine', 0.1, -25);   // giant footsteps
      bob = Math.sin(P.walk * 2);
    } else {
      bob = Math.sin(T * 2.2) * 0.4;
    }
    // The arm stays out until the kick from the last shot is over, then the
    // empty pistol pops away in a puff.
    const armed = P.ammo > 0 || P.kick > 0;
    P.kick = Math.max(0, P.kick - dt / 0.24);
    if (armed && P.ammo <= 0 && P.kick <= 0 && phase === 'play')
      particles.emit(center(), 8, { color: [0xffffff, opts.pistolSkin?.body ?? 0xff6b2c], speed: 2.5, up: 1.5, size: 0.16 * P.size, life: 0.5, gravity: 3, spread: 0.5 * P.size });
    posePigeon(pigeon, { wing, walk, bob, tilt, hold: armed ? 1.25 : 0, kick: P.kick });
    pigeon.rotation.set(0, P.yaw, P.spin);
    P.invuln -= dt;
    // Hold the right mouse button (or Q) to look down the sights.
    const aiming = phase === 'play' && armed && (mouse.aim || keys.has('KeyQ'));
    P.ads = clamp(P.ads + (aiming ? dt : -dt) / 0.16, 0, 1);
    const a = P.ads * P.ads * (3 - 2 * P.ads);
    view.visible = a > 0.02;
    if (view.visible) {
      // slide up from the bottom corner until the sights sit on the middle of the screen
      view.position.set((1 - a) * 0.3, -SIGHT.sightY - (1 - a) * 0.45 - P.kick * 0.012, -EYE_BACK + SIGHT.rearZ - P.kick * 0.07);
      view.rotation.set(P.kick * 0.09 + (1 - a) * 0.3, 0, 0);
      viewFlash.visible = P.kick > 0.55;
      if (viewFlash.visible) { viewFlash.scale.setScalar(0.5 + Math.random() * 0.5); viewFlash.rotation.z = Math.random() * 6.28; }
    }
    pigeon.visible = a < 0.5 && (P.invuln <= 0 || phase !== 'play' || Math.floor(T * 14) % 2 === 0);
    if (coins && P.flapping && phase === 'play') {
      coinT -= dt;
      if (coinT <= 0) {
        coinT = 0.04;
        tmp.set(P.pos.x - Math.sin(P.yaw) * 0.7 * P.size, P.pos.y + 0.55 * P.size, P.pos.z - Math.cos(P.yaw) * 0.7 * P.size);
        // the coins keep some of the pigeon's speed, so they stream out behind it
        coins.emit(tmp, 1, { color: [0xffd23f, 0xffc21a, 0xffe680], speed: 1.4, up: 0, size: 0.3 * P.size, life: 1.6, gravity: 2.5, spread: 0.5 * P.size,
          base: tmp2.set(P.vel.x * 0.75, P.vel.y * 0.6, P.vel.z * 0.75) });
        if (++coinN % 4 === 0) sfx(1568 + rand(0, 500), 0.06, 'triangle', 0.025);
      }
    }
    if (opts.pigeonSkin?.sparkle && Math.random() < dt * 7)
      particles.emit(center(), 1, { color: [0xffe14d, 0xffffff], speed: 1.2, up: 1.2, size: 0.1, life: 0.7, gravity: 1, spread: 0.6 * P.size });

    // The blob shadow shows where you will land.
    let under = null;
    for (const c of clouds) {
      if (c.gone > 0 || c.y > P.pos.y + 0.1 || Math.hypot(P.pos.x - c.x, P.pos.z - c.z) > c.R) continue;
      if (!under || c.y > under.y) under = c;
    }
    blob.visible = !!under && phase !== 'dying';
    if (under) {
      blob.position.set(P.pos.x, under.y + 0.06, P.pos.z);
      blob.scale.setScalar(clamp(1 - (P.pos.y - under.y) * 0.04, 0.45, 1) * P.size);
    }
  }

  function updateCamera(dt) {
    if (phase === 'intro' || phase === 'over') { cam.yaw += dt * 0.22; cam.pitch += (0.28 - cam.pitch) * Math.min(1, 2 * dt); }
    if (phase !== 'dying' && !(phase === 'over' && P.hearts <= 0))
      cam.target.lerp(tmp.set(P.pos.x, P.pos.y + 1.7 * P.size, P.pos.z), 1 - Math.exp(-16 * dt));
    // The view stretches wide while you zoom, so it feels fast.
    const a = P.ads * P.ads * (3 - 2 * P.ads);
    // A tall screen (a phone held upright) sees a bit more, so the view is not too narrow.
    const base = camera.aspect < 0.9 ? 76 : 62;
    const wide = P.zoom > 0 && phase === 'play' ? base + 14 : base, fov = wide + (ADS_FOV - wide) * a;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, (a > 0 ? 18 : 6) * dt); camera.updateProjectionMatrix(); }
    const cp = Math.cos(cam.pitch), dist = (phase === 'intro' ? 9 : 6.8) * (0.5 + 0.5 * P.size);
    cam.dir.set(Math.sin(cam.yaw) * cp, -Math.sin(cam.pitch), Math.cos(cam.yaw) * cp);
    camera.position.copy(cam.target).addScaledVector(cam.dir, -dist);
    camera.position.y += 0.9;
    // Down the sights: the camera slides into the pigeon's eye.
    if (a > 0) camera.position.lerp(tmp.set(P.pos.x + Math.sin(cam.yaw) * 0.4 * P.size, P.pos.y + 1.45 * P.size, P.pos.z + Math.cos(cam.yaw) * 0.4 * P.size), a);
    if (shake > 0) camera.position.add(tmp.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(shake * 0.22));
    camera.lookAt(tmp.copy(camera.position).add(cam.dir));
    sky.position.copy(camera.position);
    sea.position.x = camera.position.x; sea.position.z = camera.position.z;
    sun.target.position.copy(cam.target);
    sun.position.copy(cam.target).add(SUN_OFF);
    sunBall.position.copy(camera.position).addScaledVector(SUN_OFF, 4.2);
  }

  function update(dt) {
    T += dt; phaseT += dt;
    updateClouds(dt);
    if (phase !== 'play') lock.visible = false;
    if (phase === 'play') updatePlay(dt);
    else if (phase === 'intro') movePlayer(dt, 0, 0, false, false);
    else if (phase === 'dying') {
      P.vel.y -= GRAVITY * 0.6 * dt;
      P.pos.addScaledVector(P.vel, dt);
      if (phaseT > 0.1 && phaseT < 0.6) feathers(center(), 1, [0xa9b2c6, 0xcfd5e2]);
      if (phaseT > 1.7) { phase = 'over'; opts.onDead?.(); }
    } else if (phase === 'winning') {
      if (Math.random() < dt * 14) {
        tmp.set(goal.x + rand(-5, 5), goal.y + rand(3, 7), goal.z + rand(-5, 5));
        particles.emit(tmp, 12, { color: [0xff5d5d, 0xffd23f, 0x4cd97b, 0x46a6ff, 0xa66bff, 0xffffff], speed: 5, up: 2, size: 0.22, life: 1.4, gravity: 5 });
      }
      if (phaseT > 2.4) { phase = 'over'; opts.onWin?.(); }
    } else if (phase === 'over' && P.hearts <= 0) {
      P.vel.y -= GRAVITY * 0.6 * dt;
      if (P.pos.y > -60) P.pos.addScaledVector(P.vel, dt);
    }
    animate(dt);
    updateCrows(dt);
    updateBullets(dt);
    updateBooms(dt);
    updatePickups(dt);
    particles.update(dt);
    coins?.update(dt);
    updateCamera(dt);
  }

  // Where is the nearest chasing crow, compared to where the camera looks?
  function threat() {
    let best = null, bd = 16;
    for (const c of crows) {
      if (c.state !== 'chase') continue;
      const d = c.pos.distanceTo(P.pos);
      if (d < bd) { bd = d; best = c; }
    }
    if (!best) return null;
    const dx = best.pos.x - P.pos.x, dz = best.pos.z - P.pos.z;
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    return { right: -fz * dx + fx * dz, forward: fx * dx + fz * dz, dist: bd };
  }

  updateCamera(0.016);

  return {
    scene, camera, update, threat, level,
    begin() {
      phase = 'play'; phaseT = 0; grace = 3; cam.yaw = startYaw; cam.pitch = 0.3;
      if (noFly) opts.toast?.('No flying in this level. Jumps only!');
    },
    noFly,
    setUpgrades(fly, ammo) { flyMax = noFly ? 0 : FLY_TIME[fly]; ammoCap = AMMO_CAP[ammo]; P.flyE = flyMax; },
    project(v) { tmp.copy(v).project(camera); return { x: (tmp.x + 1) / 2, y: (1 - tmp.y) / 2, front: tmp.z < 1 }; },
    get phase() { return phase; },
    get hearts() { return P.hearts; },
    get ammo() { return P.ammo; },
    get ammoCap() { return ammoCap; },
    get aiming() { return P.ads > 0.5; },
    gunName, rocket,
    get fly() { return flyMax > 0 ? clamp(P.flyE / flyMax, 0, 1) : -1; },
    get kills() { return kills; },
    title: opts.custom?.name ?? null,
    get giant() { return clamp(P.giant / GIANT_TIME, 0, 1); },
    get zoom() { return clamp(P.zoom / ZOOM_TIME, 0, 1); },
    get nestDist() { return Math.round(Math.hypot(goal.x - P.pos.x, goal.z - P.pos.z)); },
    debug: { P, cam, clouds, path, crows, pickups, bullets, fire, hurt, movePlayer, goal },
  };
}
