import { THREE, keys, wasPressed, axisX, axisY, clamp, wrapAngle, rand, sfx, jingle, box, addLights } from './common.js';

const FX = 40, FZ = 25;          // field half-size
const GW = 8, GH = 6, GD = 5;    // goal half-width, height, depth
const CEIL = 15, BR = 2.2;       // ceiling height, ball radius (as big as a car!)
const TEAM_COL = [0x2f7bff, 0xff7a1a];
const TEAM_NAME = ['Blue', 'Orange'];
const MATCH_SECONDS = 180;

function makeCar(color, driverSkin) {
  const g = new THREE.Group();
  const body = box(2.2, 0.7, 4.0, color); body.position.y = 0.75; g.add(body);
  const nose = box(2.0, 0.35, 1.0, color); nose.position.set(0, 1.05, 1.2); g.add(nose);
  const cabin = box(1.8, 0.65, 1.8, 0xbfe6ff, { transparent: true, opacity: 0.55 }); cabin.position.set(0, 1.42, -0.35); g.add(cabin);
  const roof = box(1.9, 0.12, 1.9, color); roof.position.set(0, 1.8, -0.35); g.add(roof);
  const head = box(0.55, 0.55, 0.55, driverSkin); head.position.set(0, 1.4, -0.3); g.add(head);
  const spoiler = box(2.3, 0.12, 0.5, 0x222222); spoiler.position.set(0, 1.55, -1.9); g.add(spoiler);
  for (const x of [-0.8, 0.8]) {
    const post = box(0.12, 0.45, 0.12, 0x222222); post.position.set(x, 1.3, -1.9); g.add(post);
    const light = box(0.5, 0.25, 0.1, 0xfff6a8); light.position.set(x, 0.85, 2.01); g.add(light);
  }
  for (const x of [-1.12, 1.12]) for (const z of [-1.3, 1.3]) {
    const w = box(0.45, 0.85, 0.85, 0x1c1c22); w.position.set(x, 0.43, z); g.add(w);
    const hub = box(0.47, 0.35, 0.35, 0xdddddd); hub.position.set(x, 0.43, z); g.add(hub);
  }
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.2, 6), new THREE.MeshBasicMaterial({ color: 0xffc233 }));
  flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0.8, -3.0); flame.visible = false; g.add(flame);
  return { mesh: g, flame };
}

function fieldTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 640;
  const x = c.getContext('2d');
  for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#3fae4c' : '#48bd55'; x.fillRect(i * 64, 0, 64, 640); }
  x.strokeStyle = '#ffffffdd'; x.lineWidth = 6;
  x.strokeRect(5, 5, 1014, 630);
  x.beginPath(); x.moveTo(512, 0); x.lineTo(512, 640); x.stroke();
  x.beginPath(); x.arc(512, 320, 90, 0, Math.PI * 2); x.stroke();
  const gw = GW / FZ * 320 * 1.6;
  x.strokeRect(5, 320 - gw, 130, gw * 2); x.strokeRect(1024 - 135, 320 - gw, 130, gw * 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

function ballTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 128);
  const cols = ['#ff4d6d', '#ffd23f', '#3ec1ff', '#7be07b'];
  for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
    if ((i + j) % 2) continue;
    x.fillStyle = cols[(i + j * 3) % 4]; x.fillRect(i * 32 + 4, j * 32 + 4, 24, 24);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createSoccer(ctx) {
  const { hud } = ctx;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8fd3ff);
  scene.fog = new THREE.Fog(0x8fd3ff, 110, 260);
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 500);
  addLights(scene, 60);

  // ----- arena -----
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: 0x6f8f6a }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.05; scene.add(ground);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(FX * 2, FZ * 2), new THREE.MeshLambertMaterial({ map: fieldTexture() }));
  field.rotation.x = -Math.PI / 2; field.receiveShadow = true; scene.add(field);

  const glassMat = new THREE.MeshLambertMaterial({ color: 0xcfefff, transparent: true, opacity: 0.16, depthWrite: false });
  const kerbMat = new THREE.MeshLambertMaterial({ color: 0xf2f2f2 });
  const wall = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m; };
  for (const s of [-1, 1]) {
    wall(FX * 2 + 1, CEIL, 0.5, 0, CEIL / 2, s * (FZ + 0.25), glassMat);
    wall(FX * 2 + 1, 1, 0.6, 0, 0.5, s * (FZ + 0.3), kerbMat);
    for (const t of [-1, 1]) {
      const len = FZ - GW;
      wall(0.5, CEIL, len, s * (FX + 0.25), CEIL / 2, t * (GW + len / 2), glassMat);
      wall(0.6, 1, len, s * (FX + 0.3), 0.5, t * (GW + len / 2), kerbMat);
    }
    wall(0.5, CEIL - GH, GW * 2, s * (FX + 0.25), GH + (CEIL - GH) / 2, 0, glassMat);
    // goal: the goal at +x belongs to Orange (Blue shoots there)
    const col = TEAM_COL[s > 0 ? 1 : 0];
    const frame = new THREE.MeshLambertMaterial({ color: col });
    const net = new THREE.MeshLambertMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    for (const t of [-1, 1]) wall(0.7, GH, 0.7, s * (FX + 0.35), GH / 2, t * (GW + 0.35), frame);
    wall(0.7, 0.7, GW * 2 + 1.4, s * (FX + 0.35), GH + 0.35, 0, frame);
    wall(0.3, GH, GW * 2, s * (FX + GD), GH / 2, 0, net);
    for (const t of [-1, 1]) wall(GD, GH, 0.3, s * (FX + GD / 2), GH / 2, t * GW, net);
    wall(GD, 0.3, GW * 2, s * (FX + GD / 2), GH, 0, net);
    const gf = new THREE.Mesh(new THREE.PlaneGeometry(GD, GW * 2), new THREE.MeshLambertMaterial({ color: col }));
    gf.rotation.x = -Math.PI / 2; gf.position.set(s * (FX + GD / 2), 0.01, 0); scene.add(gf);
  }

  // ----- crowd -----
  const crowdSeats = [];
  for (const s of [-1, 1]) for (let row = 0; row < 4; row++) {
    const z = s * (FZ + 4 + row * 2.2), y = 1 + row * 1.6;
    wall(FX * 2 + 8, 1, 2.2, 0, y - 0.5, z, new THREE.MeshLambertMaterial({ color: 0x8a8fa3 }));
    for (let x = -FX - 2; x <= FX + 2; x += 2.1) crowdSeats.push({ x: x + rand(-0.2, 0.2), y: y + 0.7, z, seed: rand(0, 6.28) });
  }
  const crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.4, 1), new THREE.MeshLambertMaterial(), crowdSeats.length);
  const tmpM = new THREE.Matrix4(), tmpC = new THREE.Color();
  crowdSeats.forEach((p, i) => {
    crowd.setMatrixAt(i, tmpM.makeTranslation(p.x, p.y, p.z));
    crowd.setColorAt(i, tmpC.setHSL(Math.random(), 0.75, 0.6));
  });
  scene.add(crowd);
  let excite = 0;

  // ----- boost pads -----
  const pads = [[-28, -18], [-28, 18], [28, -18], [28, 18], [0, -20], [0, 20]].map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.25, 8), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    m.position.set(x, 0.13, z); scene.add(m);
    return { m, x, z, cool: 0 };
  });

  // ----- ball -----
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BR, 20, 14), new THREE.MeshLambertMaterial({ map: ballTexture() }));
  ballMesh.castShadow = true; scene.add(ballMesh);
  const ballRing = new THREE.Mesh(new THREE.RingGeometry(BR * 0.75, BR, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  ballRing.rotation.x = -Math.PI / 2; scene.add(ballRing);
  const ball = { pos: new THREE.Vector3(), vel: new THREE.Vector3() };

  // ----- cars -----
  const skins = [0xffcf9e, 0xc68e5e, 0xf3c9a0, 0x8d5a3b];
  const cars = [0, 0, 1, 1].map((team, i) => {
    const { mesh, flame } = makeCar(TEAM_COL[team], skins[i]);
    scene.add(mesh);
    return { mesh, flame, team, isPlayer: i === 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0,
      onGround: true, jumps: 0, boost: 34, seed: rand(0, 10), lean: 0, boosting: false };
  });
  const player = cars[0];
  const arrowMark = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  arrowMark.rotation.x = Math.PI; scene.add(arrowMark);

  // ----- confetti -----
  const NCONF = 140;
  const conf = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), new THREE.MeshBasicMaterial(), NCONF);
  conf.frustumCulled = false; scene.add(conf);
  const confP = Array.from({ length: NCONF }, () => ({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), life: 0, r: 0 }));
  const dummy = new THREE.Object3D();
  function burst(at, teamCol) {
    for (const c of confP) {
      c.p.copy(at); c.v.set(rand(-18, 18), rand(8, 30), rand(-18, 18)); c.life = rand(1.5, 2.8); c.r = rand(0, 6);
    }
    for (let i = 0; i < NCONF; i++) conf.setColorAt(i, i % 3 ? tmpC.setHSL(Math.random(), 0.9, 0.6) : tmpC.set(teamCol));
    conf.instanceColor.needsUpdate = true;
  }

  // ----- match state -----
  const score = [0, 0];
  let clock = MATCH_SECONDS, state = 'countdown', stateT = 3, time = 0, bannerT = 0, topDown = false, lastTop = '', lastCount = 0;

  function banner(html, secs, color = '#fff') { hud.banner.innerHTML = html; hud.banner.style.color = color; bannerT = secs; }

  function kickoff() {
    const spots = [[-18, -5], [-30, 7], [18, 5], [30, -7]];
    cars.forEach((c, i) => {
      c.pos.set(spots[i][0], 0, spots[i][1]); c.vel.set(0, 0, 0);
      c.yaw = c.team === 0 ? Math.PI / 2 : -Math.PI / 2;
      c.onGround = true; c.jumps = 0; c.boost = Math.max(c.boost, 34);
    });
    ball.pos.set(0, BR + 4, 0); ball.vel.set(0, 0, 0);
    ballMesh.visible = true;
    state = 'countdown'; stateT = 3; lastCount = 0;
  }
  kickoff();
  camera.position.set(-40, 12, -5);

  hud.boost.style.display = 'block';
  hud.help.innerHTML = '<b>W/S</b> drive · <b>A/D</b> steer · <b>Space</b> jump (x2) · <b>Shift</b> boost · <b>C</b> camera · <b>Esc</b> menu';

  // ----- AI -----
  function aiInput(car) {
    const dir = car.team === 0 ? 1 : -1;
    const mate = cars.find(c => c.team === car.team && c !== car);
    const dMe = car.pos.distanceTo(ball.pos), dMate = mate.pos.distanceTo(ball.pos);
    const ownX = -dir * FX;
    const danger = Math.abs(ball.pos.x - ownX) < 20;
    const attacker = dMe <= dMate || danger;
    const lead = Math.min(dMe / 35, 0.7);
    const px = clamp(ball.pos.x + ball.vel.x * lead, -FX + 2, FX - 2), pz = clamp(ball.pos.z + ball.vel.z * lead, -FZ + 2, FZ - 2);
    let tx, tz, stopNear = false;
    if (attacker) {
      let gx = dir * FX - px, gz = -pz; const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
      const bx = px - car.pos.x, bz = pz - car.pos.z, bl = Math.hypot(bx, bz) || 1;
      const align = (bx * gx + bz * gz) / bl;
      if (align > 0.5) { tx = px - gx * 1.2; tz = pz - gz * 1.2; }
      else {
        // wrong side of the ball: loop around behind it
        const sx = -gz, sz = gx;
        const side = ((car.pos.x - px) * sx + (car.pos.z - pz) * sz) >= 0 ? 1 : -1;
        tx = px - gx * 8 + sx * side * 5; tz = pz - gz * 8 + sz * side * 5;
      }
    } else {
      tx = ownX + (ball.pos.x - ownX) * 0.35; tz = ball.pos.z * 0.4; stopNear = true;
    }
    tx = clamp(tx, -FX + 2, FX - 2); tz = clamp(tz, -FZ + 2, FZ - 2);
    const dx = tx - car.pos.x, dz = tz - car.pos.z, dist = Math.hypot(dx, dz);
    let diff = wrapAngle(Math.atan2(dx, dz) - car.yaw) + Math.sin(time * 1.3 + car.seed) * 0.1;
    let steer = clamp(diff * 2.5, -1, 1), throttle = 1;
    if (Math.abs(diff) > 2.2 && dist < 12) { throttle = -1; steer = -steer; }
    if (stopNear && dist < 4) { throttle = 0; steer = 0; }
    const hb = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    return {
      throttle, steer,
      boost: attacker && Math.abs(diff) < 0.25 && dist > 12,
      jump: car.onGround && hb < 6 && ball.pos.y > 3.4 && ball.pos.y < 7.5 && Math.random() < 0.2,
    };
  }

  // ----- physics -----
  function stepCar(c, inp, dt) {
    const maxBase = c.isPlayer ? 27 : 23.5;
    let fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    c.boosting = inp.boost && c.boost > 0;
    if (c.boosting) c.boost = Math.max(0, c.boost - 28 * dt);
    else c.boost = Math.min(100, c.boost + 4 * dt);

    if (c.onGround) {
      let fs = c.vel.x * fx + c.vel.z * fz;
      let ls = c.vel.x * fz - c.vel.z * fx;
      if (inp.throttle) fs += inp.throttle * (Math.sign(fs) === -Math.sign(inp.throttle) ? 60 : 32) * dt;
      else fs *= Math.exp(-1.3 * dt);
      if (c.boosting) fs += 45 * dt;
      const max = c.boosting ? 44 : maxBase;
      if (fs > max) fs = Math.max(max, fs - 35 * dt);
      if (fs < -15) fs = -15;
      ls *= Math.exp(-7 * dt);
      c.yaw += inp.steer * 2.7 * clamp(fs / 9, -1, 1) * dt;
      fx = Math.sin(c.yaw); fz = Math.cos(c.yaw);
      c.vel.x = fx * fs + fz * ls; c.vel.z = fz * fs - fx * ls;
      if (inp.jump) { c.vel.y = 12.5; c.onGround = false; c.jumps = 1; if (c.isPlayer) sfx(300, 0.15, 'square', 0.05, 300); }
    } else {
      c.vel.y -= 32 * dt;
      c.yaw += inp.steer * 2.2 * dt;
      if (c.boosting) {
        c.vel.x += fx * 28 * dt; c.vel.z += fz * 28 * dt; c.vel.y += 9 * dt;
        const h = Math.hypot(c.vel.x, c.vel.z); if (h > 46) { c.vel.x *= 46 / h; c.vel.z *= 46 / h; }
      }
      if (inp.jump && c.jumps < 2) {
        c.jumps = 2; c.vel.y = 10.5; c.vel.x += fx * 7 * inp.throttle; c.vel.z += fz * 7 * inp.throttle;
        if (c.isPlayer) sfx(420, 0.15, 'square', 0.05, 400);
      }
    }
    c.pos.addScaledVector(c.vel, dt);
    if (c.pos.y <= 0) { c.pos.y = 0; c.vel.y = 0; c.onGround = true; c.jumps = 0; }
    if (c.pos.y > CEIL - 2) { c.pos.y = CEIL - 2; c.vel.y = Math.min(0, c.vel.y); }
    const R = 1.4;
    const inMouth = Math.abs(c.pos.z) < GW - R;
    const xLim = inMouth ? FX + GD - R : FX - R;
    if (Math.abs(c.pos.x) > xLim) { c.pos.x = Math.sign(c.pos.x) * xLim; c.vel.x *= -0.4; }
    const zLim = Math.abs(c.pos.x) > FX - R ? GW - R : FZ - R;
    if (Math.abs(c.pos.z) > zLim) { c.pos.z = Math.sign(c.pos.z) * zLim; c.vel.z *= -0.4; }

    for (const p of pads) {
      if (p.cool <= 0 && c.boost < 100 && c.pos.y < 1 && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 2.6) {
        c.boost = 100; p.cool = 6; if (c.isPlayer) jingle([520, 780], 0.06, 'triangle');
      }
    }
  }

  const n = new THREE.Vector3(), rel = new THREE.Vector3();
  function carBall(c) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const dx = ball.pos.x - c.pos.x, dy = ball.pos.y - (c.pos.y + 0.8), dz = ball.pos.z - c.pos.z;
    const lx = dx * fz - dz * fx, lz = dx * fx + dz * fz;
    const qx = lx - clamp(lx, -1.15, 1.15), qy = dy - clamp(dy, -0.8, 0.8), qz = lz - clamp(lz, -2.05, 2.05);
    let d = Math.hypot(qx, qy, qz);
    if (d >= BR) return;
    if (d < 0.001) { n.set(dx, dy + 0.5, dz).normalize(); d = 0; }
    else n.set((qx * fz + qz * fx) / d, qy / d, (-qx * fx + qz * fz) / d);
    ball.pos.addScaledVector(n, BR - d);
    rel.subVectors(ball.vel, c.vel);
    const vn = rel.dot(n);
    if (vn < 0) {
      ball.vel.addScaledVector(n, -1.75 * vn);
      ball.vel.y += 1.5;
      c.vel.multiplyScalar(0.96);
      if (vn < -6) sfx(120 + Math.min(200, -vn * 4), 0.12, 'sine', Math.min(0.2, -vn * 0.006), -60);
    }
  }

  function carCar(a, b) {
    n.subVectors(b.pos, a.pos);
    const d = n.length();
    if (d >= 3.2 || d < 0.001) return;
    n.multiplyScalar(1 / d);
    const push = (3.2 - d) / 2;
    a.pos.addScaledVector(n, -push); b.pos.addScaledVector(n, push);
    a.pos.y = Math.max(0, a.pos.y); b.pos.y = Math.max(0, b.pos.y);
    const vn = rel.subVectors(b.vel, a.vel).dot(n);
    if (vn < 0) { a.vel.addScaledVector(n, vn * 0.75); b.vel.addScaledVector(n, -vn * 0.75); if (vn < -10) sfx(90, 0.1, 'sawtooth', 0.05); }
  }

  function stepBall(dt) {
    const b = ball;
    b.vel.y -= 22 * dt;
    b.vel.multiplyScalar(Math.exp(-0.12 * dt));
    b.pos.addScaledVector(b.vel, dt);
    if (b.pos.y < BR) {
      b.pos.y = BR;
      if (b.vel.y < 0) b.vel.y = b.vel.y > -2 ? 0 : -b.vel.y * 0.68;
      const f = Math.exp(-0.5 * dt); b.vel.x *= f; b.vel.z *= f;
    }
    if (b.pos.y > CEIL - BR) { b.pos.y = CEIL - BR; b.vel.y = -Math.abs(b.vel.y) * 0.7; }
    const inMouth = Math.abs(b.pos.z) < GW - BR * 0.5 && b.pos.y < GH - BR * 0.5;
    if (Math.abs(b.pos.x) > FX - BR) {
      if (inMouth) {
        if (Math.abs(b.pos.x) > FX + BR * 0.5) return b.pos.x > 0 ? 0 : 1;   // scoring team
      } else { b.pos.x = Math.sign(b.pos.x) * (FX - BR); b.vel.x *= -0.75; }
    }
    const zLim = Math.abs(b.pos.x) > FX - BR * 0.5 ? GW - BR * 0.6 : FZ - BR;
    if (Math.abs(b.pos.z) > zLim) { b.pos.z = Math.sign(b.pos.z) * zLim; b.vel.z *= -0.75; }
    const sp = b.vel.length(); if (sp > 62) b.vel.multiplyScalar(62 / sp);
    return -1;
  }

  const axis = new THREE.Vector3(), camTarget = new THREE.Vector3(), look = new THREE.Vector3(), proj = new THREE.Vector3();
  const NO_INPUT = { throttle: 0, steer: 0, boost: false, jump: false };

  function update(dt) {
    time += dt;
    if (wasPressed('KeyC')) topDown = !topDown;
    if (bannerT > 0 && (bannerT -= dt) <= 0) hud.banner.innerHTML = '';

    if (state === 'countdown') {
      stateT -= dt;
      const cnt = Math.ceil(stateT);
      if (cnt !== lastCount && cnt > 0) { lastCount = cnt; banner(String(cnt), 1.2); sfx(440, 0.12, 'triangle', 0.08); }
      if (stateT <= 0) { state = 'play'; banner('GO!', 0.7, '#ffd23f'); sfx(880, 0.3, 'triangle', 0.08); }
    } else if (state === 'play') {
      clock -= dt;
      if (clock <= 0) {
        clock = 0; state = 'over';
        const msg = score[0] === score[1] ? 'DRAW!' : score[0] > score[1] ? 'YOU WIN!' : 'ORANGE WINS!';
        banner(`${msg}<small>Press Enter to play again</small>`, 1e9, score[0] >= score[1] ? '#ffd23f' : '#ffa24d');
        jingle(score[0] >= score[1] ? [523, 659, 784, 1047] : [400, 300, 220]);
      }
    } else if (state === 'goal') {
      stateT -= dt;
      if (stateT <= 0) kickoff();
    } else if (state === 'over' && (wasPressed('Enter') || wasPressed('KeyR'))) { ctx.restart(); return; }

    // cars
    const live = state === 'play' || state === 'goal';
    for (const c of cars) {
      let inp = NO_INPUT;
      if (live) {
        inp = c.isPlayer
          ? { throttle: axisY(), steer: -axisX(), boost: keys.has('ShiftLeft') || keys.has('ShiftRight'), jump: wasPressed('Space') }
          : aiInput(c);
      }
      stepCar(c, inp, dt);
      c.lean += (inp.steer * clamp(c.vel.length() / 25, 0, 1) - c.lean) * Math.min(1, 8 * dt);
    }
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) carCar(cars[i], cars[j]);

    // ball
    if (state !== 'goal') {
      if (state === 'countdown') { ball.pos.set(0, BR + 4 + Math.sin(time * 3) * 0.3, 0); ball.vel.set(0, 0, 0); }
      else {
        const scorer = stepBall(dt);
        for (const c of cars) carBall(c);
        if (scorer >= 0 && state === 'play') {
          score[scorer]++;
          state = 'goal'; stateT = 3; excite = 1;
          ballMesh.visible = false;
          burst(ball.pos, TEAM_COL[scorer]);
          banner(`GOAL!<small>${TEAM_NAME[scorer]} scores!</small>`, 2.6, scorer === 0 ? '#6db6ff' : '#ffa24d');
          jingle(scorer === 0 ? [523, 659, 784, 1047, 784, 1047] : [392, 330, 262]);
        }
      }
      const sp = Math.hypot(ball.vel.x, ball.vel.z);
      if (sp > 0.1) { axis.set(ball.vel.z, 0, -ball.vel.x).normalize(); ballMesh.rotateOnWorldAxis(axis, sp / BR * dt); }
    }
    ballMesh.position.copy(ball.pos);
    ballRing.visible = ballMesh.visible;
    ballRing.position.set(ball.pos.x, 0.05, ball.pos.z);
    ballRing.scale.setScalar(clamp(1.15 - ball.pos.y / 30, 0.5, 1.1));

    // visuals
    for (const c of cars) {
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.set(c.onGround ? 0 : clamp(-c.vel.y * 0.02, -0.35, 0.35), c.yaw, -c.lean * 0.12, 'YXZ');
      c.flame.visible = c.boosting;
      if (c.boosting) c.flame.scale.set(1, rand(0.7, 1.3), 1);
    }
    arrowMark.position.set(player.pos.x, player.pos.y + 3.4 + Math.sin(time * 5) * 0.15, player.pos.z);
    arrowMark.rotation.y = time * 2;
    for (const p of pads) {
      if (p.cool > 0) p.cool -= dt;
      p.m.visible = p.cool <= 0; p.m.rotation.y = time;
    }
    let anyConf = false;
    confP.forEach((c, i) => {
      if (c.life > 0) {
        c.life -= dt; c.v.y -= 25 * dt; c.v.multiplyScalar(Math.exp(-1.2 * dt)); c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.1) { c.p.y = 0.1; c.v.set(0, 0, 0); }
        if (c.life <= 0) c.p.y = -50;
        anyConf = true;
      }
      dummy.position.copy(c.p); dummy.rotation.set(c.r + time * 5, c.r * 2 + time * 3, 0); dummy.updateMatrix();
      conf.setMatrixAt(i, dummy.matrix);
    });
    conf.instanceMatrix.needsUpdate = true;
    if (excite > 0 || time < 0.1) {
      excite = Math.max(0, excite - dt / 3);
      crowdSeats.forEach((p, i) => crowd.setMatrixAt(i, tmpM.makeTranslation(p.x, p.y + Math.abs(Math.sin(time * 9 + p.seed)) * excite * 1.2, p.z)));
      crowd.instanceMatrix.needsUpdate = true;
    }

    // camera
    if (topDown) {
      camTarget.set(player.pos.x * 0.35, 58, player.pos.z * 0.35 + 30);
      look.set(player.pos.x * 0.35, 0, player.pos.z * 0.35 + 2);
    } else {
      const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw);
      camTarget.set(player.pos.x - fx * 11, player.pos.y * 0.6 + 5.5, player.pos.z - fz * 11);
      const inGoal = Math.abs(camTarget.z) < GW - 1;
      camTarget.x = clamp(camTarget.x, -(inGoal ? FX + GD - 1 : FX - 1), inGoal ? FX + GD - 1 : FX - 1);
      camTarget.z = clamp(camTarget.z, -FZ + 1, FZ - 1);
      // squeezed against a wall: rise up instead of sitting inside the car
      camTarget.y += Math.max(0, 11 - Math.hypot(camTarget.x - player.pos.x, camTarget.z - player.pos.z)) * 0.9;
      look.set(player.pos.x + fx * 6, player.pos.y + 2, player.pos.z + fz * 6);
    }
    camera.position.lerp(camTarget, 1 - Math.exp(-6 * dt));
    camera.lookAt(look);
    camera.updateMatrixWorld();

    // HUD
    const s = Math.ceil(clock);
    const top = `<span class="blue">Blue ${score[0]}</span><span class="clock">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</span><span class="orange">${score[1]} Orange</span>`;
    if (top !== lastTop) hud.top.innerHTML = lastTop = top;
    hud.boostFill.style.width = player.boost + '%';

    proj.copy(ball.pos).project(camera);
    const behind = proj.z > 1;
    if (!ballMesh.visible || (!behind && Math.abs(proj.x) < 0.95 && Math.abs(proj.y) < 0.95)) hud.arrow.style.display = 'none';
    else {
      let x = behind ? -proj.x : proj.x, y = behind ? -proj.y : proj.y;
      const m = Math.max(Math.abs(x), Math.abs(y)) || 1; x = x / m * 0.88; y = y / m * 0.85;
      hud.arrow.style.display = 'block';
      hud.arrow.style.left = (x * 50 + 50) + '%'; hud.arrow.style.top = (-y * 50 + 50) + '%';
      hud.arrow.style.transform = `rotate(${Math.atan2(x, y)}rad)`;
    }
  }

  return { scene, camera, update, debug: { cars, ball, score } };
}
