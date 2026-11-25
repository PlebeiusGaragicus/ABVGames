import { THREE, wasPressed, endFrame, mouse, disposeScene, sfx, jingle, clamp } from './common.js';
import { createGame, MAX_UPGRADE, FLY_TIME, AMMO_CAP, upgradeCost } from './game.js';
import { createLobby } from './lobby.js';
import { PIGEON_SKINS, PISTOL_SKINS, CRATE_COST, OWNER_CODE, skinById } from './skins.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const NOLOCK = params.has('nolock');   // for testing without grabbing the mouse

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

// ---------- saved progress ----------
const SAVE_KEY = 'pigeonparkour.save';
const SKINS = { pigeon: PIGEON_SKINS, pistol: PISTOL_SKINS };
const save = { bucks: 0, fly: 0, ammo: 0, level: 1, skins: {}, eq: {} };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* start fresh */ }
save.fly = clamp(save.fly | 0, 0, MAX_UPGRADE); save.ammo = clamp(save.ammo | 0, 0, MAX_UPGRADE);
save.level = Math.max(1, save.level | 0); save.bucks = Math.max(0, save.bucks | 0);
if (typeof save.skins !== 'object' || !save.skins) save.skins = {};
if (typeof save.eq !== 'object' || !save.eq) save.eq = {};
// Older saves: the Goldie pigeon turned into the Lava Bird.
if (Array.isArray(save.skins.pigeon)) save.skins.pigeon = save.skins.pigeon.map(id => id === 'goldie' ? 'lava' : id);
if (save.eq.pigeon === 'goldie') save.eq.pigeon = 'lava';
for (const kind of ['pigeon', 'pistol']) {
  const list = SKINS[kind], first = list[0].id;
  const owned = Array.isArray(save.skins[kind]) ? save.skins[kind].filter(id => list.some(s => s.id === id)) : [];
  if (!owned.includes(first)) owned.unshift(first);   // you always own the starter skin
  save.skins[kind] = owned;
  if (!owned.includes(save.eq[kind])) save.eq[kind] = first;
}
const store = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* fine */ } };
// Secret skins belong to the owner. The owner gets all of them. Anyone else
// who got one from a crate back when it was in there gets their bucks back.
{
  const isOwner = save.skins.pigeon.includes('owner');
  for (const kind of ['pigeon', 'pistol']) for (const s of SKINS[kind]) {
    if (!s.secret) continue;
    const have = save.skins[kind].includes(s.id);
    if (isOwner && !have) save.skins[kind].push(s.id);
    if (!isOwner && have) {
      save.skins[kind] = save.skins[kind].filter(id => id !== s.id);
      if (save.eq[kind] === s.id) save.eq[kind] = SKINS[kind][0].id;
      save.bucks += CRATE_COST;
    }
  }
  store();
}
const worn = kind => skinById(SKINS[kind], save.eq[kind]);

// ---------- game state ----------
const lobby = createLobby();
lobby.setSkins(worn('pigeon'), worn('pistol'));
let game = null;
let mode = 'menu';          // menu (the lobby) | play | pause | won | dead
let pausedAt = 0, runBucks = 0;

const HEART = '<svg class="i"><use href="#heart"/></svg>';
const BUCK = '<svg class="i"><use href="#buck"/></svg>';
const hex = n => '#' + n.toString(16).padStart(6, '0');

function newGame() {
  if (game) disposeScene(game.scene);
  runBucks = 0;
  game = createGame({
    level: save.level, fly: save.fly, ammo: save.ammo,
    pigeonSkin: worn('pigeon'), pistolSkin: worn('pistol'),
    toast,
    onKill(pos) {
      save.bucks++; runBucks++; store();
      const p = game.project(pos);
      if (p.front) floater(`+1 ${BUCK}`, p.x * innerWidth, p.y * innerHeight);
      $('bucks').classList.remove('pop'); void $('bucks').offsetWidth; $('bucks').classList.add('pop');
    },
    onHurt() {
      $('flash').classList.add('on');
      setTimeout(() => $('flash').classList.remove('on'), 60);
    },
    onDead() { mode = 'dead'; showMenu(); },
    onWin() { save.level++; store(); mode = 'won'; showMenu(); },
  });
  resize();
  hudCache = {};
}

// ---------- the upgrade shop ----------
const UP = {
  fly: {
    desc: l => l === 0 ? 'Hold Space in the air to flap and fly!' : `You can fly for ${FLY_TIME[l]} seconds.`,
    next: l => `Fly for ${FLY_TIME[l + 1]} seconds`,
  },
  ammo: {
    desc: l => `Each pigeon pistol holds ${AMMO_CAP[l]} shot${AMMO_CAP[l] > 1 ? 's' : ''}.`,
    next: l => `${AMMO_CAP[l + 1]} shots per pistol`,
  },
};

function drawShop() {
  $('wallet').textContent = save.bucks;
  $('lobbyBucksN').textContent = save.bucks;
  for (const card of document.querySelectorAll('.card')) {
    const id = card.dataset.up, lvl = save[id], u = UP[id];
    card.querySelector('.d').textContent = u.desc(lvl);
    card.querySelector('.pips').innerHTML = Array.from({ length: MAX_UPGRADE }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
    const b = card.querySelector('.buy');
    if (lvl >= MAX_UPGRADE) { b.textContent = 'MAX LEVEL!'; b.disabled = true; continue; }
    const cost = upgradeCost(lvl);
    b.innerHTML = `${u.next(lvl)} — ${BUCK} ${cost}`;
    b.disabled = save.bucks < cost;
    b.title = b.disabled ? `You need ${cost - save.bucks} more pigeon bucks. Zap crows to earn them!` : '';
  }
}

for (const card of document.querySelectorAll('.card')) {
  card.querySelector('.buy').addEventListener('click', () => {
    const id = card.dataset.up, cost = upgradeCost(save[id]);
    if (save[id] >= MAX_UPGRADE || save.bucks < cost) return;
    save.bucks -= cost; save[id]++; store();
    game?.setUpgrades(save.fly, save.ammo);
    jingle([523, 784, 1047], 0.08, 'triangle');
    drawShop(); drawCrates();
  });
}

// ---------- crates and skins ----------
// Secret skins (the owner's skin) are never inside a crate.
const missing = kind => SKINS[kind].filter(s => !s.secret && !save.skins[kind].includes(s.id));
const swatch = (kind, s) => kind === 'pigeon'
  ? `linear-gradient(135deg, ${hex(s.head)} 0 30%, ${hex(s.neck)} 30% 42%, ${hex(s.body)} 42% 78%, ${hex(s.tip)} 78%)`
  : s.shots ? `linear-gradient(135deg, ${s.shots.map(hex).join(', ')})`
  : `linear-gradient(135deg, ${hex(s.grip)} 0 28%, ${hex(s.body)} 28% 76%, ${hex(s.tip)} 76%)`;

function drawCrates() {
  for (const card of document.querySelectorAll('.crate')) {
    const kind = card.dataset.kind, total = SKINS[kind].filter(s => !s.secret).length - 1, left = missing(kind).length;
    const b = card.querySelector('.buy');
    card.querySelector('.d').textContent = left
      ? `A surprise ${kind} skin! You have found ${total - left} of ${total}.`
      : `You found all ${total} ${kind} skins!`;
    if (!left) { b.textContent = 'ALL FOUND!'; b.disabled = true; continue; }
    b.innerHTML = `Open — ${BUCK} ${CRATE_COST}`;
    b.disabled = save.bucks < CRATE_COST;
    b.title = b.disabled ? `You need ${CRATE_COST - save.bucks} more pigeon bucks. Zap crows to earn them!` : '';
  }
}

function drawSkins() {
  for (const row of document.querySelectorAll('.tiles')) {
    const kind = row.dataset.kind;
    row.innerHTML = '';
    for (const s of SKINS[kind]) {
      const b = document.createElement('button'), have = save.skins[kind].includes(s.id);
      if (s.secret && !have) continue;   // nobody else even sees that it exists
      b.className = 'tile' + (save.eq[kind] === s.id ? ' on' : '');
      b.disabled = !have;
      b.title = have ? s.name : 'Hidden in a crate';
      if (have) b.style.background = swatch(kind, s); else b.textContent = '?';
      if (s.secret) b.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28"><path fill="#fff" stroke="#7a4b00" stroke-width="1.5" stroke-linejoin="round" d="M3 19h18l1.5-11-5.5 4-5-7-5 7-5.5-4z"/></svg>';
      b.addEventListener('click', () => {
        save.eq[kind] = s.id; store();
        lobby.setSkins(worn('pigeon'), worn('pistol'));
        sfx(700, 0.08, 'triangle', 0.06, 200);
        drawSkins();
      });
      row.append(b);
    }
  }
  $('eqPigeon').textContent = worn('pigeon').name;
  $('eqPistol').textContent = worn('pistol').name;
}

function drawLobby() {
  $('lobbyGo').innerHTML = `PLAY<small>Course ${save.level}</small>`;
  drawShop(); drawCrates(); drawSkins();
}

// Pay, drop a crate into the lobby, and when it pops, wear what was inside.
function openCrate(kind) {
  const left = missing(kind);
  if (mode !== 'menu' || lobby.busy || !left.length || save.bucks < CRATE_COST) return;
  const prize = left[Math.floor(Math.random() * left.length)];
  save.bucks -= CRATE_COST;
  save.skins[kind].push(prize.id);
  save.eq[kind] = prize.id;
  store();
  $('lobby').classList.add('busy');
  $('reveal').classList.add('hidden');
  drawShop(); drawCrates();
  lobby.openCrate(kind, () => {
    lobby.setSkins(worn('pigeon'), worn('pistol'));
    lobby.celebrate();
    jingle([523, 659, 784, 1047, 1319], 0.09, 'square', 0.07);
    $('reveal').querySelector('small').textContent = `NEW ${kind.toUpperCase()} SKIN!`;
    $('reveal').querySelector('b').textContent = prize.name;
    $('reveal').classList.remove('hidden');
    $('lobby').classList.remove('busy');
    drawLobby();
  });
}
for (const card of document.querySelectorAll('.crate'))
  card.querySelector('.buy').addEventListener('click', () => openCrate(card.dataset.kind));
$('reveal').querySelector('button').addEventListener('click', () => $('reveal').classList.add('hidden'));

// The owner's secret: type the secret word on the lobby screen and the
// Golden King appears. There is no button for it, so only the owner knows.
let typed = '';
addEventListener('keydown', e => {
  if (mode !== 'menu' || lobby.busy || e.key.length !== 1) return;
  typed = (typed + e.key.toLowerCase()).slice(-OWNER_CODE.length);
  if (typed !== OWNER_CODE) return;
  typed = '';
  // the owner gets every secret skin, and puts them all on
  const names = [];
  for (const kind of ['pigeon', 'pistol']) for (const s of SKINS[kind]) {
    if (!s.secret) continue;
    if (!save.skins[kind].includes(s.id)) save.skins[kind].push(s.id);
    save.eq[kind] = s.id;
    names.push(s.name);
  }
  store();
  lobby.setSkins(worn('pigeon'), worn('pistol'));
  lobby.celebrate();
  jingle([392, 523, 659, 784, 1047, 1319, 1568], 0.1, 'square', 0.07);
  $('reveal').querySelector('small').textContent = 'OWNER SKINS UNLOCKED!';
  $('reveal').querySelector('b').innerHTML = names.join('<br>');
  $('reveal').classList.remove('hidden');
  showTab('skins');
  drawLobby();
});

function showTab(name) {
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  for (const s of document.querySelectorAll('#panel section')) s.classList.toggle('on', s.dataset.tab === name);
  resize();
}
for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => { sfx(600, 0.05, 'triangle', 0.05); showTab(b.dataset.tab); });

// ---------- screens ----------
function showLobby() {
  $('upSlot').append($('shop'));             // the upgrade shop lives in its tab here
  $('menu').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('reveal').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  canvas.style.cursor = '';
  if (document.pointerLockElement) document.exitPointerLock();
  lobby.setSkins(worn('pigeon'), worn('pistol'));
  drawLobby();
  resize();
}

// The pause, win and lose screens, drawn over the game.
function showMenu() {
  const t = $('title'), sub = $('sub'), go = $('go');
  const crows = game?.kills ?? 0;
  const earned = `You zapped ${crows} crow${crows === 1 ? '' : 's'} and earned ${runBucks} pigeon buck${runBucks === 1 ? '' : 's'}.`;
  if (mode === 'pause') {
    t.innerHTML = 'PAUSED';
    sub.textContent = 'Take a breath. You can buy upgrades here too.';
    go.innerHTML = 'KEEP PLAYING';
  } else if (mode === 'dead') {
    t.innerHTML = 'OH NO! <span>PECKED!</span>';
    sub.textContent = `The crows got you. ${earned}`;
    go.innerHTML = `TRY AGAIN<small>Course ${save.level}</small>`;
  } else {
    t.innerHTML = 'YOU MADE IT <span>HOME!</span>';
    sub.textContent = `Course ${save.level - 1} complete! ${earned}`;
    go.innerHTML = `NEXT COURSE<small>Course ${save.level}</small>`;
  }
  $('menu').insertBefore($('shop'), $('keys'));
  $('quit').classList.remove('hidden');
  drawShop();
  $('lobby').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  canvas.style.cursor = '';
  if (document.pointerLockElement) document.exitPointerLock();
}

function lock() {
  if (NOLOCK) return;
  try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the next click will try again */ }
}

function play() {
  if (mode === 'menu' && lobby.busy) return;
  if (mode !== 'pause') { newGame(); game.begin(); }
  mode = 'play';
  $('menu').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('hud').classList.remove('hidden');
  canvas.style.cursor = 'none';
  sfx(660, 0.1, 'triangle');
  lock();
}
function pause() {
  if (mode !== 'play' || game.phase !== 'play') return;
  mode = 'pause'; pausedAt = performance.now();
  showMenu();
}
function toMenu() {
  if (game) disposeScene(game.scene);
  game = null;
  mode = 'menu';
  showLobby();
}

$('go').addEventListener('click', play);
$('lobbyGo').addEventListener('click', play);
$('quit').addEventListener('click', toMenu);
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
addEventListener('blur', pause);
canvas.addEventListener('mousedown', e => {
  if (mode !== 'play' || game.phase !== 'play') return;
  if (e.button === 0) mouse.clicked = true;
  if (!document.pointerLockElement) lock();
});
// If the game ever loses its grip on the pointer, any key press grabs it
// again, so you never have to click just to look around.
addEventListener('keydown', e => {
  if (mode === 'play' && game.phase === 'play' && !e.repeat && e.code !== 'Escape' && !document.pointerLockElement) lock();
});
addEventListener('contextmenu', e => e.preventDefault());

// ---------- in-game display ----------
let hudCache = {}, toastTimer = 0;
function setHud(key, value, fn) { if (hudCache[key] !== value) { hudCache[key] = value; fn(value); } }
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
function floater(html, x, y) {
  const el = document.createElement('div');
  el.className = 'floater';
  el.innerHTML = html;
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  document.body.append(el);
  setTimeout(() => el.remove(), 1100);
}
function drawHud() {
  setHud('hearts', game.hearts, h => { $('hearts').innerHTML = [0, 1].map(i => i < h ? HEART : `<span class="lost">${HEART}</span>`).join(' '); });
  setHud('bucks', save.bucks, b => { $('bucksN').textContent = b; });
  setHud('top', `${game.level}|${game.kills}|${game.nestDist}`, () => {
    $('top').innerHTML = `Course <b>${game.level}</b> &nbsp;·&nbsp; Crows zapped <b>${game.kills}</b> &nbsp;·&nbsp; Nest <b>${game.nestDist} m</b>`;
  });
  const fly = game.fly;
  setHud('flyOn', fly >= 0, on => { $('fly').classList.toggle('hidden', !on); });
  if (fly >= 0) setHud('fly', Math.round(fly * 100), p => { $('flyFill').style.width = `${p}%`; });
  const giant = game.giant;
  setHud('giantOn', giant > 0, on => { $('giant').classList.toggle('hidden', !on); });
  if (giant > 0) setHud('giant', Math.round(giant * 100), p => { $('giantFill').style.width = `${p}%`; });
  setHud('ammo', `${game.ammo}/${game.ammoCap}`, () => {
    const a = $('ammo');
    a.classList.toggle('hidden', game.ammo <= 0);
    a.innerHTML = 'PISTOL ' + Array.from({ length: game.ammoCap }, (_, i) => `<i class="${i < game.ammo ? '' : 'used'}"></i>`).join('');
    $('cross').classList.toggle('armed', game.ammo > 0);
  });
  // A red tag at the edge of the screen points at a crow that is chasing you.
  const th = mode === 'play' ? game.threat() : null, arrow = $('crowArrow');
  if (th) {
    const l = Math.hypot(th.right, th.forward) || 1, rad = Math.min(innerWidth, innerHeight) * 0.36;
    arrow.style.display = 'block';
    arrow.style.transform = `translate(${innerWidth / 2 + th.right / l * rad}px, ${innerHeight / 2 - th.forward / l * rad}px)`;
  } else arrow.style.display = 'none';
}

// ---------- main loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (game) { game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix(); }
  // The lobby pigeon stands in the middle of the empty "art" space.
  const r = $('art').getBoundingClientRect();
  if (r.width > 0) lobby.layout(innerWidth, innerHeight, r);
}
addEventListener('resize', resize);

let last = performance.now(), frames = 0, fpsT = last, fps = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (++frames >= 30) { fps = Math.round(30000 / (now - fpsT)); fpsT = now; frames = 0; }

  if (wasPressed('Escape')) {
    if (mode === 'play') pause();
    else if (mode !== 'menu' && now - pausedAt > 350) toMenu();
  } else if (wasPressed('Enter') && mode !== 'play') play();

  if (mode === 'menu') {
    lobby.update(dt);
    renderer.render(lobby.scene, lobby.camera);
  } else {
    if (mode !== 'pause') game.update(dt);
    drawHud();
    renderer.render(game.scene, game.camera);
  }
  endFrame();
  requestAnimationFrame(frame);
}

showTab('crates');
showLobby();
requestAnimationFrame(frame);

// handy for testing: index.html?nolock&auto starts playing straight away
if (params.has('auto')) play();
window.__pp = { get game() { return game; }, get mode() { return mode; }, get fps() { return fps; }, save, lobby, play, pause, toMenu, openCrate, showTab, drawLobby, mouse };
