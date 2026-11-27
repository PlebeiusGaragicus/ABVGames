// What a Car Soccer match looks and sounds like: the stadium, the cars, the
// camera, the banners. The rules and physics are in sim.js. A "driver" says
// what to draw each frame: the solo driver below steps the match itself, and
// the online driver (online.js) plays it with friends through the ABV server.
import { THREE, boostHeld, wasPressed, axisX, axisY, clamp, rand, sfx, jingle, box, addLights } from './common.js';
import { showBoost } from './touch.js';
import { FX, FZ, GW, GH, GD, CEIL, BR, PAD_SPOTS, createSim } from './sim.js';

const TEAM_COL = [0x2f7bff, 0xff7a1a];
const TEAM_NAME = ['Blue', 'Orange'];
const TEAM_CSS = ['#6db6ff', '#ffa24d'];
const GOLD = '#ffd23f';
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);

/** The one-player game: you drive car 0 and robots drive the rest. */
function soloDriver(ctx) {
  const sim = createSim();
  return {
    online: false, me: 0, sim,
    again: () => ctx.restart(),
    frame(dt) {
      if (sim.w.state === 'over' && (wasPressed('Enter') || wasPressed('KeyR'))) { ctx.restart(); return null; }
      sim.step(dt, [{ throttle: axisY(), steer: -axisX(), boost: boostHeld(), jump: wasPressed('Space') }, null, null, null]);
      return sim.w;
    },
    takeEvents: () => sim.events.splice(0),
  };
}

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
  const driver = ctx.driver || soloDriver(ctx);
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
  const pads = PAD_SPOTS.map(([x, z]) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.25, 8), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    m.position.set(x, 0.13, z); scene.add(m);
    return m;
  });

  // ----- ball -----
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BR, 20, 14), new THREE.MeshLambertMaterial({ map: ballTexture() }));
  ballMesh.castShadow = true; scene.add(ballMesh);
  const ballRing = new THREE.Mesh(new THREE.RingGeometry(BR * 0.75, BR, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }));
  ballRing.rotation.x = -Math.PI / 2; scene.add(ballRing);

  // ----- cars -----
  const skins = [0xffcf9e, 0xc68e5e, 0xf3c9a0, 0x8d5a3b];
  const cars = [0, 0, 1, 1].map((team, i) => {
    const { mesh, flame } = makeCar(TEAM_COL[team], skins[i]);
    scene.add(mesh);
    return { mesh, flame };
  });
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

  // ----- name tags (online): who is driving each car -----
  const tags = driver.online ? cars.map(() => { const d = document.createElement('div'); d.className = 'tag'; hud.tags.append(d); return d; }) : [];
  const tagText = ['', '', '', ''];

  // ----- what is on the screen -----
  let time = 0, bannerT = 0, topDown = false, lastTop = '', lastCount = 0, lastState = null, camSet = false, lastW = null;

  function banner(html, secs, color = '#fff') { hud.banner.innerHTML = html; hud.banner.style.color = color; bannerT = secs; }
  hud.banner.onclick = e => { if (e.target.closest('button')) driver.again?.(); };

  camera.position.set(-40, 12, -5);
  hud.boost.style.display = 'block';
  hud.help.innerHTML = '<b>W/S</b> drive · <b>A/D</b> steer · <b>Space</b> jump (x2) · <b>Shift</b> boost · <b>C</b> camera · <b>Esc</b> ' + (driver.online ? 'room' : 'menu');

  const axis = new THREE.Vector3(), camTarget = new THREE.Vector3(), look = new THREE.Vector3(), proj = new THREE.Vector3(), at = new THREE.Vector3();

  // Banners, countdown beeps and one-shot sounds. They follow what is drawn, so they work the
  // same whether the match runs here (solo, online host) or arrives in snapshots (online guest).
  function present(w, mine, myTeam) {
    if (w.state === 'countdown') {
      if (lastState !== 'countdown') lastCount = 0;
      const cnt = Math.ceil(w.stateT);
      if (cnt !== lastCount && cnt > 0) {
        lastCount = cnt;
        const hint = driver.online && mine >= 0 ? `<small>You are ${TEAM_NAME[myTeam]}. Shoot at the ${TEAM_NAME[1 - myTeam].toLowerCase()} goal!</small>` : '';
        banner(String(cnt) + hint, 1.2); sfx(440, 0.12, 'triangle', 0.08);
      }
    } else if (w.state === 'play' && lastState === 'countdown') { banner('GO!', 0.7, GOLD); sfx(880, 0.3, 'triangle', 0.08); }
    if (w.state === 'over' && lastState !== 'over') {
      const us = w.score[myTeam], them = w.score[1 - myTeam];
      const msg = us === them ? 'DRAW!' : us > them ? 'YOU WIN!' : `${TEAM_NAME[1 - myTeam].toUpperCase()} WINS!`;
      const sub = driver.online
        ? `<small>Blue ${w.score[0]} : ${w.score[1]} Orange</small><button>Play again</button><small class="keysonly">or press Enter</small>`
        : '<button>Play again</button><small class="keysonly">or press Enter</small>';
      banner(msg + sub, 1e9, us >= them ? GOLD : TEAM_CSS[1 - myTeam]);
      jingle(us >= them ? [523, 659, 784, 1047] : [400, 300, 220]);
    } else if (lastState === 'over' && w.state !== 'over') banner('', 0);
    lastState = w.state;

    for (const e of driver.takeEvents()) {
      if (e[0] === 'g') {
        const scorer = e[1] ? 1 : 0;
        excite = 1;
        burst(at.set(e[2], e[3], e[4]), TEAM_COL[scorer]);
        banner(`GOAL!<small>${TEAM_NAME[scorer]} scores!</small>`, 2.6, TEAM_CSS[scorer]);
        jingle(scorer === myTeam ? [523, 659, 784, 1047, 784, 1047] : [392, 330, 262]);
      } else if (e[0] === 'h') sfx(120 + Math.min(200, e[1] * 4), 0.12, 'sine', Math.min(0.2, e[1] * 0.006), -60);
      else if (e[0] === 'c') sfx(90, 0.1, 'sawtooth', 0.05);
      else if (e[0] === 'j' && e[1] === mine) sfx(e[2] === 2 ? 420 : 300, 0.15, 'square', 0.05, e[2] === 2 ? 400 : 300);
      else if (e[0] === 'p' && e[1] === mine) jingle([520, 780], 0.06, 'triangle');
    }
  }

  function update(dt) {
    time += dt;
    if (wasPressed('KeyC')) topDown = !topDown;
    if (bannerT > 0 && (bannerT -= dt) <= 0) hud.banner.innerHTML = '';

    const w = driver.frame(dt);
    if (!w) return;
    lastW = w;
    const mine = driver.me;                        // -1 while we do not know our car yet
    const player = w.cars[mine >= 0 ? mine : 0];
    const myTeam = player.team;
    const ball = w.ball;
    present(w, mine, myTeam);

    // ball
    ballMesh.visible = w.state !== 'goal';
    if (w.state !== 'goal') {
      const sp = Math.hypot(ball.vel.x, ball.vel.z);
      if (sp > 0.1) { axis.set(ball.vel.z, 0, -ball.vel.x).normalize(); ballMesh.rotateOnWorldAxis(axis, sp / BR * dt); }
    }
    ballMesh.position.copy(ball.pos);
    ballRing.visible = ballMesh.visible;
    ballRing.position.set(ball.pos.x, 0.05, ball.pos.z);
    ballRing.scale.setScalar(clamp(1.15 - ball.pos.y / 30, 0.5, 1.1));

    // visuals
    w.cars.forEach((c, i) => {
      const { mesh, flame } = cars[i];
      mesh.position.copy(c.pos);
      mesh.rotation.set(c.onGround ? 0 : clamp(-c.vel.y * 0.02, -0.35, 0.35), c.yaw, -c.lean * 0.12, 'YXZ');
      flame.visible = c.boosting;
      if (c.boosting) flame.scale.set(1, rand(0.7, 1.3), 1);
    });
    arrowMark.visible = mine >= 0;
    arrowMark.position.set(player.pos.x, player.pos.y + 3.4 + Math.sin(time * 5) * 0.15, player.pos.z);
    arrowMark.rotation.y = time * 2;
    pads.forEach((m, i) => { m.visible = w.pads[i].cool <= 0; m.rotation.y = time; });
    confP.forEach((c, i) => {
      if (c.life > 0) {
        c.life -= dt; c.v.y -= 25 * dt; c.v.multiplyScalar(Math.exp(-1.2 * dt)); c.p.addScaledVector(c.v, dt);
        if (c.p.y < 0.1) { c.p.y = 0.1; c.v.set(0, 0, 0); }
        if (c.life <= 0) c.p.y = -50;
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
    if (!camSet && mine >= 0) { camSet = true; if (myTeam === 1) camera.position.set(40, 12, 5); }   // Orange starts at the other end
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
    const s = Math.ceil(w.clock);
    let top = `<span class="blue">Blue ${w.score[0]}</span><span class="clock">${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</span><span class="orange">${w.score[1]} Orange</span>`;
    if (driver.online) {
      // who drives what: a line under the score, and a tag floating over every car
      const who = driver.drivers();
      const name = d => (d.you ? `<b>${esc(d.label)} (you)</b>` : esc(d.label));
      top += `<div class="who"><span class="blue">${name(who[0])} + ${name(who[1])}</span> vs <span class="orange">${name(who[2])} + ${name(who[3])}</span></div>`;
      w.cars.forEach((c, i) => {
        const tag = tags[i], d = who[i], text = d.you ? 'YOU' : d.label;
        if (tagText[i] !== text) { tagText[i] = text; tag.textContent = text; tag.className = `tag t${c.team}` + (d.you ? ' you' : ''); }
        proj.set(c.pos.x, c.pos.y + (d.you ? 4.4 : 3.2), c.pos.z).project(camera);
        const seen = proj.z < 1 && Math.abs(proj.x) < 1.05 && Math.abs(proj.y) < 1.05;
        tag.style.display = seen ? 'block' : 'none';
        if (seen) { tag.style.left = (proj.x * 50 + 50) + '%'; tag.style.top = (-proj.y * 50 + 50) + '%'; }
      });
    }
    if (top !== lastTop) hud.top.innerHTML = lastTop = top;
    hud.boostFill.style.width = player.boost + '%';
    showBoost(player.boost);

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

  return { scene, camera, update, driver, debug: { get cars() { return lastW?.cars; }, get ball() { return lastW?.ball; }, get score() { return lastW?.score; } } };
}
