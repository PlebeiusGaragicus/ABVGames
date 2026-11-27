import { THREE, wasPressed, endFrame, mouse, disposeScene, sfx, jingle, clamp, typing, touchUI, fromTouch, PHONE } from './common.js';
import { createTouch } from './touch.js';
import { createEditor } from './editor.js';
import { LIMITS, newLevel, pendingLevel, robotLevel, encodeLevel, decodeLevel, loadLevels, saveLevels } from './levels.js';
import { createGame, MAX_UPGRADE, FLY_TIME, AMMO_CAP, upgradeCost } from './game.js';
import { createLobby } from './lobby.js';
import { PIGEON_SKINS, PISTOL_SKINS, CRATE_COST, OWNER_CODE, skinById } from './skins.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const NOLOCK = params.has('nolock');   // for testing without grabbing the mouse

const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.5 : 2));   // phones have tiny pixels: fewer of them keeps it smooth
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
// The dev option: the owner of the game can swap the pistol for a rocket launcher.
const isOwner = () => save.skins.pigeon.includes('owner');
const weapon = () => isOwner() && save.weapon === 'rocket' ? 'rocket' : 'pistol';
// Another dev option: the aimbot turns the camera to the nearest crow by itself.
const aimbot = () => isOwner() && !!save.aimbot;
const dress = () => lobby.setSkins(worn('pigeon'), worn('pistol'), weapon());

// ---------- game state ----------
const lobby = createLobby();
dress();
let game = null;
let mode = 'menu';          // menu (the lobby) | editor | play | pause | won | dead
// While you play a level from the Level Maker: { level, from: 'editor' or 'lobby' }
let custom = null;
const levels = loadLevels();
const MAX_LEVELS = 30;
const esc = t => String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
let pausedAt = 0, runBucks = 0;

const HEART = '<svg class="i"><use href="#heart"/></svg>';
const BUCK = '<svg class="i"><use href="#buck"/></svg>';
const hex = n => '#' + n.toString(16).padStart(6, '0');

function newGame() {
  if (game) disposeScene(game.scene);
  runBucks = 0;
  game = createGame({
    level: custom ? 2 : save.level, custom: custom?.level, fly: save.fly, ammo: save.ammo,
    pigeonSkin: worn('pigeon'), pistolSkin: worn('pistol'), weapon: weapon(), aimbot: aimbot(),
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
    onWin() {
      if (custom) { custom.level.won = true; saveLevels(levels); } else { save.level++; store(); }
      mode = 'won'; showMenu();
    },
  });
  resize();
  hudCache = {};
}

// ---------- the upgrade shop ----------
const UP = {
  fly: {
    desc: l => l === 0 ? `Hold ${touchUI.on ? 'JUMP' : 'Space'} in the air to flap and fly!` : `You can fly for ${FLY_TIME[l]} seconds.`,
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
  // The owner's skins and switches all live together in the DEV ONLY box.
  $('devTiles').innerHTML = '';
  for (const row of document.querySelectorAll('.tiles[data-kind]')) {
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
        dress();
        sfx(700, 0.08, 'triangle', 0.06, 200);
        drawSkins();
      });
      (s.secret ? $('devTiles') : row).append(b);
    }
  }
  $('eqPigeon').textContent = worn('pigeon').name;
  $('eqPistol').textContent = worn('pistol').name;
  // Only the owner ever sees the dev box.
  const on = weapon() === 'rocket';
  $('devRow').classList.toggle('hidden', !isOwner());
  $('rocketSw').classList.toggle('on', on);
  $('rocketSw').setAttribute('aria-checked', on);
  $('rocketSw').querySelector('b').textContent = on ? 'ON' : 'OFF';
  const bot = aimbot();
  $('aimbotSw').classList.toggle('on', bot);
  $('aimbotSw').setAttribute('aria-checked', bot);
  $('aimbotSw').querySelector('b').textContent = bot ? 'ON' : 'OFF';
}
$('aimbotSw').addEventListener('click', () => {
  if (!isOwner()) return;
  save.aimbot = !aimbot(); store();
  save.aimbot ? jingle([660, 990, 1320], 0.07, 'square', 0.06) : sfx(700, 0.08, 'triangle', 0.06, 200);
  drawSkins();
});
$('rocketSw').addEventListener('click', () => {
  if (!isOwner()) return;
  save.weapon = weapon() === 'rocket' ? 'pistol' : 'rocket'; store();
  dress();
  save.weapon === 'rocket' ? sfx(160, 0.4, 'sawtooth', 0.07, 500) : sfx(700, 0.08, 'triangle', 0.06, 200);
  drawSkins(); resize();
});

function drawLobby() {
  $('lobbyGo').innerHTML = `PLAY<small>Course ${save.level}</small>`;
  drawShop(); drawCrates(); drawSkins(); drawLevels();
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
    dress();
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
  if (mode !== 'menu' || lobby.busy || e.key.length !== 1 || typing(e)) return;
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
  dress();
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
  dress();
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
    go.innerHTML = custom ? 'TRY AGAIN' : `TRY AGAIN<small>Course ${save.level}</small>`;
  } else if (custom) {
    t.innerHTML = 'YOU <span>BEAT IT!</span>';
    sub.textContent = `You reached the nest in "${custom.level.name}". ${earned}`;
    go.innerHTML = 'PLAY IT AGAIN';
  } else {
    t.innerHTML = 'YOU MADE IT <span>HOME!</span>';
    sub.textContent = `Course ${save.level - 1} complete! ${earned}`;
    go.innerHTML = `NEXT COURSE<small>Course ${save.level}</small>`;
  }
  $('menu').insertBefore($('shop'), $('keys'));
  $('quit').classList.remove('hidden');
  $('quit').innerHTML = (custom?.from === 'editor' ? 'Back to the Level Maker' : 'Back to the menu') + '<span class="onlyKeys"> (Esc)</span>';
  drawShop();
  $('lobby').classList.add('hidden');
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  canvas.style.cursor = '';
  if (document.pointerLockElement) document.exitPointerLock();
}

function lock() {
  if (NOLOCK || touchUI.on) return;   // touch screens have no mouse to grab
  try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* the next click will try again */ }
}

function play() {
  if (mode === 'menu' && lobby.busy) return;
  if (mode === 'menu') custom = null;      // the big PLAY button is always the story courses
  if (mode !== 'pause') { newGame(); game.begin(); }
  mode = 'play';
  editor.active = false;
  $('menu').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('editor').classList.add('hidden');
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
  if (custom?.from === 'editor') return openEditor(custom.level);
  custom = null;
  editor.active = false;
  $('editor').classList.add('hidden');
  mode = 'menu';
  showLobby();
}

// ---------- the Level Maker ----------
const editor = createEditor({ canvas, onChange: () => saveLevels(levels), onSelect: drawEditor });

function openEditor(level) {
  custom = null;
  mode = 'editor';
  if (editor.level !== level) editor.open(level);
  editor.active = true;
  $('edName').value = level.name;
  $('lobby').classList.add('hidden');
  $('menu').classList.add('hidden');
  $('hud').classList.add('hidden');
  $('editor').classList.remove('hidden');
  canvas.style.cursor = '';
  if (document.pointerLockElement) document.exitPointerLock();
  drawEditor();
  resize();
}

// Play a level somebody made. from says where to go back to afterwards.
function playLevel(level, from) {
  if (!level.clouds.some(c => c.k === 'g')) return false;
  custom = { level, from };
  mode = 'starting';   // not the lobby, so play() keeps this level
  play();
  return true;
}

function drawEditor() {
  if (mode !== 'editor' || !editor.level) return;
  const st = editor.status, c = editor.selected, crow = editor.selectedCrow, start = editor.selectedIndex === 0;
  const nest = {
    none: '<span class="bad">No nest yet! Click a cloud, then press Nest.</span>',
    jump: '<span class="ok">You can reach the nest by jumping.</span>',
    fly: '<span class="warn">You need Wings to reach the nest.</span>',
    stuck: editor.level.noFly ? '<span class="bad">Flying is off, and no jump reaches the nest! Move the clouds closer.</span>'
      : '<span class="bad">Nobody can reach the nest! Move the clouds closer.</span>',
  }[st.nest];
  const noFly = !!editor.level.noFly;
  $('edFly').textContent = noFly ? 'Flying: OFF' : 'Flying: ON';
  $('edFly').classList.toggle('off', noFly);
  $('edStatus').innerHTML = `Clouds ${st.clouds}/${LIMITS.clouds} &nbsp;·&nbsp; Crows ${st.crows}/${LIMITS.crows} &nbsp;·&nbsp; ${nest}`
    + (editor.note ? `<br><span class="bad">${esc(editor.note)}</span>` : '');
  $('edPanel').classList.toggle('hidden', !c && !crow);
  $('edUndo').disabled = !editor.canUndo;
  $('edCrow').disabled = st.crows >= LIMITS.crows;
  // A picked crow only has a height and a Remove button.
  for (const el of document.querySelectorAll('#edPanel .cloudOnly')) el.classList.toggle('hidden', !c);
  const act = name => document.querySelector(`#edPanel [data-act="${name}"]`);
  if (!c) {
    if (crow) { $('edY').textContent = crow.y; act('remove').disabled = false; }
    return;
  }
  $('edY').textContent = c.y; $('edR').textContent = c.r;
  for (const b of document.querySelectorAll('#edPanel [data-kind]')) {
    b.classList.toggle('on', b.dataset.kind === c.k);
    b.disabled = start;
  }
  for (const b of document.querySelectorAll('#edPanel [data-item]')) {
    b.classList.toggle('on', b.dataset.item === c.i);
    b.disabled = c.k === 'g';
  }
  act('remove').disabled = start;
}
const ACTS = {
  lower: () => editor.raise(-0.5), raise: () => editor.raise(0.5), shrink: () => editor.grow(-0.3), grow: () => editor.grow(0.3),
  remove: () => editor.remove(),
};
for (const b of document.querySelectorAll('#edPanel button')) {
  b.addEventListener('click', () => {
    sfx(600, 0.04, 'triangle', 0.04);
    if (b.dataset.act) ACTS[b.dataset.act]();
    else if (b.dataset.kind !== undefined) editor.setKind(b.dataset.kind);
    else editor.setItem(b.dataset.item);
    b.blur();
  });
}
$('edName').addEventListener('input', () => { if (editor.level) { editor.level.name = $('edName').value.trim().slice(0, 30) || 'My level'; saveLevels(levels); } });
$('edName').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') $('edName').blur(); });
$('edBack').addEventListener('click', () => { saveLevels(levels); toMenu(); showTab('levels'); });
$('edUndo').addEventListener('click', () => editor.undo());
$('edFly').addEventListener('click', () => { sfx(editor.level.noFly ? 700 : 300, 0.08, 'triangle', 0.05); editor.toggleFly(); $('edFly').blur(); });
$('edCrow').addEventListener('click', () => { sfx(520, 0.1, 'sawtooth', 0.04, -200); editor.addCrow(); $('edCrow').blur(); });
$('edShare').addEventListener('click', () => shareLevel(editor.level));
$('edTest').addEventListener('click', () => {
  if (!playLevel(editor.level, 'editor')) sfx(140, 0.15, 'square', 0.06);   // no nest yet: the status line says so
});

// The list of your levels, in the lobby.
function drawLevels() {
  const list = $('levelList');
  list.innerHTML = levels.length ? '' : '<p>No levels yet. Make one, or load a code from a friend!</p>';
  for (const lv of levels) {
    const row = document.createElement('div'), crows = lv.crows.length, waiting = lv.pending || lv.failed;
    row.className = 'lv' + (lv.pending ? ' pending' : lv.failed ? ' failed' : '');
    const about = lv.pending ? '<span class="tag">PENDING</span>The Level Robot is building it…'
      : lv.failed ? `<span class="tag bad">OOPS</span>${esc(lv.why || 'The Level Robot could not build it.')}`
      : `${lv.robot ? '<span class="tag blue">AI</span>' : ''}${lv.clouds.length} clouds · ${crows} crow${crows === 1 ? '' : 's'}${lv.noFly ? ' · no flying' : ''}${lv.won ? ' · beaten!' : ''}`;
    row.innerHTML = `${lv.pending ? '<i class="spin"></i>' : ''}<div><b>${esc(lv.name)}</b><small>${about}</small></div>`;
    if (waiting) row.title = lv.prompt;
    const btn = (text, cls, fn) => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.addEventListener('click', fn); row.append(b); return b; };
    if (lv.failed) btn('Try again', 'play', () => { lv.failed = false; lv.pending = true; delete lv.why; saveLevels(levels); drawLevels(); robotTick(); });
    if (!waiting) {
      btn('Play', 'play', () => { if (!playLevel(lv, 'lobby')) say('No nest yet', 'This level has no nest, so nobody can win it. Press Edit and add one!'); });
      btn('Edit', '', () => openEditor(lv));
      btn('Share', '', () => shareLevel(lv));
    }
    const del = btn('Delete', 'danger', () => {
      if (del.textContent !== 'Sure?') { del.textContent = 'Sure?'; setTimeout(() => { del.textContent = 'Delete'; }, 2500); return; }
      if (lv.pending) robotCall('cancel', lv.id).catch(() => {});
      lv.pending = false;
      levels.splice(levels.indexOf(lv), 1); saveLevels(levels); drawLevels(); resize();
    });
    list.append(row);
  }
  $('newLevel').disabled = $('askLevel').disabled = $('loadLevel').disabled = levels.length >= MAX_LEVELS;
}

// ---------- prompt mode: describe a level and the Level Robot builds it ----------
// The robot is a little helper program that the game's launcher starts (see
// bin/level-robot.js). It tells the game where to find it in .robot.js.
function findRobot() {
  return new Promise(done => {
    const tag = document.createElement('script');
    tag.src = `.robot.js?${Date.now()}`;
    tag.onload = () => { tag.remove(); done(window.__pigeonRobot ?? null); };
    tag.onerror = () => { tag.remove(); window.__pigeonRobot = null; done(null); };
    document.head.append(tag);
  });
}
async function robotCall(what, id, body) {
  const bot = window.__pigeonRobot ?? await findRobot();
  if (!bot) throw new Error('no robot');
  try {
    const r = await fetch(`http://127.0.0.1:${bot.port}/${what}?t=${bot.token}&id=${encodeURIComponent(id)}`,
      body ? { method: 'POST', body: JSON.stringify(body) } : {});
    if (!r.ok) throw new Error('robot said no');
    return await r.json();
  } catch (e) { window.__pigeonRobot = null; throw e; }   // look for it afresh next time
}
const WHY = {
  'no-claude': 'The Level Robot could not find its AI brain on this computer.',
  'too-slow': 'The Level Robot took too long. Try again!',
  'no-level': 'The Level Robot got muddled. Try again, or say it a different way.',
  'no-robot': 'The Level Robot is asleep. Close the game and open it again from ABVGames.',
};
// Check on every level that is still being built. Runs every 2 seconds while there is one.
let robotBusy = false, robotMisses = 0;
async function robotTick() {
  if (robotBusy) return;
  robotBusy = true;
  let changed = false;
  for (const lv of levels.filter(l => l.pending)) {
    try {
      let job = await robotCall('job', lv.id);
      if (!lv.pending) continue;                 // deleted while we asked
      if (job.state === 'unknown') {             // the robot has not heard of it yet (or the game was restarted)
        await robotCall('make', lv.id, { prompt: lv.prompt, noFly: lv.noFly });
        job = { state: 'working' };
      }
      robotMisses = 0;
      if (job.state === 'working') continue;
      const built = job.state === 'done' ? robotLevel(job.level, lv.noFly) : null;
      lv.pending = false;
      if (built) {
        Object.assign(lv, built, { id: lv.id, prompt: lv.prompt });
        if (mode === 'menu') { jingle([523, 659, 784, 1047], 0.09, 'triangle'); lobby.celebrate(); }
      } else {
        lv.failed = true; lv.why = WHY[job.error] ?? WHY['no-level'];
        if (mode === 'menu') sfx(180, 0.25, 'square', 0.05);
      }
      robotCall('cancel', lv.id).catch(() => {});   // the robot can forget it now
      changed = true;
    } catch {
      if (++robotMisses < 3) break;              // give the robot a moment to wake up
      for (const l of levels) if (l.pending) { l.pending = false; l.failed = true; l.why = WHY['no-robot']; }
      robotMisses = 0; changed = true;
      break;
    }
  }
  robotBusy = false;
  if (changed) { saveLevels(levels); drawLevels(); if (mode === 'menu') resize(); }
}
setInterval(() => { if (levels.some(l => l.pending)) robotTick(); }, 2000);
robotTick();

$('askLevel').addEventListener('click', async () => {
  if (!await findRobot()) return say('The Level Robot is asleep', 'Close the game and open it again from ABVGames, and the robot will wake up. You can still build levels yourself!');
  let noFly = false;
  dialog('Describe your level', 'Say what you want in your own words: the shape, how hard it is, the special clouds, the crows. The Level Robot builds it in about a minute.', {
    code: '', readOnly: false, words: 'A spiral tower up to the nest, with trampolines and 3 crows at the top',
    buttons: [
      ['Build it!', () => {
        const words = $('dlgCode').value.trim();
        if (words.length < 3) { $('dlgText').textContent = 'Type a few words about your level first!'; $('dlgCode').focus(); return; }
        levels.push(pendingLevel(words, noFly)); saveLevels(levels);
        closeDialog(); drawLevels(); resize();
        sfx(500, 0.25, 'triangle', 0.06, 700);
        robotTick();
      }, 'robot'],
      ['Flying: ON', b => { noFly = !noFly; b.textContent = noFly ? 'Flying: OFF' : 'Flying: ON'; b.classList.toggle('danger', noFly); sfx(noFly ? 300 : 700, 0.08, 'triangle', 0.05); }, 'alt'],
    ],
  });
});
$('newLevel').addEventListener('click', () => {
  const lv = newLevel(`My level ${levels.length + 1}`);
  levels.push(lv); saveLevels(levels);
  openEditor(lv);
});

// ---------- little pop-up boxes: sharing and loading level codes ----------
function dialog(title, text, { code = null, readOnly = true, buttons = [], words = '' } = {}) {
  $('dlgTitle').textContent = title;
  $('dlgText').textContent = text;
  const box = $('dlgCode');
  box.classList.toggle('hidden', code === null);
  box.value = code ?? ''; box.readOnly = readOnly;
  box.classList.toggle('words', !!words);   // plain words, not a level code
  box.placeholder = words; box.maxLength = words ? 600 : 200000;
  const row = $('dlgButtons');
  row.innerHTML = '';
  for (const [label, fn, cls = ''] of [...buttons, ['Close', closeDialog, 'alt']]) {
    const b = document.createElement('button');
    b.textContent = label; b.className = `buy ${cls}`;
    b.addEventListener('click', () => fn(b));
    row.append(b);
  }
  $('dialog').classList.remove('hidden');
  if (code !== null && !readOnly) box.focus();
}
function closeDialog() { $('dialog').classList.add('hidden'); }
const dialogOpen = () => !$('dialog').classList.contains('hidden');
const say = (title, text) => dialog(title, text);

function shareLevel(lv) {
  const code = encodeLevel(lv);
  dialog(`Share "${lv.name}"`, 'This is the level code. Send it to a friend. In their game they press Level Maker, then Load a level code.', {
    code,
    buttons: [
      ['Copy the code', async b => {
        try { await navigator.clipboard.writeText(code); } catch { $('dlgCode').select(); document.execCommand('copy'); }
        b.textContent = 'Copied!';
      }],
      ['Save as a file', b => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' }));
        a.download = `${lv.name.replace(/[^\w -]+/g, '').trim() || 'level'}.pigeonlevel.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        b.textContent = 'Saved to Downloads!';
      }],
    ],
  });
}
$('loadLevel').addEventListener('click', () => {
  dialog('Load a level code', 'Paste a level code here, or open a level file.', {
    code: '', readOnly: false,
    buttons: [
      ['Add this level', () => {
        const lv = decodeLevel($('dlgCode').value);
        if (!lv) { $('dlgText').textContent = "Hmm, that doesn't look like a level code. Copy the whole thing and try again."; return; }
        levels.push(lv); saveLevels(levels);
        closeDialog(); drawLevels(); resize();
        jingle([523, 784, 1047], 0.08, 'triangle');
      }],
      ['Open a file', () => $('dlgFile').click()],
    ],
  });
});
$('dlgFile').addEventListener('change', async () => {
  const f = $('dlgFile').files[0];
  if (f) $('dlgCode').value = await f.text();
  $('dlgFile').value = '';
});

$('go').addEventListener('click', play);
$('lobbyGo').addEventListener('click', play);
$('quit').addEventListener('click', toMenu);
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
addEventListener('blur', pause);
canvas.addEventListener('mousedown', e => {
  if (fromTouch()) return;                  // a finger tap, not a mouse click
  if (touchUI.on) touch.setOn(false);       // a real mouse: put the touch buttons away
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

// ---------- touch screens ----------
const touch = createTouch({ onPause: pause });
// iPads zoom the page with two fingers unless told not to.
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => e.preventDefault());

// ---------- in-game display ----------
let hudCache = {}, toastTimer = 0;
function setHud(key, value, fn) { if (hudCache[key] !== value) { hudCache[key] = value; fn(value); } }
function toast(text) {
  if (touchUI.on) text = text.replace('Click to shoot', 'Tap SHOOT');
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
    $('top').innerHTML = `${game.title ? `<b>${esc(game.title)}</b>` : `Course <b>${game.level}</b>`} &nbsp;·&nbsp; Crows zapped <b>${game.kills}</b> &nbsp;·&nbsp; Nest <b>${game.nestDist} m</b>`;
  });
  const fly = game.fly;
  setHud('flyOn', fly >= 0, on => { $('fly').classList.toggle('hidden', !on); });
  if (fly >= 0) setHud('fly', Math.round(fly * 100), p => { $('flyFill').style.width = `${p}%`; });
  // One bar for both power-ups: the bread crumb wins if you have both.
  const giant = game.giant, zoom = game.zoom, power = giant > 0 ? 'giant' : zoom > 0 ? 'zoom' : '';
  setHud('giantOn', power, on => {
    $('giant').classList.toggle('hidden', !on);
    $('giant').classList.toggle('zoom', on === 'zoom');
    $('giantText').textContent = on === 'zoom' ? 'ZOOM! Super speed!' : 'GIANT! Stomp the crows!';
  });
  if (power) setHud('giant', Math.round((giant > 0 ? giant : zoom) * 100), p => { $('giantFill').style.width = `${p}%`; });
  setHud('ammo', `${game.ammo}/${game.ammoCap}`, () => {
    const a = $('ammo');
    a.classList.toggle('hidden', game.ammo <= 0);
    a.innerHTML = (game.rocket ? 'ROCKETS ' : 'PISTOL ') + Array.from({ length: game.ammoCap }, (_, i) => `<i class="${i < game.ammo ? '' : 'used'}"></i>`).join('');
    $('cross').classList.toggle('armed', game.ammo > 0);
  });
  setHud('ads', game.aiming, on => { $('cross').classList.toggle('ads', on); });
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
  editor.layout(innerWidth, innerHeight);
}
addEventListener('resize', resize);

let last = performance.now(), frames = 0, fpsT = last, fps = 0;
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (++frames >= 30) { fps = Math.round(30000 / (now - fpsT)); fpsT = now; frames = 0; }

  if (wasPressed('Escape')) {
    if (dialogOpen()) closeDialog();
    else if (mode === 'play') pause();
    else if (mode === 'editor') { saveLevels(levels); toMenu(); showTab('levels'); }
    else if (mode !== 'menu' && now - pausedAt > 350) toMenu();
  } else if (wasPressed('Enter') && mode !== 'play' && mode !== 'editor' && !dialogOpen()) play();

  if (mode === 'menu') {
    touch.update(false);
    lobby.update(dt);
    renderer.render(lobby.scene, lobby.camera);
  } else if (mode === 'editor') {
    touch.update(false);
    editor.update(dt);
    renderer.render(editor.scene, editor.camera);
  } else {
    if (mode !== 'pause') game.update(dt);
    drawHud();
    touch.update(mode === 'play' && game.phase === 'play', { armed: game.ammo > 0, wings: game.fly >= 0 });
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
window.__pp = { get game() { return game; }, get mode() { return mode; }, get fps() { return fps; }, save, lobby, editor, levels, touch, play, pause, toMenu, openCrate, openEditor, playLevel, showTab, drawLobby, mouse };
