import { THREE, wasPressed, axisX, axisY, clamp, wrapAngle, rand, pick, sfx, jingle, makeBlocky, animBlocky, KID_LOOKS, addLights } from './common.js';

// ---------- the school ----------
// # wall   . hallway   , room floor   g gym floor   D door
// L locker  B bookshelf  K crate/cabinet  V vending machine   (tall: block sight)
// d desk  t table  T teacher desk                              (low: block walking only)
const ROOM_A = [',,,TT,,,,', ',,,,,,,,,', ',d,d,d,d,', ',,,,,,,,,', ',d,d,d,d,', 'BBB,,,,,,', ',,,,,,B,,'];
const ROOM_B = ['KK,,,,,KK', ',,,,,,,,,', ',tt,,tt,,', ',,,,,,,,,', ',tt,,tt,,', ',,,,,,,,K', 'K,,,,,,,K'];
const ROOM_C = [',,,,B,,,,', ',d,,B,,d,', ',d,,B,,d,', ',,,,,,,,,', ',d,,,,,d,', ',,,BBB,,,', ',,,,,,,,,'];
const ROOM_D = [',,K,,,K,,', ',,K,,,,,,', ',,,,,KK,,', 'KK,,,,,,,', ',,,,K,,,,', ',,K,,,,K,', ',,,,,,,K,'];
const LIBRARY = [',,,,,,,,,,,,', ',BBBB,,BBBB,', ',,,,,,,,,,,,', ',BBBB,,BBBB,', ',,,,,,,,,,,,', ',BBBB,,BBBB,',
  ',,,,,,,,,,,,', ',,,,,,,,,,,,', ',tt,,,,,tt,,', ',tt,,,,,tt,B', 'B,,,,,,,,,BB'];
const CAFE = [',,,,,,,,,,,,,', ',,,,,,,,,,,,,', ',ttt,,,,,ttt,', ',,,,,,,,,,,,,', ',ttt,,,,,ttt,', ',,,,,,,,,,,,,',
  ',ttt,,,,,ttt,', ',,,,,,,,,,,,,', ',,,,,,,,,,,,,', 'KKKKK,,,KKKKK', ',,,,,,,,,,,,,'];
const GYM = ['gggggggggggg', 'gggggggggggg', 'ggKKggggggKg', 'ggggggggggKg', 'gggggggggggg', 'gggggggggggg',
  'gggggggggggg', 'gKgggggggggg', 'gKKgggggKKgg', 'ggggggggggKg', 'gggggggggggg'];

function buildMap() {
  const W = 41, rows = [];
  const wallRow = doors => { const a = Array(W).fill('#'); for (const d of doors) a[d] = 'D'; return a.join(''); };
  rows.push(wallRow([]));
  for (let i = 0; i < 7; i++) rows.push('#' + ROOM_A[i] + '#' + ROOM_B[i] + '#' + ROOM_C[i] + '#' + ROOM_D[i] + '#');
  rows.push(wallRow([5, 15, 25, 35]));
  rows.push('#LLL....LLLLL.....LLLLL.....LLLLL.....LL#');
  rows.push('#' + '.'.repeat(39) + '#');
  rows.push('#........LLLLL......VV.....LLLL.........#');
  rows.push(wallRow([6, 17, 23, 33]));
  for (let i = 0; i < 11; i++) rows.push('#' + LIBRARY[i] + '#' + CAFE[i] + '#' + GYM[i] + '#');
  rows.push(wallRow([]));
  for (const r of rows) if (r.length !== W) throw new Error('bad map row: ' + r);
  return rows;
}

const T = 2;                       // tile size
const TALL = '#LBKV', LOW = 'dtT';
const SPAWN = [20, 10];

export function createHideSeek(ctx, mode) {
  const { hud } = ctx;
  const rows = buildMap(), W = rows[0].length, H = rows.length;
  const solid = new Uint8Array(W * H), opaque = new Uint8Array(W * H);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = rows[r][c];
    opaque[r * W + c] = TALL.includes(ch) ? 1 : 0;
    solid[r * W + c] = TALL.includes(ch) || LOW.includes(ch) ? 1 : 0;
  }
  const cx = c => (c - W / 2 + 0.5) * T, cz = r => (r - H / 2 + 0.5) * T;
  const col = x => clamp(Math.floor(x / T + W / 2), 0, W - 1), row = z => clamp(Math.floor(z / T + H / 2), 0, H - 1);

  // ----- grid helpers -----
  function los(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0, n = Math.ceil(Math.hypot(dx, dz) / 0.5);
    const tc = col(x1), tr = row(z1);
    for (let i = 1; i < n; i++) {
      const c = col(x0 + dx * i / n), r = row(z0 + dz * i / n);
      if (c === tc && r === tr) return true;
      if (opaque[r * W + c]) return false;
    }
    return true;
  }
  function rayDist(x, z, ang, max) {
    const sx = Math.sin(ang), sz = Math.cos(ang);
    for (let d = 0.3; d < max; d += 0.3) if (opaque[row(z + sz * d) * W + col(x + sx * d)]) return d;
    return max;
  }
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const prev = new Int32Array(W * H);
  function findPath(c0, r0, c1, r1) {
    const start = r0 * W + c0, goal = r1 * W + c1;
    prev.fill(-1); prev[start] = start;
    const q = [start];
    for (let qi = 0; qi < q.length; qi++) {
      const cur = q[qi];
      if (cur === goal) break;
      const c = cur % W, r = (cur - c) / W;
      for (const [dc, dr] of NB) {
        const nc = c + dc, nr = r + dr, ni = nr * W + nc;
        if (nc < 0 || nr < 0 || nc >= W || nr >= H || solid[ni] || prev[ni] >= 0) continue;
        if (dc && dr && (solid[r * W + nc] || solid[nr * W + c])) continue;
        prev[ni] = cur; q.push(ni);
      }
    }
    if (prev[goal] < 0) return null;
    const path = [];
    for (let i = goal; i !== start; i = prev[i]) path.push(i);
    return path.reverse().map(i => [i % W, Math.floor(i / W)]);
  }
  const RAD = 0.38;
  function blocked(x, z) {
    const c0 = col(x - RAD), c1 = col(x + RAD), r0 = row(z - RAD), r1 = row(z + RAD);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (solid[r * W + c]) return true;
    return false;
  }
  function move(a, dx, dz) {
    if (!blocked(a.x + dx, a.z)) a.x += dx;
    if (!blocked(a.x, a.z + dz)) a.z += dz;
  }

  // hiding spots: reachable tiles tucked in against tall stuff, away from the hallway
  findPath(SPAWN[0], SPAWN[1], 0, 0);   // floods `prev` with everything reachable
  const spots = [];
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
    if (solid[r * W + c] || prev[r * W + c] < 0 || (r >= 8 && r <= 12)) continue;
    let n = 0;
    for (const [dc, dr] of NB) n += opaque[(r + dr) * W + c + dc];
    if (n >= 4) spots.push([c, r]);
  }

  // ----- scene -----
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10131f);
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 300);
  addLights(scene, 48);

  const floorTile = (ch, c, r) => {
    if (ch === '.' || ch === ',' || ch === 'g' || ch === 'D') return ch;
    if (r >= 9 && r <= 11) return '.';
    return r >= 13 && c >= 28 ? 'g' : ',';
  };
  const PX = 32, cv = document.createElement('canvas'); cv.width = W * PX; cv.height = H * PX;
  const g2 = cv.getContext('2d');
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const f = floorTile(rows[r][c], c, r), x = c * PX, y = r * PX;
    if (f === '.') { g2.fillStyle = (c + r) % 2 ? '#c9d3e0' : '#b6c2d3'; g2.fillRect(x, y, PX, PX); }
    else if (f === 'g') {
      g2.fillStyle = '#d9a05b'; g2.fillRect(x, y, PX, PX);
      g2.fillStyle = '#c48a48'; for (let i = 0; i < 4; i++) g2.fillRect(x, y + i * 8, PX, 1);
    } else if (f === 'D') { g2.fillStyle = '#7d6a58'; g2.fillRect(x, y, PX, PX); }
    else { g2.fillStyle = '#e9dcc0'; g2.fillRect(x, y, PX, PX); g2.strokeStyle = '#d8c9a8'; g2.strokeRect(x + 0.5, y + 0.5, PX - 1, PX - 1); }
  }
  g2.strokeStyle = '#fff'; g2.lineWidth = 3;   // gym court markings
  g2.strokeRect(28.5 * PX, 13.5 * PX, 11 * PX, 10 * PX);
  g2.beginPath(); g2.arc(34 * PX, 18.5 * PX, 2 * PX, 0, 7); g2.stroke();
  const ftex = new THREE.CanvasTexture(cv); ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * T, H * T), new THREE.MeshLambertMaterial({ map: ftex }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  const dummy = new THREE.Object3D(), tmpC = new THREE.Color();
  function boxes(chars, w, h, d, colorFn) {
    const list = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (chars.includes(rows[r][c])) list.push([c, r]);
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial(), list.length);
    list.forEach(([c, r], i) => {
      dummy.position.set(cx(c), h / 2, cz(r)); dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, tmpC.set(colorFn(c, r)));
    });
    m.castShadow = true; m.receiveShadow = true; scene.add(m);
  }
  boxes('#', T, 2.4, T, () => 0xf1ead6);
  boxes('L', 1.9, 2.2, 1.9, c => [0x2f8fd0, 0x2a7ab5, 0xe8553d][c % 3]);
  boxes('B', 1.9, 2.1, 1.2, (c, r) => [0x8a5a2b, 0x7a4d22][(c + r) % 2]);
  boxes('K', 1.8, 1.9, 1.8, (c, r) => [0xc9a36b, 0xb88f55][(c + r) % 2]);
  boxes('V', 1.9, 2.3, 1.6, () => 0xd63a4a);
  boxes('d', 1.3, 0.9, 1.0, () => 0xb98a55);
  boxes('t', 2.0, 0.9, 1.5, () => 0x9fc7d8);
  boxes('T', 2.0, 1.0, 1.2, () => 0x6e4a2a);

  // fog of war: one soft dark sheet above the walls; alpha comes from what the player can see
  const fogData = new Uint8Array(W * H * 4);
  const fogTex = new THREE.DataTexture(fogData, W, H, THREE.RGBAFormat);
  fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter;
  const fogMesh = new THREE.Mesh(new THREE.PlaneGeometry(W * T, H * T),
    new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, depthWrite: false, depthTest: false }));
  fogMesh.rotation.x = -Math.PI / 2; fogMesh.position.y = 2.5; fogMesh.renderOrder = 10; scene.add(fogMesh);
  const vis = new Float32Array(W * H), visTarget = new Float32Array(W * H);
  let fogT = 0;
  const SIGHT = 11;   // tiles
  function updateFog(dt, px, pz, instant) {
    fogT -= dt;
    if (fogT <= 0 || instant) {
      fogT = 0.08; visTarget.fill(0);
      const pc = col(px), pr = row(pz);
      for (let r = Math.max(0, pr - SIGHT); r <= Math.min(H - 1, pr + SIGHT); r++)
        for (let c = Math.max(0, pc - SIGHT); c <= Math.min(W - 1, pc + SIGHT); c++) {
          const d = Math.hypot(c - pc, r - pr);
          if (d <= SIGHT && los(px, pz, cx(c), cz(r))) visTarget[r * W + c] = clamp((SIGHT - d) / 3, 0, 1);
        }
    }
    const k = instant ? 1 : Math.min(1, 10 * dt);
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const i = r * W + c;
      vis[i] += (visTarget[i] - vis[i]) * k;
      fogData[((H - 1 - r) * W + c) * 4 + 3] = (1 - vis[i]) * 165;
    }
    fogTex.needsUpdate = true;
  }
  const seen = a => vis[row(a.z) * W + col(a.x)] > 0.35;

  // ----- people -----
  function person(look, c, r) {
    const g = makeBlocky(look);
    scene.add(g);
    return { g, x: cx(c), z: cz(r), yaw: 0, yawT: 0, moving: 0, phase: rand(0, 6), path: [], pi: 0, state: 'hidden', timer: 0, caughtT: 0 };
  }
  const IT_LOOK = { shirt: 0xff3b3b, pants: 0x222222, hair: 0x222222 };
  const YOU_LOOK = { shirt: 0x2f7bff, pants: 0x24306b, hair: 0x5b3a1a };
  const seekerIsPlayer = mode === 'seek';
  const player = person(seekerIsPlayer ? IT_LOOK : YOU_LOOK, SPAWN[0], SPAWN[1]);
  const marker = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 4), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  marker.rotation.x = Math.PI; scene.add(marker);

  const farSpots = spots.filter(([c, r]) => Math.hypot(c - SPAWN[0], r - SPAWN[1]) > 6).sort(() => Math.random() - 0.5);
  const NBOTS = seekerIsPlayer ? 5 : 4;
  const bots = [];
  for (let i = 0; i < NBOTS; i++) {
    // keep the bots spread out
    const s = farSpots.find(([c, r]) => bots.every(b => Math.hypot(cx(c) - b.x, cz(r) - b.z) > 10)) || farSpots[i];
    farSpots.splice(farSpots.indexOf(s), 1);
    const b = person(KID_LOOKS[i % KID_LOOKS.length], s[0], s[1]);
    b.yaw = b.yawT = rand(0, 6.28);
    bots.push(b);
  }
  let seeker = player, cone = null;
  const CONE_N = 28, CONE_HALF = 0.9, CONE_RANGE = 15;
  if (!seekerIsPlayer) {
    seeker = person(IT_LOOK, SPAWN[0] + 1, SPAWN[1]);
    seeker.state = 'counting';
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CONE_N + 2) * 3), 3));
    const idx = []; for (let i = 1; i <= CONE_N; i++) idx.push(0, i, i + 1);
    geo.setIndex(idx);
    cone = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    cone.frustumCulled = false; cone.visible = false; scene.add(cone);
  }
  const hiders = seekerIsPlayer ? bots : [player, ...bots];

  function setPath(a, c, r) { a.path = findPath(col(a.x), row(a.z), c, r) || []; a.pi = 0; }
  function follow(a, speed, dt) {
    if (a.pi >= a.path.length) return true;
    const [c, r] = a.path[a.pi], dx = cx(c) - a.x, dz = cz(r) - a.z, d = Math.hypot(dx, dz);
    if (d < 0.2) { a.pi++; return a.pi >= a.path.length; }
    const s = Math.min(speed * dt, d);
    move(a, dx / d * s, dz / d * s);
    a.yawT = Math.atan2(dx, dz); a.moving = 1;
    return false;
  }

  // ----- state -----
  let state = seekerIsPlayer ? 'play' : 'count', stateT = 10, clock = seekerIsPlayer ? 120 : 90, found = 0, bannerT = 0, lastTop = '', lastCount = 0, time = 0;
  function banner(html, secs, color = '#fff') { hud.banner.innerHTML = html; hud.banner.style.color = color; bannerT = secs; }
  hud.help.innerHTML = '<b>WASD / arrows</b> move · <b>R</b> restart · <b>Esc</b> menu';
  if (seekerIsPlayer) banner('Ready or not…<small>Find and tag all 5 hiders!</small>', 2.5, '#ffd23f');

  function end(win, msg) {
    state = 'over';
    banner(`${msg}<small class="kb">Press R to play again · Esc for menu</small>`
      + '<span class="tp endbtns"><button data-key="KeyR">🔄 Play again</button><button data-key="Escape">🏠 Menu</button></span>',
      1e9, win ? '#ffd23f' : '#ff7a7a');
    jingle(win ? [523, 659, 784, 1047] : [400, 300, 220]);
  }

  function catchHider(h) {
    h.state = 'caught'; h.caughtT = 0;
    if (h === player) { sfx(200, 0.4, 'sawtooth', 0.08, -120); end(false, 'CAUGHT!'); return; }
    found++;
    jingle([660, 880], 0.08, 'triangle');
    if (seekerIsPlayer) {
      if (found === bots.length) end(true, 'YOU FOUND EVERYONE!');
      else banner('Found one!', 1, '#7be07b');
    }
  }

  function updateHiderBot(b, dt) {
    if (b.state === 'caught') {
      b.caughtT += dt;
      b.g.position.y = Math.max(0, Math.sin(Math.min(b.caughtT, 0.5) * Math.PI * 2) * 0.8);
      b.yaw += 12 * dt * Math.max(0, 1 - b.caughtT);
      b.g.scale.setScalar(clamp(1.6 - b.caughtT, 0, 1));
      return;
    }
    if (state !== 'play') return;
    b.timer -= dt;
    const d = Math.hypot(seeker.x - b.x, seeker.z - b.z);
    const spotted = d < 9 && los(seeker.x, seeker.z, b.x, b.z);
    if (spotted && b.timer <= 0) {
      // run for a hiding spot far from the seeker, ideally out of their sight
      let best = null, bestScore = -1e9;
      for (let i = 0; i < 12; i++) {
        const s = pick(spots), sx = cx(s[0]), sz = cz(s[1]);
        const sc = Math.hypot(sx - seeker.x, sz - seeker.z) - 0.6 * Math.hypot(sx - b.x, sz - b.z)
          + (los(seeker.x, seeker.z, sx, sz) ? 0 : 8)
          - ((sx - b.x) * (seeker.x - b.x) + (sz - b.z) * (seeker.z - b.z) > 0 ? 12 : 0);   // don't run past the seeker
        if (sc > bestScore) { bestScore = sc; best = s; }
      }
      setPath(b, best[0], best[1]);
      if (b.state !== 'flee' && seen(b)) sfx(900, 0.08, 'square', 0.04, 300);
      b.state = 'flee'; b.timer = 1.6;
    }
    if (b.state === 'flee' && follow(b, 4.9, dt)) b.state = 'hidden';
  }

  function canSee(s, h) {
    const dx = h.x - s.x, dz = h.z - s.z, d = Math.hypot(dx, dz);
    if (d > CONE_RANGE) return false;
    if (d > 2.6 && Math.abs(wrapAngle(Math.atan2(dx, dz) - s.yaw)) > CONE_HALF) return false;
    return los(s.x, s.z, h.x, h.z);
  }

  function updateSeekerBot(s, dt) {
    if (state !== 'play') return;
    s.timer -= dt;
    let target = null, bd = 1e9;
    for (const h of hiders) {
      if (h.state === 'caught' || !canSee(s, h)) continue;
      const d = Math.hypot(h.x - s.x, h.z - s.z);
      if (d < bd) { bd = d; target = h; }
    }
    if (target) {
      if (s.state !== 'chase') { s.state = 'chase'; s.timer = 0; if (target === player) sfx(180, 0.35, 'sawtooth', 0.07, 200); }
      s.lastC = col(target.x); s.lastR = row(target.z);
      if (bd < 1.15) { catchHider(target); s.state = 'look'; s.timer = 1; return; }
      if (bd < 3) {
        const dx = target.x - s.x, dz = target.z - s.z;
        move(s, dx / bd * 6 * dt, dz / bd * 6 * dt); s.yawT = Math.atan2(dx, dz); s.moving = 1;
      } else {
        if (s.timer <= 0) { setPath(s, s.lastC, s.lastR); s.timer = 0.3; }
        follow(s, 6, dt);
      }
    } else if (s.state === 'chase') {
      if (s.timer <= 0) { setPath(s, s.lastC, s.lastR); s.timer = 5; }
      if (follow(s, 6, dt)) { s.state = 'look'; s.timer = 1.4; }
    } else if (s.state === 'look') {
      s.yawT = s.yaw + 2.5; s.yaw += 3.2 * dt;
      if (s.timer <= 0) s.state = 'idle';
    } else if (s.state === 'patrol') {
      if (follow(s, 4.4, dt)) { s.state = 'look'; s.timer = 1.2; }
    } else {
      // pick the next place to check; sometimes follow a hunch toward a hider
      let spot = pick(spots);
      if (Math.random() < 0.4) {
        const h = pick(hiders.filter(h => h.state !== 'caught'));
        const near = spots.filter(([c, r]) => Math.hypot(cx(c) - h.x, cz(r) - h.z) < 12);
        if (near.length) spot = pick(near);
      }
      setPath(s, spot[0], spot[1]);
      s.state = 'patrol';
    }
  }

  function updateCone() {
    const pos = cone.geometry.attributes.position;
    pos.setXYZ(0, seeker.x, 0.07, seeker.z);
    for (let i = 0; i <= CONE_N; i++) {
      const a = seeker.yaw - CONE_HALF + (2 * CONE_HALF * i) / CONE_N;
      const d = rayDist(seeker.x, seeker.z, a, CONE_RANGE);
      pos.setXYZ(i + 1, seeker.x + Math.sin(a) * d, 0.07, seeker.z + Math.cos(a) * d);
    }
    pos.needsUpdate = true;
  }

  camera.position.set(player.x, 26, player.z + 10);
  updateFog(0, player.x, player.z, true);

  function update(dt) {
    time += dt;
    if (wasPressed('KeyR')) { ctx.restart(); return; }
    if (bannerT > 0 && (bannerT -= dt) <= 0) hud.banner.innerHTML = '';
    const everyone = seekerIsPlayer ? [player, ...bots] : [player, seeker, ...bots];
    for (const a of everyone) a.moving = 0;

    // player
    if (state !== 'over' && player.state !== 'caught') {
      const ix = axisX(), iz = -axisY(), l = Math.hypot(ix, iz);
      if (l > 0) {
        const sp = 6.5 * dt * Math.min(1, l) / l;   // keys: full speed; thumb stick: gentle push walks slower
        move(player, ix * sp, iz * sp);
        player.yawT = Math.atan2(ix, iz); player.moving = 1;
      }
    }

    if (state === 'count') {
      stateT -= dt;
      const n = Math.ceil(stateT);
      if (n !== lastCount && n > 0) { lastCount = n; banner(`${n}<small>Run and hide!</small>`, 1.2, '#ffd23f'); sfx(440, 0.1, 'triangle', 0.07); }
      seeker.g.userData.armL.rotation.x = seeker.g.userData.armR.rotation.x = -2.6;   // covering their eyes
      if (stateT <= 0) {
        state = 'play'; seeker.state = 'idle'; cone.visible = true;
        banner('Ready or not, here I come!', 1.8, '#ff7a7a'); sfx(880, 0.3, 'triangle', 0.08);
      }
    } else if (state === 'play') {
      clock -= dt;
      if (clock <= 0) { clock = 0; seekerIsPlayer ? end(false, "TIME'S UP!") : end(true, 'YOU SURVIVED!'); }
    }

    for (const b of bots) updateHiderBot(b, dt);
    if (!seekerIsPlayer) { updateSeekerBot(seeker, dt); if (cone.visible) updateCone(); }
    else if (state === 'play') {
      for (const b of bots) if (b.state !== 'caught' && Math.hypot(b.x - player.x, b.z - player.z) < 1.3) catchHider(b);
    }

    updateFog(dt, player.x, player.z);

    // draw
    for (const a of everyone) {
      a.yaw += wrapAngle(a.yawT - a.yaw) * Math.min(1, 12 * dt);
      a.phase += a.moving * 13 * dt;
      a.g.position.x = a.x; a.g.position.z = a.z; a.g.rotation.y = a.yaw;
      if (!(a === seeker && state === 'count')) animBlocky(a.g, a.phase, a.moving);
      if (a !== player) a.g.visible = seen(a) || state === 'over';
    }
    if (player.state === 'caught') player.g.rotation.z = Math.min(1.5, (player.caughtT += dt) * 6);
    marker.position.set(player.x, 2.55 + Math.sin(time * 5) * 0.1, player.z);
    marker.rotation.y = time * 2;

    camera.position.lerp(new THREE.Vector3(player.x, 27, player.z + 9), 1 - Math.exp(-6 * dt));
    camera.lookAt(camera.position.x, 0, camera.position.z - 9);

    const s = Math.ceil(clock);
    const t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    const top = seekerIsPlayer
      ? `🔦 Found ${found}/${bots.length}<span class="clock">${t}</span>`
      : `🙈 ${state === 'count' ? 'Hide!' : 'Stay hidden'}<span class="clock">${t}</span><span class="small">kids still hiding: ${bots.length - found}</span>`;
    if (top !== lastTop) hud.top.innerHTML = lastTop = top;
  }

  return { scene, camera, update, debug: { player, bots, seeker, spots, rows } };
}
