import { THREE, rand, clamp, sfx, mulberry } from './common.js';
import { flat, cloudGeometry, makePigeon, posePigeon, makeCrow, makeRainbow, makeSky, makeCrate, SKY_LOW } from './models.js';
import { Particles, makeCoins } from './game.js';

const CONFETTI = [0xff5d5d, 0xffd23f, 0x4cd97b, 0x46a6ff, 0xa66bff, 0xffffff];
const CRATE_LOOK = { pigeon: [0x3f8cff, 0x1d3f8a], pistol: [0xff8a3d, 0x9c3f14] };

// The lobby: the pigeon stands on a cloud, holding its pistol, and shows off
// whatever skins are picked. Crates also get opened here.
export function createLobby() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY_LOW.getHex(), 40, 220);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 700);

  const sky = makeSky();
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7fa2e0, 1.4));
  const sun = new THREE.DirectionalLight(0xfffaf0, 1.9);
  sun.position.set(-7, 14, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const sunBall = new THREE.Mesh(new THREE.IcosahedronGeometry(20, 1), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
  sunBall.position.set(-150, 150, -330);
  scene.add(sunBall);

  const sea = new THREE.Mesh(new THREE.CircleGeometry(600, 28), flat(0xb9d6fb));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -30;
  scene.add(sea);

  // clouds: one to stand on, the rest for looks
  const rng = mulberry(77), white = flat(0xf6f9ff), far = flat(0xe6f0ff);
  const cloud = (x, y, z, r, mat = white) => {
    const m = new THREE.Mesh(cloudGeometry(r, rng), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  cloud(0, 0, 0, 3.4);
  cloud(-8, -2, -7, 3.2); cloud(8.5, -1.2, -10, 3.8); cloud(-3.5, -3.2, -15, 4.2, flat(0xd9c4ff)); cloud(4, -4.5, -22, 5, flat(0xffefb8));
  for (let i = 0; i < 16; i++) {
    const m = cloud(rand(-90, 90), rand(-26, -8), rand(-150, -35), rand(6, 13), far);
    m.castShadow = false;
  }
  for (let i = 0; i < 6; i++) cloud(rand(-70, 70), rand(22, 50), rand(-150, -50), rand(6, 11), far).castShadow = false;
  const rainbow = makeRainbow(15);
  rainbow.position.set(5, -7, -30);
  scene.add(rainbow);

  const crows = [0, 1, 2].map(i => {
    const g = makeCrow();
    scene.add(g);
    return { g, a: i * 2.1, r: 8 + i * 4, h: 7 + i * 2, sp: 0.5 - i * 0.08 };
  });

  const particles = new Particles(scene, 400);
  const coins = makeCoins(scene, 120);
  const stand = new THREE.Group();   // the pigeon stands in here
  scene.add(stand);
  let pigeon = null, T = 0, hop = 0, crate = null, wide = true, sparkle = false, coinTrail = false;

  function setSkins(pigeonSkin, pistolSkin) {
    if (pigeon) {
      stand.remove(pigeon);
      pigeon.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); });
    }
    pigeon = makePigeon(pigeonSkin, pistolSkin);
    sparkle = !!pigeonSkin.sparkle;
    coinTrail = !!pigeonSkin.coinTrail;
    const hand = pigeon.userData.hand;
    hand.visible = true;
    hand.rotation.x = -1.15;   // pistol pointing at the sky, like a hero
    stand.add(pigeon);
  }

  // A little jump and spin, to show off a new skin.
  function celebrate() {
    hop = 0.9;
    particles.emit(new THREE.Vector3(0, 1.4, 0.3), 70, { color: CONFETTI, speed: 6, up: 4, size: 0.16, life: 1.6, gravity: 6, spread: 0.6 });
  }

  // Drop a crate in front of the pigeon, shake it, pop it. onPop runs when it bursts.
  function openCrate(kind, onPop) {
    const [color, trim] = CRATE_LOOK[kind];
    const mesh = makeCrate(color, trim);
    mesh.position.set(-0.15, 6, 1.0);
    scene.add(mesh);
    crate = { mesh, t: 0, onPop, landed: false, tick: 0, color, trim };
  }

  function updateCrate(dt) {
    const c = crate, m = c.mesh;
    c.t += dt;
    if (c.t < 0.45) {
      const k = c.t / 0.45;
      m.position.y = 6 - 5.55 * k * k;
    } else if (c.t < 1.9) {
      if (!c.landed) {
        c.landed = true;
        m.position.y = 0.45;
        sfx(110, 0.15, 'sine', 0.12, -40);
        particles.emit(new THREE.Vector3(-0.15, 0.1, 1.0), 12, { color: 0xffffff, speed: 3, up: 1, size: 0.3, life: 0.5, gravity: 2 });
      }
      const k = (c.t - 0.45) / 1.45;
      m.rotation.z = Math.sin(c.t * 38) * 0.16 * k;
      m.rotation.x = Math.cos(c.t * 31) * 0.08 * k;
      m.position.y = 0.45 + Math.abs(Math.sin(c.t * 19)) * 0.18 * k;
      m.scale.setScalar(1 + k * 0.18);
      c.tick -= dt;
      if (c.tick <= 0) { c.tick = 0.13; sfx(300 + k * 700, 0.05, 'square', 0.04); }
    } else {
      particles.emit(m.position, 26, { color: [c.color, c.trim, 0xc98a3c], speed: 6, up: 4, size: 0.3, life: 1.1, gravity: 9, spread: 0.3 });
      scene.remove(m);
      m.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); });
      crate = null;
      sfx(160, 0.25, 'sawtooth', 0.08, -110);
      c.onPop();
    }
  }

  function update(dt) {
    T += dt;
    if (crate) updateCrate(dt);
    if (pigeon) {
      hop = Math.max(0, hop - dt);
      const h = hop / 0.9, jump = Math.sin((1 - h) * Math.PI);
      pigeon.position.y = hop > 0 ? jump * 1.1 : 0;
      pigeon.rotation.y = (wide ? -0.5 : -0.35) + Math.sin(T * 0.55) * 0.22 + (hop > 0 ? (1 - h) * Math.PI * 2 : 0);
      if (coinTrail && hop > 0 && Math.random() < dt * 30)
        coins.emit(new THREE.Vector3(0, pigeon.position.y + 0.5, 0), 1, { color: [0xffd23f, 0xffc21a, 0xffe680], speed: 1.6, up: 0.5, size: 0.22, life: 1.4, gravity: 5, spread: 0.4 });
      if (sparkle && Math.random() < dt * 9)
        particles.emit(new THREE.Vector3(0, pigeon.position.y + 1.0, 0), 1, { color: [0xffe14d, 0xffffff], speed: 1.2, up: 1.4, size: 0.1, life: 0.8, gravity: 1, spread: 0.7 });
      posePigeon(pigeon, { wing: hop > 0 ? 1.2 + Math.sin(T * 24) * 0.5 : 0.1 + Math.sin(T * 1.8) * 0.04, bob: Math.sin(T * 2.2) * 0.45, hold: 1.95 + Math.sin(T * 1.8) * 0.05 });
    }
    for (const c of crows) {
      c.a += dt * c.sp;
      const x = 2 + Math.cos(c.a) * c.r, z = -48 + Math.sin(c.a) * c.r;
      c.g.rotation.y = Math.atan2(x - c.g.position.x, z - c.g.position.z);
      c.g.position.set(x, c.h + Math.sin(c.a * 2) * 0.8, z);
      const f = Math.sin(T * 9 + c.r) * 0.65;
      for (const w of c.g.userData.wings) w.pivot.rotation.z = w.s * f;
    }
    particles.update(dt);
    coins.update(dt);
  }

  // Put the pigeon on the right of a wide window, or in the upper middle of a
  // narrow one, so the buttons never cover it.
  function layout(w, h, art) {
    wide = w >= 1000;
    camera.aspect = w / h;
    const cx = (art.left + art.width / 2) / w, cy = (art.top + art.height * 0.56) / h;
    // far enough back that the whole pigeon fits in the art space
    const d = clamp(Math.max(3.4 * h / Math.max(art.height, 100), 3.5 * h / Math.max(art.width, 100)), 6, 18);
    camera.setViewOffset(w, h, (0.5 - cx) * w, (0.5 - cy) * h, w, h);
    camera.position.set(0, 1.0 + d * 0.15, d);
    camera.lookAt(0, 1.0, 0);
    camera.updateProjectionMatrix();
    sky.position.copy(camera.position);
  }

  return { scene, camera, update, layout, setSkins, celebrate, openCrate, get busy() { return !!crate; } };
}
