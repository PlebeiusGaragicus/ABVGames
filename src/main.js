import { THREE, wasPressed, endFrame, mouse, disposeScene, sfx, jingle, clamp } from './common.js';
import { createGame, MAX_UPGRADE, FLY_TIME, AMMO_CAP, upgradeCost } from './game.js';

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
const save = { bucks: 0, fly: 0, ammo: 0, level: 1 };
try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { /* start fresh */ }
save.fly = clamp(save.fly | 0, 0, MAX_UPGRADE); save.ammo = clamp(save.ammo | 0, 0, MAX_UPGRADE);
save.level = Math.max(1, save.level | 0); save.bucks = Math.max(0, save.bucks | 0);
const store = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* fine */ } };

// ---------- game state ----------
let game = null;
let mode = 'menu';          // menu | play | pause | won | dead
let pausedAt = 0, runBucks = 0;

const HEART = '<svg class="i"><use href="#heart"/></svg>';
const BUCK = '<svg class="i"><use href="#buck"/></svg>';

function newGame() {
  if (game) disposeScene(game.scene);
  runBucks = 0;
  game = createGame({
    level: save.level, fly: save.fly, ammo: save.ammo,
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

// ---------- the menu and the shop ----------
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
    drawShop();
  });
}

function showMenu() {
  const t = $('title'), sub = $('sub'), go = $('go');
  const crows = game?.kills ?? 0;
  const earned = `You zapped ${crows} crow${crows === 1 ? '' : 's'} and earned ${runBucks} pigeon buck${runBucks === 1 ? '' : 's'}.`;
  if (mode === 'menu') {
    t.innerHTML = 'PIGEON <span>PARKOUR</span>';
    sub.textContent = 'Hop across the clouds to the golden nest. Watch out for crows: two pecks and you are out! Find a pigeon pistol to zap them, or a bread crumb to turn GIANT and stomp them.';
    go.innerHTML = `PLAY<small>Course ${save.level}</small>`;
  } else if (mode === 'pause') {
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
  $('quit').classList.toggle('hidden', mode === 'menu');
  drawShop();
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
  if (mode === 'dead' || mode === 'won') newGame();
  if (mode !== 'pause') game.begin();
  mode = 'play';
  $('menu').classList.add('hidden');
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
function toMenu() { newGame(); mode = 'menu'; showMenu(); }

$('go').addEventListener('click', play);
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

  if (mode !== 'pause') game.update(dt);
  if (mode !== 'menu') drawHud();
  renderer.render(game.scene, game.camera);
  endFrame();
  requestAnimationFrame(frame);
}

newGame();
showMenu();
requestAnimationFrame(frame);

// handy for testing: index.html?nolock&auto starts playing straight away
if (params.has('auto')) play();
window.__pp = { get game() { return game; }, get mode() { return mode; }, get fps() { return fps; }, save, play, pause, toMenu, drawShop, mouse };
