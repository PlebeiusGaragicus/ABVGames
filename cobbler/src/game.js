// Cobbler 1500: the rules of the day, for whichever villager you play.
// Chores, customers, the work of your trade, shopping, and sleep. Everybody you are not playing is a bot.
import { THREE, keys, wasPressed, endFrame, axisX, axisY, pressKey, releaseKey, clamp, lerp, rand, pick, wrapAngle,
  sfx, noise, jingle, box, cyl, put, makePerson, animPerson, LOOKS } from './common.js';
import { buildWorld, makeShoe, MARKET } from './world.js';
import { groundY, fadeForest, WORLD } from './kit.js';
import { JOBS, JOB_KEYS, ITEM, FOOD, STALL, DYES, UP_Y } from './jobs.js';
import { animal, trot } from './town.js';
import { ARENA, buildArena } from './arena.js';
import { initMini, startMini as mgStart, updateMini, stopMini, autoResult } from './minigames.js';
import { buildPeople, adopt, unadopt, emote, customerVoice, MOODS, VOICES } from './people.js';
import { ACTORS, addActor, dropActor } from './actors.js';
import { voiceTest, animalSound } from './voice.js';
import { NODES, EDGES, SPOT } from './nav.js';
import { makeWalker } from './walkto.js';
import { touch, initTouch, touchContext, touchUse, touchText } from './touch.js';

const $ = id => document.getElementById(id);
const HOUR_SEC = 24;                 // one game hour lasts this many real seconds
const SAVE = 'cobbler1500-village', OLD_SAVE = 'cobbler1500-save';
const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const wd = d => (d + 2) % 7;         // day 1 is a Thursday
const weekend = d => wd(d) >= 5;
const nextWork = d => { do d++; while (weekend(d)); return d; };
const NAMES = ['Farmer Klaas', 'Baker Griet', 'Goodwife Aleid', 'Lady Machteld', 'Old Mother Trijn', 'Miller Dirck', 'Milkmaid Neeltje', 'Sir Floris'];
const COATS = [0x7a4a26, 0x3a2a1c, 0xd9d2c4, 0x9a6a3a, 0x6a6660];
const cap = s => s[0].toUpperCase() + s.slice(1);
const hash = Object.fromEntries(location.hash.slice(1).split('&').filter(Boolean).map(s => s.split('=')));
const TESTING = 'go' in hash || 'selftest' in hash;      // test runs never touch the real save

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
initTouch();
// Phones get fewer pixels and a smaller shadow map, so they stay smooth.
const PHONE = touch.on && Math.min(screen.width, screen.height) < 600;
renderer.setPixelRatio(Math.min(devicePixelRatio, PHONE ? 1.25 : 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 900);
const W = buildWorld(scene);
for (const o of scene.children) if (o.isDirectionalLight && o.castShadow && touch.on) o.shadow.mapSize.set(PHONE ? 1024 : 1536, PHONE ? 1024 : 1536);
const ARN = buildArena(scene, (...b) => W.colliders.push(b));
W.solids.push([ARENA.box[0] + 0.3, ARENA.box[1] - 3.9, ARENA.box[2] - 0.3, ARENA.box[1] - 0.4, 4.6]);      // the stand
// Everybody who lives here (people.js). `folkBook` remembers who likes you; it is saved with the village.
let talkTo = null;
const tmpBook = {};
const PEOPLE = buildPeople(scene, W, { store: () => (V ? (V.folk ??= {}) : tmpBook), collide: (p, r) => collide(p, r), fx: (...a) => burst(...a), onCross: v => gotCross(v) });
let player = makePerson(JOBS.cobbler.look); scene.add(player);
const pl = { x: 0, z: 0, level: 0, rot: 0, phase: 0, moving: 0, swing: 0, vx: 0, vz: 0 };
// The camera. You never steer it yourself: W A S D walk you up, left, down and right on the screen, and the camera
// looks after itself, the way it does in the big open-world games.
//  - Out in the village it trails behind you. It only turns while you walk, slowly and with a soft start and
//    stop, and it follows a step behind instead of being bolted to you. Nothing on screen ever whips round.
//  - Indoors it is pinned: it looks down from the street side and never turns, so you can walk about freely.
//  - In the arena it stands still beside the ring.
const cam = { yaw: 0, pitch: 0.92, dist: 15, lift: 1.2, spin: 0, look: 0, x: 0, y: 0, z: 0, px: 0, pz: 0, view: null,
  out: { pitch: 0.33, dist: 9.5, lift: 1.8 }, in: { pitch: 0.92, dist: 15, lift: 1.2 }, ring: { pitch: 0.98, dist: 14.5, lift: 1.2 } };
// Which view you are in. You have to step right out of a doorway before the camera lets go, so it never
// flips to and fro while you stand on the doorstep.
function camView(fresh) {
  if (fight) return cam.ring;
  const m = !fresh && cam.view === cam.in ? 0.9 : 0;
  return W.interiors.some(b => inBox(b.box, pl.x, pl.z, m)) ? cam.in : cam.out;
}
// Put the camera straight where it belongs, with no gliding. For waking up, being carried to bed, and the arena.
function snapCam() {
  const v = cam.view = camView(true);
  cam.look = 0; cam.spin = 0; steerLock = null;
  cam.yaw = v === cam.out ? pl.rot + Math.PI : 0; cam.pitch = v.pitch; cam.dist = v.dist; cam.lift = v.lift;
  cam.x = cam.px = pl.x; cam.z = cam.pz = pl.z; cam.y = pl.level ? UP_Y : groundY(pl.x, pl.z);
}
// When the camera changes its mind (you walk in at a door), the keys you are holding keep meaning what they
// meant, until you let go. So you never swerve in a doorway.
let steerLock = null, steerYaw = 0, steerKey = '';
const guide = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
guide.scale.y = 1.6; scene.add(guide);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// little bits that fly off when you work
const bits = [];
function burst(x, y, z, color, n = 6) {
  for (let i = 0; i < n; i++) {
    const m = box(0.07, 0.07, 0.07, color); m.castShadow = false; m.position.set(x, y, z); scene.add(m);
    bits.push({ m, vx: rand(-1.5, 1.5), vy: rand(1.5, 3.5), vz: rand(-1.5, 1.5), life: rand(0.4, 0.8) });
  }
}

// The five villagers. The one you play is hidden; the others stand in their shops as bots.
const npcs = Object.fromEntries(JOB_KEYS.map(k => { const g = makePerson(JOBS[k].look); scene.add(g); return [k, g]; }));
const patrons = [[1, LOOKS[5]], [2, LOOKS[1]]].map(([seat, look]) => {
  const g = makePerson(look), [x, z, r] = JOBS.inn.P.seats[seat]; g.position.set(x, -0.25, z); g.rotation.y = r;
  g.userData.legL.rotation.x = g.userData.legR.rotation.x = -1.5; put(g.userData.armR, cyl(0.07, 0.14, 0xb8bcc2, 7), 0, -0.6, 0.12); scene.add(g); return g;
});
const horses = new Map();
const upstairs = g => (g.position.y > 2 ? 1 : 0), upright = g => Math.abs(g.rotation.x) < 0.6;
const npcA = Object.fromEntries(JOB_KEYS.map(k => [k, adopt(npcs[k], { ...VOICES[k], give: 0.3, greets: true, level: () => upstairs(npcs[k]), on: () => upright(npcs[k]) })]));
patrons.forEach((g, i) => adopt(g, { mood: i ? 'jolly' : 'proud', pitch: 120 + i * 15, mode: 'fixed' }));
adopt(ARN.herald, { ...VOICES.herald, give: 0.2, greets: true });

// ---------- state ----------
// V is the whole village (saved every morning). S is the villager you are playing, J is their job.
let V = null, S = null, J = JOBS.cobbler, mode = 'menu', dlg = null, mini = null, busy = null, sleeping = false, AUTO = false;
let custs = [], hudT = 0, time = 0, wasHome = true, fight = null;
const ZERO_FOOD = { bread: 0, cheese: 0, meal: 0, egg: 0, broth: 0, cabbage: 0, apple: 0, milk: 0, honey: 0 };
const newChar = job => ({
  job, day: 1, hour: 6, coins: 10, rep: 35, hunger: 70, health: 100, hearth: 0, sick: false, care: 0,
  stock: { ...JOBS[job].stock }, food: { ...ZERO_FOOD, ...JOBS[job].food }, water: 0, fuel: 0, basket: {},
  orders: [], nextId: 1, shopOpen: false, chores: {}, eggsReady: 3, dust: [1, 1, 1, 1],
  carry: null, nextCust: 0.3, market: false, won: false, served: 0, friends: {}, gifted: {}, room: 0, shoes: 0, stamp: 1, arena: { day: 0, titles: 0 },
  total: { earned: 0, made: 0 }, today: { earned: 0, done: 0, lost: 0 },
});
const newVillage = () => ({ v: 2, day: 1, hour: 6, who: null, folk: {}, chars: Object.fromEntries(JOB_KEYS.map(k => [k, newChar(k)])) });
function fixChar(c, job) {
  const n = newChar(job);
  if (c.health === undefined && c.energy !== undefined) c.health = c.energy;     // saves from when health was called energy
  for (const k in n) c[k] ??= n[k];
  c.job = job; c.food = { ...ZERO_FOOD, ...c.food }; c.stock = { ...Object.fromEntries(Object.keys(n.stock).map(k => [k, 0])), ...c.stock };
  return c;
}
function save() { if (TESTING || !V) return; try { localStorage.setItem(SAVE, JSON.stringify(V)); } catch { /* no storage, no saves */ } }
function loadVillage() {
  try {
    let v = JSON.parse(localStorage.getItem(SAVE));
    if (!v?.chars) {                 // a save from when the cobbler was the only villager
      const s = JSON.parse(localStorage.getItem(OLD_SAVE)); if (!s?.day) return null;
      v = newVillage(); v.day = s.day; v.who = 'cobbler'; v.chars.cobbler = { ...s, met: 1 };
    }
    for (const k of JOB_KEYS) v.chars[k] = fixChar(v.chars[k] ?? {}, k);
    v.folk ??= {};
    return v;
  } catch { return null; }
}

const K = o => J.kinds[o.kind];
const order = id => S.orders.find(o => o.id === id);
const held = () => S.carry?.t === 'item' ? order(S.carry.id) : null;
const desc = o => K(o).colored ? `${cap(o.color)} ${K(o).name}` : K(o).name;
const nextStep = o => K(o).steps[o.step];
const what = o => K(o).brought === 'horse' ? 'horse' : desc(o).toLowerCase();
function itemColor(o) {
  const k = K(o), dyed = k.colored && o.step > k.steps.indexOf('dye');
  if (S.job === 'cobbler') return o.kind === 'repair' ? 0x6b4a2b : dyed ? DYES[o.color] : DYES.brown;
  if (S.job === 'dress') return dyed ? DYES[o.color] : o.kind === 'mend' ? 0xd9c9a0 : 0xe8e0c8;
  if (S.job === 'smith') { const q = k.steps.indexOf('quench'); return o.step >= 1 && (q < 0 ? o.state !== 'done' : o.step <= q) ? 0xff8a3a : 0x7a7e86; }
  if (S.job === 'stable') return o.coat ?? COATS[0];
  return { cider: 0xe0a92e, bread: 0xc98a3a, room: 0xf4efe2 }[o.kind] ?? 0x8a4a2f;
}
const have = k => k === 'water' ? S.water : ITEM[k].food ? (S.food[k] ?? 0) : (S.stock[k] ?? 0);
const give = (k, n) => { if (k === 'water') S.water += n; else { const b = ITEM[k].food ? S.food : S.stock; b[k] = (b[k] ?? 0) + n; } };
const lacks = m => Object.keys(m).filter(k => have(k) < m[k]).map(k => ITEM[k].n.toLowerCase());
const inBox = (b, x = pl.x, z = pl.z, m = 0) => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m;
const inHome = () => inBox(J.home ?? J.box) || inBox(J.box);
const indoors = () => W.interiors.some(b => inBox(b.box));
const clock = h => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 6) * 10; return `${(hh + 11) % 12 + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; };
const dueText = o => J.seated ? 'right now!' : o.dueDay < S.day || o.late ? 'LATE!' : o.dueDay === S.day ? 'today' : o.dueDay === S.day + 1 ? 'tomorrow' : 'on ' + WD[wd(o.dueDay)];
const awake = () => S.hour >= 6.5 && S.hour < 21;        // when the bots are up and about
const hasFood = () => Object.keys(FOOD).some(k => S.food[k] > 0);
const stars = (r = S.rep) => '★'.repeat(Math.floor(r / 20)) + '☆'.repeat(5 - Math.floor(r / 20));

function toast(text, good) {
  const d = document.createElement('div'); d.textContent = text; if (good) d.style.background = '#2f6b33ee';
  $('toast').append(d); while ($('toast').children.length > 3) $('toast').firstChild.remove();
  setTimeout(() => d.remove(), 3800);
}

// What you carry in your hands for an order.
function heldMesh(o) {
  const c = itemColor(o), raw = o.step === 0 && !K(o).brought;
  if (S.job === 'cobbler') return raw ? box(0.5, 0.05, 0.4, 0x9a6a3a) : makeShoe(o.kind, c, 1.5);
  if (S.job === 'dress') return box(0.5, raw ? 0.06 : 0.14, 0.4, c);
  if (S.job === 'smith') { const g = new THREE.Group(); put(g, box(0.12, 0.08, 0.75, c), 0, 0, 0); if (o.kind === 'sword' && o.step > 1) put(g, box(0.4, 0.06, 0.08, 0x5e3d22), 0, 0, -0.25); return g; }
  if (S.job === 'inn') {
    const g = new THREE.Group(); put(g, cyl(0.26, 0.04, 0x8a5a33, 12), 0, 0, 0);
    if (o.kind === 'room') put(g, box(0.4, 0.16, 0.3, 0xf4efe2), 0, 0.1, 0);
    else { if (o.kind !== 'bread') put(g, cyl(0.08, 0.16, c, 8), -0.08, 0.1, 0); if (o.kind !== 'cider') put(g, cyl(0.12, 0.08, o.kind === 'bread' ? 0xc98a3a : 0x8a4a2f, 10, 0.08), 0.1, 0.06, 0.02); }
    return g;
  }
  return null;
}

// Makes the 3D world match the numbers in S.
function sync() {
  const me = S.job, onShelf = S.orders.filter(o => o.where === 'shelf');
  W.setHides(me === 'cobbler' ? S.stock.leather : 4); W.setSign(me === 'cobbler' ? S.shopOpen : !weekend(S.day));
  W.setDust(me === 'cobbler' ? S.dust : [0, 0, 0, 0]); W.setMarket(weekend(S.day));
  W.setShelf(me === 'cobbler' ? onShelf.map(o => ({ kind: o.kind, color: itemColor(o), cut: o.step > 0 || o.kind === 'repair' })) : [{ kind: 'boots', color: DYES.black, cut: 1 }, { kind: 'shoes', color: DYES.brown, cut: 1 }]);
  W.eggs.forEach((e, i) => { e.visible = me === 'cobbler' && i < S.eggsReady; });
  W.water.visible = me !== 'cobbler' || S.water > 0; W.water.position.y = me === 'cobbler' ? 0.3 + S.water / 8 * 0.62 : 0.8;
  W.bread.visible = me !== 'cobbler' || hasFood();
  for (const k of ['dress', 'smith', 'inn']) W.shops.shelves[k](me === k ? onShelf.map(o => ({ color: itemColor(o) })) : k === 'inn' ? [] : [{ color: k === 'dress' ? 0x2f5fa8 : 0x7a7e86 }, { color: k === 'dress' ? 0xb5332b : 0x55585e }]);
  W.shops.trough.visible = me !== 'stable' || S.water > 0;
  dustG.forEach(d => { d.g.visible = d.job === me && !!S.dust[d.i]; });
  // horses: one for every order at the stable, or two sleepy ones when Fenna is a bot
  const want = new Map();
  if (me === 'stable') for (const o of S.orders) want.set('o' + o.id, { coat: o.coat, slot: o.slot, follow: o.where === 'hand' });
  else { want.set('n0', { coat: COATS[0], slot: 0 }); want.set('n1', { coat: COATS[2], slot: 2 }); }
  for (const [id, h] of horses) if (!want.has(id)) { scene.remove(h.g); dropActor(h.actor); horses.delete(id); }
  for (const [id, w] of want) {
    let h = horses.get(id);
    if (!h) {
      const [x, z] = W.shops.horseSpots[w.slot]; h = { g: animal('horse', w.coat), x, z, rot: 0, ph: 0 }; scene.add(h.g); horses.set(id, h);
      h.actor = addActor({ kind: 'animal', r: 0.75, x, z, bump() { if (time - (h.neigh ?? -9) > 2) { h.neigh = time; animalSound('horse', 0.3); } } });
    }
    h.follow = w.follow; h.slot = w.slot;
  }
  const belt = player.userData.belt ??= player.add(new THREE.Group()).children.at(-1); belt.clear();
  if (have('sword') > 0 && !fight) {           // a sword you bought hangs at your side
    const sw = new THREE.Group(); put(sw, box(0.06, 0.75, 0.03, 0xc8ccd2), 0, -0.4, 0); put(sw, box(0.26, 0.05, 0.06, 0x9a7a2a), 0, 0, 0); put(sw, box(0.06, 0.18, 0.05, 0x6b4a2b), 0, 0.11, 0);
    put(belt, sw, -0.37, 0.8, 0.02).rotation.x = 0.4;
  }
  const hd = player.userData.hold; hd.clear();
  const c = S.carry;
  if (c?.t === 'bucket') { put(hd, cyl(0.2, 0.32, 0x8a5a33, 10, 0.25), 0, 0, 0); if (c.w > 0) put(hd, cyl(0.22, 0.03, 0x4aa3d9, 10), 0, -0.1 + c.w * 0.06, 0); }
  if (c?.t === 'wood') for (let i = 0; i < 3; i++) put(hd, cyl(0.09, 0.7, 0x8a5a33, 6), 0, (i === 2 ? 0.14 : 0), (i - 0.5) * (i === 2 ? 0 : 0.18)).rotation.z = Math.PI / 2;
  if (c?.t === 'item') { const o = order(c.id), m = o && heldMesh(o); if (m) hd.add(m); }
  hudT = 0;
}

function addRep(n) {
  S.rep = clamp(S.rep + n, 0, 100);
  if (S.rep >= 100 && !S.won) { S.won = true; setTimeout(winScreen, 900); }
  else if (S.rep <= 0) setTimeout(loseScreen, 900);
}

// ---------- dialogs ----------
function openDlg(html, btns, low) {
  dlg = { btns }; $('dlgWrap').classList.toggle('low', !!low);
  $('dlg').innerHTML = html + '<div class="btns"></div>';
  btns.forEach((b, i) => {
    const el = document.createElement('button'); el.className = 'btn' + (b.plain ? ' plain' : '');
    el.innerHTML = b.label; el.onclick = () => pressDlg(i); $('dlg').lastChild.append(el);
  });
  $('dlgWrap').classList.add('on');
}
function pressDlg(i) {
  const b = dlg?.btns[i]; if (!b) return;
  if (!b.stay) { dlg = null; $('dlgWrap').classList.remove('on'); }
  b.fn?.();
}

// ---------- working: the little games and the wait bar ----------
initMini($('mg'));
// Shaky hands: being poorly or starving makes every job harder.
const clumsy = () => 1 + (S.health < 30 ? 0.6 : 0) + (S.hunger < 15 ? 0.4 : 0);
function startMini(type, title, help, cfg, onDone) {
  cfg = { clumsy: clumsy(), ...cfg };
  if (AUTO) return onDone(autoResult(type, cfg));
  mini = { onDone, chip: cfg.chip ?? 0xc9a56a };
  mgStart(type, cfg, good => { pl.swing = 1; burst(pl.x + Math.sin(pl.rot) * 0.7, 1.1 + pl.level * UP_Y, pl.z + Math.cos(pl.rot) * 0.7, mini?.chip ?? 0xc9a56a, good ? 6 : 2); });
  $('mini').style.display = 'block'; $('miniTitle').textContent = title; $('miniHelp').innerHTML = touchText(help);
}
function endMini(r) {
  const m = mini; mini = null; $('mini').style.display = 'none';
  S.health -= 1.6 + 3 * (r.ouch ?? 0);
  m.onDone(r);
}
function startBusy(sec, text, done, snd) {
  if (AUTO) return done();
  busy = { t: 0, sec, done, snd, tick: 0 }; $('busy').style.display = 'block'; $('busyText').textContent = text;
}

// ---------- things you can use ----------
// A thing with `job` only works for that villager. `notJob` works for everybody else. `level` 1 is upstairs.
const things = [], dustG = [];
const thing = (name, [x, z], r, info, o = {}) => { const t = { name, x, z, r, info, ...o }; things.push(t); return t; };
const npcT = {};
const full = { t: 'Your hands are full.' };
const need = t => ({ t });
const drawWater = () => startMini('crank', '🪣 Wind up the bucket',
  'Hold <kbd>Space</kbd> to turn the crank. Let go when the bucket swings too much, or it bangs the wall and spills!', {}, r => {
    if (r.water < 1) { toast('The bucket came up empty! Try again, more gently.'); return; }
    S.carry = { t: 'bucket', w: r.water }; toast(r.water === 4 ? 'A full bucket of water!' : `You spilled some. Only ${r.water} of 4 left in the bucket.`, r.water === 4); sync(); });
const pourWater = (text) => { S.water = Math.min(8, S.water + (S.carry.w ?? 4)); S.carry = null; S.chores.water = 1; noise(0.5, 0.12, 700); toast(text, 1); sync(); };

// --- only the cobbler has a well, a hen house and a cooking fire of his own ---
{
  const P = JOBS.cobbler.P, o = { job: 'cobbler' };
  thing('well', P.well, 2, () => S.carry ? (S.carry.t === 'bucket' ? null : full) : { t: 'Draw a bucket of water', act: drawWater }, o);
  thing('barrel', P.barrel, 1.7, () => S.carry?.t === 'bucket' ? { t: 'Pour the water into the barrel', act: () => pourWater('Fresh water for the day!') }
    : need(`Water barrel: ${S.water} of 8. Fill it at the well in the yard.`), o);
  thing('chop', P.chop, 1.7, () => S.carry ? (S.carry.t === 'wood' ? null : full) : {
    t: 'Chop firewood', act: () => startMini('strike', '🪓 Split the logs',
      'Aim at the middle of the log with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> when the power is right at the top!',
      { art: 'log', n: 3, band: [0.7, 1], sweet: [0.88, 1], speed: 1.05, wob: 15 }, r => {
        const fuel = Math.round(r.scores.reduce((a, b) => a + b, 0) * 3);
        if (!fuel) { toast('Not one log split! No firewood. Try again.'); return; }
        S.carry = { t: 'wood', fuel }; toast(fuel >= 7 ? 'A fine armful of firewood! Carry it to the fireplace.' : 'Only a few sticks. The fire will not burn for long.', fuel >= 7); sync(); }) }, o);
  thing('hearth', P.hearth, 1.8, () => {
    if (S.carry?.t === 'wood') return { t: 'Put the wood on the fire', act: () => { S.fuel = Math.min(12, Math.max(0, S.fuel) + (S.carry.fuel ?? 9)); S.carry = null; S.chores.fire = 1; sfx(180, 0.5, 'sawtooth', 0.04, 300); toast('The fire is crackling.', 1); sync(); } };
    if (S.carry) return null;
    if (S.fuel <= 0) return need('The fire is out. Chop firewood in the yard.');
    if (S.food.egg < 1) return need('Nothing to cook. You need an egg.');
    if (S.water < 1) return need('You need water to cook.');
    return { t: 'Cook a hot meal (1 egg, 1 water)', act: () => startMini('pot', '🍲 Fill the cooking pot',
      'Move your hand with <kbd>A</kbd> <kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> to drop each thing into the swinging pot. Miss, and it falls in the fire!',
      { speed: 1.25 }, r => {
        S.food.egg--; S.water--;
        if (r.egg && r.hits >= 2) { S.food.meal++; jingle([392, 494, 587]); toast('A hot meal is ready. Eat it at the table!', 1); }
        else if (r.egg || r.hits) { S.food.broth++; toast(r.egg ? 'Half of it fell in the fire. You made thin broth.' : 'The egg fell in the fire! You made thin broth.'); }
        else toast('Everything fell in the fire! What a waste of a good egg.');
        sync(); }) };
  }, o);
  thing('coop', P.coop, 1.7, () => S.carry ? null : S.eggsReady > 0 ? {
    t: 'Collect the eggs', act: () => startMini('nest', '🥚 Take the eggs from the nest',
      'Move your hand with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> when the ring is <b>green</b> to pick an egg up gently, then carry it to the basket. Keep out of the nest when the hen looks!',
      { n: S.eggsReady }, r => {
        S.food.egg += r.eggs; S.eggsReady = 0; S.chores.eggs = 1;
        if (r.eggs) jingle([660, 880]);
        toast(r.eggs === 0 ? 'Every egg broke! No eggs today.' : r.cracked ? `${r.eggs} egg${r.eggs > 1 ? 's' : ''} in the basket. ${r.cracked} broke!` : `${r.eggs} fresh eggs, not one broken!`, !r.cracked); sync(); }) }
    : need('No eggs right now. The hens lay more every morning.'), o);
}
// --- the stable keeper fills the trough, the smith lights the forge, the innkeeper lights the kitchen fire ---
thing('stable:well', JOBS.stable.P.well, 1.9, () => S.carry ? (S.carry.t === 'bucket' ? null : full) : { t: 'Draw a bucket of water', act: drawWater }, { job: 'stable' });
thing('stable:trough', JOBS.stable.P.trough, 1.7, () => S.carry?.t === 'bucket' ? { t: 'Pour the water into the trough', act: () => pourWater('Fresh water for the horses!') }
  : held() ? null : need(`Water trough: ${S.water} of 8. Fill it at the well.`), { job: 'stable' });
const lightFire = (text, done) => () => S.fuel > 0 ? null : (JOBS[S.job].steps.heat && have('coal') < 1) ? need('You need charcoal to light the forge. Order some at your supply chest.')
  : { t: text, act: () => startBusy(1.6, 'Lighting the fire…', () => { if (S.job === 'smith') S.stock.coal--; S.fuel = 14; S.chores.fire = 1; sfx(180, 0.5, 'sawtooth', 0.04, 300); toast(done, 1); sync(); }, 'crank') };
thing('smith:forge', JOBS.smith.P.forge, 1.7, lightFire('Light the forge (1 charcoal)', 'The forge is roaring!'), { job: 'smith' });
thing('inn:fire', JOBS.inn.P.hearth, 1.8, lightFire('Light the kitchen fire', 'The kitchen fire is crackling.'), { job: 'inn' });

// --- every villager has a table, a bed, a door sign, a counter, a shelf and their tools ---
for (const k of JOB_KEYS) {
  const Jk = JOBS[k], P = Jk.P, o = { job: k };
  thing(k + ':table', P.table, 1.9, () => {
    if (S.carry) return null;
    const f = Object.keys(FOOD).find(f => S.food[f] > 0);
    if (!f) return need('No food! Buy bread from the baker at the market, or eat at the inn.');
    if (S.hunger > 92) return need('You are full.');
    return { t: `Eat ${FOOD[f].n}`, act: () => startBusy(1.8, 'Eating…', () => {
      S.food[f]--; S.hunger = Math.min(100, S.hunger + FOOD[f].v); S.health = Math.min(100, S.health + (f === 'meal' ? 10 : 4)); S.chores[S.hour >= 16 ? 'supper' : 'eat'] = 1; jingle([523, 659]); sync(); }, 'munch') };
  }, o);
  P.dust.forEach((p, i) => {
    thing(`${k}:dust${i}`, p, 1.4, () => S.dust[i] && !S.carry ? {
      t: J.words.dust, act: () => startBusy(1.1, J.words.sweeping, () => { S.dust[i] = 0; if (!S.dust.some(Boolean)) { S.chores.sweep = 1; toast(J.words.clean, 1); } sync(); }, 'sweep') } : null, o);
    if (k !== 'cobbler') {           // the cobbler's dust piles are built with his house
      const g = new THREE.Group(); g.position.set(p[0], 0.05, p[1]); g.visible = false; scene.add(g);
      const cols = k === 'stable' ? [0x6b4a2b, 0x8a6a3a, 0xb89a5a] : k === 'smith' ? [0x3a3632, 0x55585e, 0x6e6048] : [0x8a7a5a, 0x9c8c6a, 0x6e6048];
      for (let j = 0; j < 7; j++) put(g, box(rand(0.1, 0.3), 0.04, rand(0.1, 0.3), pick(cols)), rand(-0.4, 0.4), 0.02 + j * 0.002, rand(-0.4, 0.4)).castShadow = false;
      dustG.push({ g, job: k, i });
    }
  });
  thing(k + ':door', P.door, 1.6, () => {
    if (S.shopOpen) return { t: `Close the ${J.shop}`, act: () => { S.shopOpen = false; S.chores.close = 1; sfx(300, 0.15, 'triangle', 0.07, -120); toast(`The ${J.shop} is closed.`); sync(); } };
    if (weekend(S.day)) return need(`No work today. It is market day!`);
    if (S.hour >= 18.5) return need(`It is too late to open the ${J.shop}.`);
    return { t: `Open the ${J.shop}`, act: () => {
      S.shopOpen = true; jingle([523, 659, 784]);
      const all = J.chores.every(([c]) => S.chores[c]);
      if (all && !S.chores.open) { addRep(2); toast('All chores done. A fine start to the day! ⭐', 1); } else toast(`The ${J.shop} is open!`, 1);
      S.chores.open = 1; sync(); } };
  }, o);
  if (Jk.raw) thing(k + ':rack', P.rack, 1.7, () => {
    if (S.carry) return null;
    const od = S.orders.filter(od => od.state === 'todo').sort((a, b) => a.dueDay - b.dueDay)[0], rawN = ITEM[J.raw].n.toLowerCase();
    if (!od) return need(`${J.rackName}: ${have(J.raw)} pieces.`);
    const n = K(od).raw;
    if (have(J.raw) < n) return need(`You need ${n} ${rawN} for the ${desc(od).toLowerCase()}. You have ${have(J.raw)}.`);
    return { t: `Take ${rawN} for the ${desc(od).toLowerCase()}`, act: () => { S.stock[J.raw] -= n; od.state = 'wip'; od.where = 'hand'; S.carry = { t: 'item', id: od.id }; noise(0.12, 0.06, 1200); sync(); } };
  }, o);
  for (const name of Object.keys(Jk.steps)) {
    const st = Jk.steps[name];
    thing(`${k}:${name}`, st.pos, 1.7, () => {
      const od = held();
      if (!od) return null;
      if (od.state === 'done') return need(J.words.finished);
      if (nextStep(od) !== name) return J.steps[nextStep(od)].place === st.place ? null : need(`Next, go to the ${J.steps[nextStep(od)].place}.`);
      if (st.needsFire && S.fuel <= 0) return need(st.needsFire);
      const m = st.mats?.(od) ?? {}, miss = lacks(m);
      if (miss.length) return need(`You need more ${miss.join(' and ')}.`);
      return { t: st.verb, act: () => runStep(od, name, st, m) };
    }, { job: k, level: st.level });
  }
  thing(k + ':shelf', P.shelf, k === 'stable' ? 2.6 : 1.8, () => {
    const od = held(), horse = S.job === 'stable';
    if (od) return { t: J.words.put, act: () => { od.where = 'shelf'; S.carry = null; sfx(240, 0.08, 'triangle', 0.06); sync(); } };
    if (S.carry) return null;
    const w = S.orders.filter(x => x.where === 'shelf' && (x.state === 'wip' || (J.seated && x.state === 'done'))).sort((a, b) => a.dueDay - b.dueDay)[0];
    if (!w) return need(J.words.shelfIdle);
    return { t: horse ? `Lead ${w.name}'s horse out of its stall` : `Take the ${K(w).brought ?? desc(w).toLowerCase()}`, act: () => { w.where = 'hand'; S.carry = { t: 'item', id: w.id }; sfx(300, 0.08, 'triangle', 0.06); sync(); } };
  }, o);
  thing(k + ':counter', P.counter, 2.3, () => {
    const c = custs.find(c => c.state === 'wait' && c.slot === 0);
    return c ? { t: `Talk to ${c.name}`, act: () => talk(c) } : null;
  }, o);
  thing(k + ':sleep', P.bed, 1.8, () => {
    if (S.carry) return null;
    if (S.shopOpen) return need(`Close the ${J.shop} before you go to bed.`);
    if (S.hour >= 18 || S.health < 25 || (weekend(S.day) && S.hour >= 10)) return { t: 'Go to sleep', act: () => endDay(false) };
    return need('Too early for bed. You can sleep after 6 in the evening.');
  }, { job: k, level: Jk.bedLevel });
  if (Jk.supplies) thing(k + ':chest', P.chest, 1.6, () => S.carry ? null : { t: 'Order supplies', act: () => shopDlg({
    title: k === 'inn' ? 'Cellar chest' : 'Supply chest', intro: 'Leave your coins here, and the trade barge brings what you need.', items: J.supplies, direct: true }) }, o);
  // the bot who does this job when you are somebody else
  npcT[k] = thing(k + ':npc', Jk.npc.talk, 2.4, () => awake() ? { t: `Talk to ${Jk.name} the ${Jk.title}`, act: () => npcDlg(k) } : need(`${Jk.name} has gone to bed.`), { notJob: k });
}
// --- stairs: in the inn and in the blacksmith's house ---
const STAIRS = [{ name: 'stairs', box: JOBS.inn.box, foot: JOBS.inn.P.stairs, top: JOBS.inn.P.stairsTop, up: [13.0, -3.2], down: [13.1, 2.7] },
  { name: 'home:stairs', box: JOBS.smith.home, foot: JOBS.smith.P.stairs, top: JOBS.smith.P.stairsTop, up: [35.1, -13.3], down: [35.15, -7.3] }];
// You climb by walking onto the first step. No button needed. You must step off again before the stairs take you back.
function autoStairs() {
  const st = STAIRS.find(s => { const [x, z] = pl.level ? s.top : s.foot; return Math.hypot(pl.x - x, pl.z - z) < 0.65; });
  if (!st) { pl.onStairs = false; return; }
  if (pl.onStairs) return;
  [pl.x, pl.z] = pl.level ? st.down : st.up; pl.level = 1 - pl.level; pl.onStairs = true;
  for (let i = 0; i < 4; i++) setTimeout(() => noise(0.05, 0.05, 300), i * 110);
}

// ---------- walking to a spot you click (right mouse button) or tap (touch screens) ----------
// walkto.js finds the way round walls and through doors. Any walking key, or the thumb stick, stops it.
let walk = null, walker = null;
const walkMark = new THREE.Group();
{
  const m = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.44, 32), m(0xffd23f)), dot = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), m(0xffffff));
  ring.rotation.x = dot.rotation.x = -Math.PI / 2; dot.position.y = 0.01; walkMark.add(ring, dot); walkMark.userData.ring = ring;
  walkMark.renderOrder = 5; walkMark.visible = false; scene.add(walkMark);
}
function walkTo(x, z) {
  walker ??= makeWalker(W, { 0: STAIRS.map(s => [...s.foot, 0.9]), 1: STAIRS.map(s => [...s.top, 0.9]) });
  const r = walker.plan(pl.level, pl.x, pl.z, x, z);
  if (!r) { stopWalk(); return false; }
  walk = { pts: r.pts, i: 0, end: r.end, level: pl.level, best: Infinity, still: 0, tries: 0 };
  walkMark.position.set(r.end[0], (pl.level ? UP_Y : groundY(r.end[0], r.end[1])) + 0.05, r.end[1]); walkMark.visible = true; walkMark.userData.t = 0;
  sfx(700, 0.05, 'triangle', 0.035); sfx(940, 0.07, 'triangle', 0.03);
  return true;
}
function stopWalk() { walk = null; walkMark.visible = false; }
// Which way to walk this frame, or null when there is nowhere to go.
function walkStep(dt) {
  if (!walk) return null;
  if (walk.level !== pl.level) { stopWalk(); return null; }          // you went up or down the stairs
  const last = () => walk.i === walk.pts.length - 1;
  let [x, z] = walk.pts[walk.i], d = Math.hypot(x - pl.x, z - pl.z);
  while (d < (last() ? 0.15 : 0.4)) {
    if (last()) { stopWalk(); return null; }
    walk.i++; walk.best = Infinity; walk.still = 0; [x, z] = walk.pts[walk.i]; d = Math.hypot(x - pl.x, z - pl.z);
  }
  // Somebody in the way? After a moment, look for a new way round. After a few tries, give up.
  if (d < walk.best - 0.05) { walk.best = d; walk.still = 0; }
  else if ((walk.still += dt) > 0.9) {
    const r = ++walk.tries <= 3 && walker.plan(pl.level, pl.x, pl.z, walk.end[0], walk.end[1]);
    if (!r) { stopWalk(); return null; }
    Object.assign(walk, { pts: r.pts, i: 0, best: Infinity, still: 0 }); [x, z] = walk.pts[0];
  }
  return [x - pl.x, z - pl.z];
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorHit = new THREE.Vector3(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function clickWalk(px, py) {
  if (mode !== 'play' || !S || dlg || mini || busy || fight || sleeping || S.sick) return;
  const r = $('c').getBoundingClientRect();
  ndc.set((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  floor.constant = -(pl.level ? UP_Y : 0);
  if (!ray.ray.intersectPlane(floor, floorHit)) return;
  let { x, z } = floorHit; const far = Math.hypot(x - pl.x, z - pl.z);
  if (far > 70) { x = pl.x + (x - pl.x) * 70 / far; z = pl.z + (z - pl.z) * 70 / far; }      // a click on the far horizon
  walkTo(x, z);
}
// The mouse: right-click walks, and the browser's own right-click menu never pops up over the game.
// A finger: a quick tap on the ground walks. In the arena, dragging a finger turns the view.
{
  const taps = new Map(), cv = $('c');
  addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') { if (e.button === 2) clickWalk(e.clientX, e.clientY); return; }
    taps.set(e.pointerId, { x: e.clientX, y: e.clientY, lx: e.clientX, t: performance.now() });
  });
  cv.addEventListener('pointermove', e => {
    const tp = taps.get(e.pointerId); if (!tp) return;
    if (fight && !dlg) cam.look += (e.clientX - tp.lx) * 0.006;
    tp.lx = e.clientX;
  });
  cv.addEventListener('pointerup', e => {
    const tp = taps.get(e.pointerId); taps.delete(e.pointerId);
    if (tp && Math.hypot(e.clientX - tp.x, e.clientY - tp.y) < 20 && performance.now() - tp.t < 600) clickWalk(e.clientX, e.clientY);
  });
  cv.addEventListener('pointercancel', e => taps.delete(e.pointerId));
}
// On a touch screen the "E" prompt is a button too.
$('prompt').addEventListener('pointerdown', e => { e.stopPropagation(); pressKey('KeyE'); setTimeout(() => releaseKey('KeyE'), 80); });

// --- the blacksmith cooks for his family on the kitchen fire at home ---
thing('smith:hearth', JOBS.smith.P.hearth, 1.5, () => {
  if (S.carry) return null;
  if (S.hearth <= 0) return { t: 'Light the kitchen fire', act: () => startBusy(1.6, 'Lighting the fire…', () => { S.hearth = 12; sfx(180, 0.5, 'sawtooth', 0.04, 300); toast('The kitchen fire is crackling. Now you can cook!', 1); sync(); }, 'crank') };
  const k = ['cabbage', 'egg'].find(k => S.food[k] > 0);
  if (!k) return need('Nothing to cook. Buy cabbage at the market, or eggs from Fenna at the stable.');
  return { t: `Cook a hot meal for the family (1 ${k})`, act: () => startMini('pot', '🍲 Fill the cooking pot',
    'Move your hand with <kbd>A</kbd> <kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> to drop each thing into the swinging pot. Miss, and it falls in the fire!',
    { speed: 1.2, ...(k === 'cabbage' ? { items: ['🥬', '🧅', '🌿'] } : {}) }, r => {
      S.food[k]--;
      if (r.hits >= 2 && (k !== 'egg' || r.egg)) { S.food.meal += 2; jingle([392, 494, 587]); toast('A big pot for the whole family! Two hot meals are ready. Eat at the table.', 1); }
      else if (r.hits) { S.food.broth++; toast('Half of it fell in the fire. You made thin broth.'); }
      else toast('Everything fell in the fire! What a waste.');
      sync(); }) };
}, { job: 'smith' });
// --- the inn: a bed for guests, and the seats where the innkeeper serves ---
{
  const P = JOBS.inn.P;
  thing('inn:guestbed', P.guestBed, 1.8, () => {
    if (S.room !== S.day) return need('A guest bed. Rent a room from Wouter the innkeeper downstairs.');
    if (S.shopOpen) return need(`Close your ${J.shop} before you go to bed.`);
    if (S.hour >= 18 || S.health < 25) return { t: 'Go to sleep in your rented bed', act: () => endDay(false, true) };
    return need('Your rented bed. You can sleep after 6 in the evening.');
  }, { notJob: 'inn', level: 1 });
  P.seats.forEach((p, i) => thing('inn:seat' + i, p, 1.7, () => {
    const g = custs.find(c => c.state === 'seated' && c.seat === i), od = g && order(g.orderId);
    if (!od) return null;
    if (held() === od && od.state === 'done') return { t: od.kind === 'room' ? `Tell ${g.name} the room is ready` : `Serve ${g.name}`, act: () => serve(g, od) };
    return need(`${g.name} is waiting for: ${desc(od).toLowerCase()}.`);
  }, { job: 'inn' }));
}
for (const st of W.stalls) thing('stall-' + st.key, st.pos, 2, () => st.open
  ? { t: `Shop at ${STALL[st.key].who}`, act: () => { S.market = true; const d = STALL[st.key]; shopDlg({ title: `${cap(d.who).replace('The ', '')}'s ${st.key === 'peddler' ? 'cart' : 'stall'}`,
      intro: d.mult ? 'I come by on work days with things for your trade. My prices are high!' : '', items: st.key === 'peddler' ? J.peddler : d.items, mult: d.mult }); } }
  : need(st.key === 'peddler' ? 'The peddler only comes by on work days.' : `${cap(STALL[st.key].who)} is only here on Saturday and Sunday.`));

// ---------- the blacksmith's family, and the people who work in his smithy ----------
const FOLK = {
  hendrik: { name: 'Hendrik', role: 'the journeyman', mine: 'your journeyman', seed: 1.7, look: { tunic: 0x5a6a4a, legs: 0x3a3028, hair: 0xb9862f, apron: 0x3a2a1c, skin: 0xf3c9a0 },
    say: ['Mind the sparks! This will be a plough for Farmer Klaas.', 'Seven years I have worked for master Bram. One day I will have a forge of my own.'],
    sayMe: ['The horseshoes are nearly done, master.', 'A good hot fire today, master Bram!', 'I will make the nails for the shop. You take the orders.'] },
  pim: { name: 'Pim', role: 'the apprentice', mine: 'your apprentice', s: 0.82, seed: 3.1, look: { tunic: 0x9a5a3a, legs: 0x4a3b2a, hair: 0xd9a441, apron: 0x3a2a1c, hat: 'cap', hatColor: 0x5a4632 },
    say: ['I pump the bellows all day long. My arms are as strong as an ox!', 'When I am big I will make swords for knights.'],
    sayMe: ['I can keep the fire hot all day, master!', 'Master, when may I hammer a real sword?', 'Puff, puff, puff… the bellows never sleep!'] },
  lijsbet: { name: 'Lijsbet', role: 'the shop keeper', mine: 'your shop keeper', seed: 5.2, r: 2.3, look: { tunic: 0x3f7d6b, legs: 0x3b3024, hair: 0x5a2f18, skirt: true, hat: 'coif', apron: 0xf4efe2, skin: 0xf3c9a0 },
    sayMe: ['I will mind the shop, master Bram. You look after the special orders.', 'The swords on the wall bring everybody in to look!', 'A farmer bought ten bags of nails this morning.'] },
  wife: { name: 'Anneke', role: 'the blacksmith\'s wife', mine: 'your wife', seed: 0.4, look: { tunic: 0x4a6a8a, legs: 0x3b3024, hair: 0xb9862f, skirt: true, hat: 'coif', apron: 0xf4efe2, skin: 0xf3c9a0 },
    say: ['Good day! Bram is at the smithy next door. The shop at the front sells nails and swords.', 'Mind the children, they run about like chickens!'],
    sayMe: ['Supper tastes best when you cook it, Bram!', 'Do not work too hard, my dear. Come home before dark.', 'Jan wants to be a smith like you. Lotte wants to be a knight!'] },
  jan: { name: 'Jan', role: 'the blacksmith\'s son', mine: 'your son', s: 0.62, seed: 2.2, look: { tunic: 0x8a3a2a, legs: 0x4a3b2a, hair: 0x2a1a10 },
    say: ['My papa makes swords for knights!', 'Can you run faster than me? Nobody can!'],
    sayMe: ['Papa! Can I pump the bellows when I am big?', 'Papa, look how fast I can run!', 'Will you make me a little sword, Papa? A wooden one is fine.'] },
  lotte: { name: 'Lotte', role: 'the blacksmith\'s daughter', mine: 'your daughter', s: 0.52, seed: 4.4, look: { tunic: 0xd9a441, legs: 0x4a3b2a, hair: 0x8a4a1c, skirt: true, skin: 0xf3c9a0 },
    say: ['I am four! And I have a wooden horse.', 'Papa is the strongest man in the whole village.'],
    sayMe: ['Papa, Papa! Lift me up!', 'I drew a horse in the ash, Papa.', 'Papa, your face is all black again!'] },
};
for (const k in FOLK) {
  const f = FOLK[k]; f.g = makePerson(f.look); f.g.scale.setScalar(f.s ?? 1); f.g.visible = false; scene.add(f.g);
  f.t = thing('folk:' + k, [0, 0], f.r ?? 1.7, () => folkTalk(k), { level: -1 });
}
const healer = makePerson(LOOKS[4]); healer.visible = false; scene.add(healer);       // Old Mother Trijn nurses everybody who has no family
for (const k in FOLK) { const f = FOLK[k]; f.actor = adopt(f.g, { ...VOICES[k], name: f.name, sc: f.s ?? 1, r: 0.3 * (f.s ?? 1), give: 0.5, greets: true, level: () => upstairs(f.g), on: () => upright(f.g) }); }
adopt(healer, { ...VOICES.healer, give: 0.3, level: () => upstairs(healer) });
const nurse = () => S.job === 'smith' ? 'Anneke' : 'Old Mother Trijn';
// Where everybody is at this time of day. `me` is true when you are playing the blacksmith.
function folkSpot(k, h, we, me) {
  const work = !we && h >= 7 && h < 18;
  if (k === 'hendrik') return work ? { x: 32.0, z: -7.5, rot: 0, pose: 'hammer', spark: [32.0, -6.7], soft: 0.45 } : null;
  if (k === 'pim') return work ? { x: 27.6, z: -9.6, rot: Math.PI, pose: 'pump' } : null;
  if (k === 'lijsbet') return work ? { x: 27.3, z: 2.1, rot: 0 } : null;
  if (k === 'wife') {
    if (me && S.sick) { const [x, z] = J.P.bed, [bx, bz] = J.P.bedAt; return { x, z, level: 1, rot: Math.atan2(bx - x, bz - z) }; }
    return h >= 6.5 && h < 20.5 ? { x: 36.5, z: -11.8, rot: 0.5 } : { x: 38.8, z: -6.7, level: 1, lie: 1, by: 0.74 };
  }
  const i = k === 'jan' ? 0 : 1;
  if (h < 7 || h >= 19.5) return { x: 39.0, z: i ? -9.9 : -12.0, level: 1, lie: -1, by: 0.52 };
  if (h < 8.5 || (h >= 12 && h < 13.5) || h >= 17.5) return i ? { x: 38.3, z: -10.2, rot: Math.PI, pose: 'sit' } : { x: 37.5, z: -8.6, rot: 0, pose: 'sit' };
  const a = time * 1.5 + i * Math.PI;                  // the rest of the day they chase each other round and round outside
  return { x: 37.2 + Math.sin(a) * 1.4, z: -3.3 + Math.cos(a) * 0.9, rot: Math.atan2(Math.cos(a) * 1.4, -Math.sin(a) * 0.9), pose: 'run' };
}
function bramSpot(h, we) {
  if (!we && h >= 7 && h < 18) { const n = JOBS.smith.npc; return { x: n.pos[0], z: n.pos[1], rot: n.rot, pose: 'hammer', spark: n.talk }; }
  return h >= 6.5 && h < 21 ? { x: 36.6, z: -9.4, rot: Math.PI / 2 } : { x: 37.8, z: -6.7, level: 1, lie: 1, by: 0.74 };
}
// Put a person where their day has taken them: standing, hammering, pumping, sitting, running, or asleep in bed.
function placeFolk(g, s, sc = 1, seed = 0) {
  const u = g.userData;
  if (!s) { g.visible = false; return; }
  const y0 = s.level ? UP_Y : 0;
  g.visible = !s.level || W.shops.homeMid.visible;
  u.legL.rotation.x = u.legR.rotation.x = 0;
  if (s.lie) {
    g.rotation.set(s.lie * Math.PI / 2, s.lie > 0 ? Math.PI : 0, 0); g.position.set(s.x, y0 + s.by + 0.19 * sc, s.z - s.lie * 0.9 * sc);
    u.armL.rotation.x = u.armR.rotation.x = 0; return;
  }
  g.rotation.set(0, s.rot ?? 0, 0); g.position.set(s.x, y0, s.z);
  if (s.pose === 'run') { animPerson(g, time * 13 + seed, 1.2); g.position.y = y0 + Math.abs(Math.sin(time * 6.5 + seed)) * 0.06; }
  else if (s.pose === 'sit') { g.position.y = y0 + 0.5 - 0.7 * sc; u.legL.rotation.x = u.legR.rotation.x = -1.5; u.armL.rotation.x = -0.5; u.armR.rotation.x = -0.9 - Math.max(0, Math.sin(time * 1.1 + seed)) * 0.9; }
  else if (s.pose === 'pump') u.armL.rotation.x = u.armR.rotation.x = -1.5 - Math.sin(time * 2.4) * 0.5;
  else if (s.pose === 'hammer') {      // three blows, then a look at the work
    const cyc = (time * 1.5 + seed) % 5, f = cyc % 1, striking = cyc < 3;
    u.armR.rotation.x = striking ? -0.7 - 1.7 * Math.abs(Math.cos(f * Math.PI)) : -0.5; u.armL.rotation.x = -0.7;
    if (striking && f >= 0.5 && (u.hitF ?? 0) < 0.5) {
      const [sx, sz] = s.spark, d = Math.hypot(pl.x - sx, pl.z - sz);
      if (mode === 'play' && d < 28) { const v = 0.05 * (1 - d / 28) ** 2 * (s.soft ?? 1) * (mini || dlg ? 0.3 : 1); sfx(1250 + rand(-60, 60), 0.14, 'square', v, -200); noise(0.05, v * 1.4, 3500); }
      if (mode === 'menu' || d < 40) burst(sx, 1.0, sz, 0xffc23a, 4);
    }
    u.hitF = f;
  } else { u.armR.rotation.x = -0.6 + Math.sin(time * 2.2 + seed) * 0.35; u.armL.rotation.x = -0.4 + Math.sin(time * 1.3 + seed) * 0.15; g.rotation.y = (s.rot ?? 0) + Math.sin(time * 0.5 + seed) * 0.3; }
}
function folkTalk(k) {
  const f = FOLK[k], me = S.job === 'smith';
  if (k === 'lijsbet' && !me) return { t: 'Shop at the smithy with Lijsbet', act: () => npcDlg('smith', { title: 'The smithy shop', hello: 'Good day! I am Lijsbet. Everything here was made by master Bram and his men: nails, buckles, horseshoes, knives and swords.' }) };
  return { t: `Talk to ${f.name}, ${me ? f.mine : f.role}`, act: () => chat(k) };
}
function chat(k) {
  const f = FOLK[k], me = S.job === 'smith', kid = k === 'jan' || k === 'lotte', bye = { label: 'Goodbye <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'] };
  let text = pick(me ? f.sayMe : f.say), note = '';
  emote(f.actor, kid ? pick(['heyyooo', 'hoi']) : MOODS[f.actor.mood].hello, { force: 1 });
  if (k === 'wife' && me && S.care !== S.day) {       // once a day Anneke looks after you
    const pale = S.health < 50; S.care = S.day; S.health = Math.min(100, S.health + (pale ? 12 : 6)); hudT = 0;
    text = pale ? 'You look so pale, Bram! You work too hard. Sit down and drink this warm milk.' : 'There you are, my dear! Here is a kiss for luck. Do not work too hard today.';
    note = '<br><br>You feel better. ❤️';
  }
  const toy = kid && me && have('toy') > 0 && S.toy !== S.day;
  openDlg(`<h2>${f.name}</h2>"${text}"${note}`, toy ? [{ label: '🎁 Give a wooden toy', keys: ['KeyG'], fn: () => {
    give('toy', -1); S.toy = S.day; S.health = Math.min(100, S.health + 5); jingle([660, 880, 1047]); toast(`${f.name} hugs you tight. "Thank you, Papa!" ❤️`, 1); sync(); } }, { ...bye, plain: 1 }] : [bye]);
}

// ---------- the villagers: say hello, make friends, pull faces ----------
for (const v of PEOPLE.list) v.thing = thing('v:' + v.id, [0, 0], 2.1, () => ({ t: `Talk to ${v.name}, ${v.def.role}`, act: () => villagerDlg(v) }), { level: -1 });
for (const g of W.gates) thing('gate:' + g.side, g.pos, 3.4, () => need(`The gate ${g.to.toLowerCase()} is shut. Old Wolter keeps it locked, so nobody wanders off and gets lost.`));
const hearts = n => '❤️'.repeat(n) + '🤍'.repeat(5 - n);
// One more heart. At 3 and at 5 hearts your friend gives you a little present.
function addHeart(v) {
  const f = v.friend; if (f.h >= 5) return '';
  f.h++;
  let note = `<br><b>${v.name} likes you a little more.</b>`;
  if ((f.h === 3 || f.h === 5) && !(f.got & (f.h === 3 ? 1 : 2))) {
    f.got |= f.h === 3 ? 1 : 2; give(v.def.gift, 1); jingle([660, 880, 1047]);
    note = `<br><b>${f.h === 5 ? `You and ${v.name} are best friends now!` : `${v.name} is your friend now!`}</b> 🎁 A present for you: ${ITEM[v.def.gift].n.toLowerCase()}.`;
    if (f.h === 5) addRep(2);
    sync();
  }
  return note;
}
function gotCross(v) {
  if (mode !== 'play' || !S) return;
  const f = v.friend;
  if (f.cday !== S.day) { f.cday = S.day; f.h = Math.max(0, f.h - 1); }
  toast(`${v.name} is cross with you! Say sorry, or bring a gift.`);
}
const FACES = {
  laugh: n => `${n} laughs and laughs, and has to hold on to a wall.`, hoho: n => `${n} throws back their head and roars with laughter.`,
  grr: n => `${n} stamps a foot and goes red in the face. Oh dear.`, hmpf: n => `${n} sniffs, and looks the other way.`,
  eek: n => `${n} jumps, and peeps at you between their fingers.`, hmm: n => `${n} blinks slowly. Then, very carefully, pulls a face right back at you.`,
};
// said: { word, text, note } when the talk is already going.
function villagerDlg(v, said) {
  const f = v.friend, m = MOODS[v.mood];
  talkTo = v; pl.rot = Math.atan2(v.x - pl.x, v.z - pl.z);
  let word, text, note = '';
  if (said) ({ word, text, note = '' } = said);
  else {
    word = v.say(v.cross ? 'hmpf' : f.h >= 3 ? 'heyyooo' : m.hello, { force: 1 });
    text = v.cross ? 'Hmpf! You keep walking right into me. Mind where you put your feet!' : v.line();
    if (!v.cross && f.day !== S.day) { f.day = S.day; note = addHeart(v); }
  }
  const gift = f.gday !== S.day ? Object.keys(ITEM).find(k => ITEM[k].gift && have(k) > 0) : null;
  const again = o => villagerDlg(v, o), bye = () => { talkTo = null; if (!v.cross) v.say(pick(['hoi', 'herro']), { force: 1 }); };
  openDlg(`<h2>${v.name}</h2><div class="who">${v.def.role} · ${v.cross ? 'cross with you' : m.word}</div><div class="gib">“${word}”</div>${text.startsWith('<') ? text : `"${text}"`}${note}<br>${hearts(f.h)}`, [
    { label: '💬 Chat <kbd>E</kbd>', keys: ['KeyE', 'Enter'], stay: 1, fn: () => again({ word: v.say(v.cross ? 'hmpf' : 'chat', { force: 1 }), text: v.cross ? 'Hmpf.' : v.line() }) },
    ...(gift ? [{ label: `🎁 Give ${ITEM[gift].n.toLowerCase()} <kbd>G</kbd>`, keys: ['KeyG'], stay: 1, fn: () => {
      give(gift, -1); f.gday = S.day; v.crossUntil = -1; sync();
      again({ word: v.say('yay', { force: 1 }), text: 'For me? Oh! Thank you, thank you!', note: addHeart(v) }); } }] : []),
    ...(v.cross ? [{ label: '🙏 Say sorry <kbd>S</kbd>', keys: ['KeyS'], stay: 1, fn: () => { v.crossUntil = -1; again({ word: v.say('thanks', { force: 1 }), text: 'Well… all right then. No harm done. Just look where you are going!' }); } }]
      : [{ label: '😜 Pull a silly face <kbd>F</kbd>', keys: ['KeyF'], stay: 1, fn: () => {
        const w = m.tease; if (w === 'grr') v.crossUntil = (S.day * 24 + S.hour) + 1.5;
        again({ word: v.say(w, { force: 1 }), text: `<i>${FACES[w](v.name)}</i>` }); } }]),
    { label: 'Goodbye <kbd>X</kbd>', plain: 1, keys: ['KeyX', 'Escape'], fn: bye }], 1);
}

// ---------- working too hard: sick in bed ----------
function toBed() { [pl.x, pl.z] = J.P.bed; pl.level = J.bedLevel | 0; pl.moving = 0; pl.rot = Math.PI; wasHome = inHome(); snapCam(); }
function getSick() {
  if (sleeping || S.sick) return;
  sleeping = true; S.sick = true; S.health = 0;
  mini = busy = null; stopMini(); $('mini').style.display = $('busy').style.display = 'none';
  $('fade').style.opacity = 1; sfx(330, 0.6, 'sine', 0.06, -150);
  const lie = () => {
    const o = held(); if (o) o.where = 'shelf';
    S.carry = null; S.shopOpen = false;
    // your customers hear that you are poorly, and come back another day
    if (J.seated) S.orders = []; else for (const o of S.orders) if (o.dueDay <= S.day) { o.dueDay = nextWork(S.day); o.visited = false; o.pickupHour = rand(9.5, 15); }
    [...custs].forEach(removeCust);
    toBed(); sleeping = false; $('fade').style.opacity = 0; sync();
    sickDlg(`You worked too hard and got <b>sick</b>! Your neighbours carried you home to bed, and your ${J.shop} is closed.<br><b>${nurse()}</b>, ${S.job === 'smith' ? 'your wife, sits by your bed' : 'the village healer, has come'} to nurse you back to health.`);
  };
  AUTO ? lie() : setTimeout(lie, 900);
}
function sickDlg(text) {
  const who = nurse(), hp = Math.round(S.health);
  const cure = (label, hours, plus, say, fn) => ({ label, stay: 1, fn: () => {
    S.hour += hours; S.hunger = Math.max(0, S.hunger - hours * 4); S.health = Math.min(100, S.health + plus); fn?.(); jingle([440, 554, 659], 0.12, 'sine', 0.06); hudT = 0;
    if (S.health >= 60) {
      S.sick = false;
      openDlg(`<div class="big">🌤️</div><h2>You feel better!</h2>${say}<br><br>The fever is gone and you can get up. Thank ${who}!<br>Eat well, sleep at night, and do not work too hard.`,
        [{ label: 'Get up <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Space', 'Escape'], fn: () => { sync(); } }], 1);
    } else if (S.hour >= 21) { dlg = null; $('dlgWrap').classList.remove('on'); endDay(false); }
    else sickDlg(say);
  } });
  const food = Object.keys(FOOD).find(f => S.food[f] > 0);
  openDlg(`<h2>🤒 Bed rest</h2>${text}<br>❤️ Health<div class="bar wide"><i style="width:${hp}%;background:#e0566f"></i></div><small>${clock(S.hour)} · You can get up when the bar reaches the mark.</small>`, [
    cure('🍲 Eat hot broth', 1, 22, `${who} fed you hot broth with a wooden spoon.`, () => { if (food) S.food[food]--; S.hunger = Math.min(100, S.hunger + 45); }),
    cure('🌿 Drink herb tea', 1, 16, `${who} made tea with honey and herbs from the garden.`),
    cure('😴 Sleep a while', 2, 26, `${who} tucked you in, and you slept like a log.`),
  ], 1);
}

// ---------- the tournament: sword fights in the arena, for prize money ----------
// Nobody gets hurt. The swords are blunt, and whoever runs out of hearts sits down and yields.
const FOES = [
  { name: 'Squire Tijs', say: 'I only started last week. Please go easy on me!', hp: 5, speed: 2.2, wind: 0.85, rest: [1.1, 1.9], guard: 0, cover: 0.3, combo: 0,
    look: { tunic: 0x4a9a3f, legs: 0x4a3b2a, hair: 0xd9a441 }, plume: 0xf2c94c, shield: 0x4a9a3f },
  { name: 'Sir Koenraad the Bold', say: 'Ha! Nobody in Lindendijk has ever knocked me down.', hp: 7, speed: 2.8, wind: 0.66, rest: [0.8, 1.4], guard: 0.22, cover: 0.6, combo: 0,
    look: { tunic: 0xb5332b, legs: 0x55585e, hair: 0x2a1a10 }, plume: 0xffffff, shield: 0xb5332b },
  { name: 'The Black Knight', say: 'Hmm. You are brave. But I have never lost a fight.', hp: 9, speed: 3.2, wind: 0.52, rest: [0.6, 1.1], guard: 0.35, cover: 0.8, combo: 0.4, tough: 1,
    look: { tunic: 0x26262c, legs: 0x1c1c22, hair: 0x111111, skin: 0xe5b48a }, plume: 0x8a2f8f, shield: 0x26262c },
];
const PAGE = { name: 'Wim the page', say: 'I am only a page, so I am slow. Hit my shield as hard as you like!', hp: 4, speed: 1.8, wind: 1.05, rest: [1.6, 2.4], guard: 0, cover: 0.2, combo: 0,
  look: { tunic: 0xd9a441, legs: 0x4a3b2a, hair: 0x8a4a1c }, plume: 0x2f5fa8, shield: 0xd9a441 };
const PRIZE = [6, 10, 18], SWING = 0.4, MY_HEARTS = 6;
const prize = i => Math.round(PRIZE[i] * (1 + 0.5 * Math.min(S.arena.titles, 4)));
const clank = () => { sfx(1500 + rand(-80, 80), 0.16, 'square', 0.05, -300); sfx(2300, 0.1, 'triangle', 0.04); noise(0.06, 0.07, 4000); };
const roar = (v = 1) => { ARN.cheer(v); noise(0.9, 0.05 * v, 900); noise(0.7, 0.04 * v, 1700); };
const swingArm = p => p < 0.35 ? lerp(-0.9, -2.9, p / 0.35) : p < 0.6 ? lerp(-2.9, -0.15, (p - 0.35) / 0.25) : lerp(-0.15, -0.9, (p - 0.6) / 0.4);

// Put a sword in somebody's right hand and a shield on their left arm. A `plume` colour adds a helmet too.
function armFighter(g, blade, shieldC, plume) {
  const u = g.userData, kit = [];
  const add = (parent, m, x, y, z) => { kit.push([parent, put(parent, m, x, y, z)]); return m; };
  const sw = new THREE.Group(); put(sw, box(0.07, 0.05, 0.95, blade), 0, 0, 0.62); put(sw, box(0.3, 0.07, 0.07, 0x9a7a2a), 0, 0, 0.13); put(sw, box(0.06, 0.06, 0.22, 0x5e3d22), 0, 0, 0.02);
  add(u.armR, sw, 0, -0.6, 0.05);
  const sh = new THREE.Group(); put(sh, box(0.58, 0.68, 0.07, shieldC), 0, 0, 0); put(sh, box(0.14, 0.68, 0.08, 0xf2c94c), 0, 0, 0.005); put(sh, box(0.58, 0.14, 0.08, 0xf2c94c), 0, 0.06, 0.005);
  u.shield = add(g, sh, 0, 0, 0);
  if (plume !== undefined) {
    add(g, box(0.58, 0.26, 0.58, 0x9aa0a8), 0, 1.9, 0); add(g, box(0.58, 0.36, 0.14, 0x9aa0a8), 0, 1.66, -0.24); add(g, box(0.07, 0.3, 0.05, 0x9aa0a8), 0, 1.72, 0.27);
    add(g, box(0.1, 0.34, 0.5, plume), 0, 2.18, -0.06);
  }
  u.kit = kit; setShield(g, 0);
}
function disarm(g) { for (const [p, m] of g.userData.kit ?? []) p.remove(m); g.userData.kit = null; }
// k = 0: the shield hangs at your side. k = 1: it is up in front of you.
function setShield(g, k) { const sh = g.userData.shield; sh.position.set(lerp(-0.52, -0.1, k), lerp(1.0, 1.22, k), lerp(0.02, 0.5, k)); sh.rotation.y = lerp(-Math.PI / 2, 0, k); }

thing('arena:herald', ARENA.talk, 2.4, () => {
  if (S.hour < 8 || S.hour >= 20) return need('The arena is closed. The tournament runs from 8 in the morning to 8 at night.');
  if (S.carry) return full;
  if (S.health < 20) return need('Herald Gijs: "You look too tired to fight. Eat and rest first!"');
  return { t: 'Talk to Herald Gijs about the tournament', act: heraldDlg };
});
function heraldDlg() {
  sfx(523, 0.14, 'sawtooth', 0.04); setTimeout(() => sfx(784, 0.3, 'sawtooth', 0.04), 130);
  const a = S.arena, own = have('sword') > 0, been = a.day === S.day;
  const rows = FOES.map((f, i) => `<tr><td>Fight ${i + 1}</td><td><b>${f.name}</b></td><td>wins you ${prize(i)} 🪙</td></tr>`).join('');
  openDlg(`<h2>🏟️ The Lindendijk Tournament</h2>"Hear ye, hear ye! Three sword fights, and a purse of coins for every one you win! The swords are blunt, so nobody gets hurt."
    <table class="shop">${rows}</table>
    ${own ? '⚔️ You fight with <b>your own sword</b>. It hits twice as hard!' : '🗡️ You fight with a <b>wooden sword</b> from the rack. A real sword from the smithy shop hits twice as hard.'}
    ${a.titles ? `<br>👑 Champion <b>${a.titles}</b> time${a.titles > 1 ? 's' : ''}! The knights train harder now, and the purses are bigger.` : ''}
    ${been ? '<br><b>You have had your turn in today\'s tournament. Come back tomorrow!</b>' : ''}`,
    [...(been ? [] : [{ label: '⚔️ Enter the tournament <kbd>E</kbd>', keys: ['KeyE', 'Enter'], fn: () => enterArena(false) }]),
      { label: 'Practice fight <kbd>P</kbd>', plain: 1, keys: ['KeyP'], fn: () => enterArena(true) },
      { label: 'Not now', plain: 1, keys: ['Escape', 'KeyX'] }]);
}
function enterArena(practice) {
  const own = have('sword') > 0;
  if (!practice) S.arena.day = S.day;
  fight = { practice, round: 0, pot: 0, hits: 0, bouts: 0, dmg: own ? 2 : 1, hp: MY_HEARTS, guard: 0, fall: 0 };
  fight.bub = document.createElement('div'); $('bubbles').append(fight.bub);
  armFighter(player, own ? 0xc8ccd2 : 0xb98a4a, 0x2f5fa8);
  snapCam();
  $('fightHud').style.display = 'block'; $('hud').classList.add('fighting');
  startBout();
}
function startBout() {
  const f = fight, d = f.practice ? PAGE : FOES[f.round], lvl = f.practice ? 0 : Math.min(S.arena.titles, 4);
  const [x1, z1, x2, z2] = ARENA.box, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  if (f.foe) scene.remove(f.foe.g);
  const g = makePerson(d.look); armFighter(g, 0x9aa0a8, d.shield, d.plume); scene.add(g);
  f.foe = { d, g, x: cx + 3.2, z: cz, rot: -Math.PI / 2, hp: d.hp + lvl, max: d.hp + lvl, state: 'approach', t: 0, cd: 1.3, wind: d.wind * (1 - 0.06 * lvl), ph: 0, kx: 0, kz: 0,
    arm: -0.9, guard: 0, guardT: 0, fall: 0, side: 1, moving: 0 };
  pl.x = cx - 3.2; pl.z = cz; pl.rot = Math.PI / 2; pl.level = 0; pl.moving = 0;
  f.hp = f.bouts ? Math.min(MY_HEARTS, f.hp + 3) : MY_HEARTS; f.bouts++;
  f.swing = 0; f.stun = 0; f.kx = f.kz = 0; f.over = 0; f.won = false; f.lost = false; f.block = false; f.fall = 0;
  sync(); fightHud();
  openDlg(`<h2>⚔️ ${f.practice ? 'Practice fight' : `Fight ${f.round + 1} of 3`}: ${d.name}</h2>"${d.say}"<br><br>
    ${touch.on ? '⚔️ swing your sword &nbsp;·&nbsp; hold 🛡️ to raise your shield &nbsp;·&nbsp; the thumb stick moves you' : '<kbd>Space</kbd> swing your sword &nbsp;·&nbsp; hold <kbd>Shift</kbd> to raise your shield &nbsp;·&nbsp; <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move'}<br>
    When you see <b>❗</b> a blow is coming: block it or jump back. Then strike while your rival wobbles!`,
    [{ label: 'Fight! <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Space'], fn: () => { jingle([392, 523, 659, 784], 0.1, 'sawtooth', 0.04); roar(0.8); } }], 1);
}
function fightHud() {
  const f = fight, e = f.foe, row = (n, max, full) => full.repeat(Math.max(0, Math.ceil(n))) + '🖤'.repeat(Math.max(0, max - Math.ceil(n)));
  $('fightHud').innerHTML = `<div class="vs"><span><b>You</b><br>${row(f.hp, MY_HEARTS, '❤️')}</span><span class="mid">⚔️<br><small>${f.practice ? 'Practice' : `Fight ${f.round + 1} of 3 · ${prize(f.round)} 🪙`}</small></span><span><b>${e.d.name}</b><br>${row(e.hp, e.max, '💛')}</span></div>
    <small>${touch.on ? '⚔️ swing &nbsp; hold 🛡️ shield &nbsp; ☰ give up' : '<kbd>Space</kbd> swing &nbsp; hold <kbd>Shift</kbd> shield &nbsp; <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move &nbsp; <kbd>Esc</kbd> give up'}</small>`;
}
const ringIn = (o, m = 0.55) => { const [x1, z1, x2, z2] = ARENA.box; o.x = clamp(o.x, x1 + m, x2 - m); o.z = clamp(o.z, z1 + m, z2 - m); };
// Your sword comes down. Did it land?
function strike() {
  const f = fight, e = f.foe, dx = e.x - pl.x, dz = e.z - pl.z, d = Math.hypot(dx, dz) || 0.01;
  if (e.state === 'down' || d > 2.15 || Math.abs(wrapAngle(Math.atan2(dx, dz) - pl.rot)) > 1.15) return;
  const hx = (pl.x + e.x) / 2, hz = (pl.z + e.z) / 2;
  const cover = e.state === 'approach' ? e.d.guard : e.state === 'hurt' ? e.d.cover : 0;       // a rival who was just hit hides behind the shield
  if (Math.random() < cover) { clank(); e.guardT = 0.4; e.cd = Math.min(e.cd, 0.3); burst(hx, 1.3, hz, 0xffe08a, 4); return; }
  e.hp -= f.dmg; e.kx = dx / d * 5; e.kz = dz / d * 5;
  sfx(240, 0.14, 'square', 0.07, -120); noise(0.1, 0.09, 1500); burst(hx, 1.4, hz, 0xfff2b0, 8); ARN.cheer(0.45);
  if (e.hp <= 0) { e.state = 'down'; f.won = true; f.over = 1.8; roar(1); jingle([523, 659, 784, 1047], 0.1); }
  else if (!(e.d.tough && (e.state === 'wind' || e.state === 'strike'))) { e.state = 'hurt'; e.t = 0.38; }
  fightHud();
}
function fightStep(dt) {
  const f = fight, e = f.foe, d0 = e.d;
  $('prompt').innerHTML = ''; pl.moving = 0;
  if (f.over > 0) {                  // somebody is down: a moment to watch, then the herald speaks
    f.over -= dt; f.block = false; if (f.won && Math.random() < dt * 9) burst(e.x + rand(-0.4, 0.4), 0.9, e.z + rand(-0.4, 0.4), 0xffd23f, 1);
    if (f.over <= 0) boutOver();
    return;
  }
  // --- you ---
  f.stun = Math.max(0, f.stun - dt);
  f.block = (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyF')) && f.swing <= 0 && f.stun <= 0;
  const ax = axisX(), ay = axisY();
  let dx = e.x - pl.x, dz = e.z - pl.z, d = Math.hypot(dx, dz) || 0.01, turn = Math.atan2(dx, dz);
  if ((ax || ay) && f.stun <= 0) {
    let mx = Math.cos(cam.yaw) * ax - Math.sin(cam.yaw) * ay, mz = -Math.sin(cam.yaw) * ax - Math.cos(cam.yaw) * ay;
    const l = Math.hypot(mx, mz), sp = f.block ? 2.0 : f.swing > 0 ? 2.6 : 4.4; mx /= l; mz /= l;
    pl.x += mx * sp * dt; pl.z += mz * sp * dt; pl.moving = 1; pl.phase += dt * 10;
    if (!f.block && f.swing <= 0 && d > 3.2) turn = Math.atan2(mx, mz);     // close up, you always face your rival
  }
  pl.x += f.kx * dt; pl.z += f.kz * dt; f.kx *= 1 - Math.min(1, dt * 8); f.kz *= 1 - Math.min(1, dt * 8);
  pl.rot += wrapAngle(turn - pl.rot) * Math.min(1, dt * 12);
  if (f.swing > 0) { const was = f.swing; f.swing -= dt; if (was > SWING * 0.45 && f.swing <= SWING * 0.45) strike(); }
  else if (wasPressed('Space') && f.stun <= 0) { f.swing = SWING; noise(0.13, 0.05, 2600); }
  if (wasPressed('Escape')) return openDlg('<h2>Give up the fight?</h2>You keep the coins you have already won.', [
    { label: 'Keep fighting <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'] }, { label: 'Give up and leave the ring', plain: 1, fn: () => { leaveArena(); toast('You bowed to your rival and left the ring.'); } }]);
  if (e.state === 'down') return;
  // --- your rival ---
  dx = pl.x - e.x; dz = pl.z - e.z;
  const face = (rate = 8) => { e.rot += wrapAngle(Math.atan2(dx, dz) - e.rot) * Math.min(1, dt * rate); };
  e.t -= dt; e.guardT -= dt; e.moving = 0;
  e.x += e.kx * dt; e.z += e.kz * dt; e.kx *= 1 - Math.min(1, dt * 8); e.kz *= 1 - Math.min(1, dt * 8);
  if (e.state === 'approach') {
    face(); e.cd -= dt;
    if (d > 1.7) { e.x += dx / d * d0.speed * dt; e.z += dz / d * d0.speed * dt; e.moving = 1; }
    else if (d < 1.15) { e.x -= dx / d * 1.6 * dt; e.z -= dz / d * 1.6 * dt; e.moving = 1; }
    else { e.x += -dz / d * e.side * 0.9 * dt; e.z += dx / d * e.side * 0.9 * dt; e.moving = 0.6; }
    if (e.cd <= 0 && d < 2.0) { e.state = 'wind'; e.t = e.windT = e.wind; sfx(280, e.wind, 'sawtooth', 0.03, 520); }
  } else if (e.state === 'wind') {
    if (e.t > e.windT * 0.4) face(6);
    if (e.t <= 0) { e.state = 'strike'; e.t = 0.16; noise(0.13, 0.06, 2600); }
  } else if (e.state === 'strike') {
    e.x += Math.sin(e.rot) * 3.5 * dt; e.z += Math.cos(e.rot) * 3.5 * dt;
    if (e.t <= 0) {
      const hit = d < 2.15 && Math.abs(wrapAngle(Math.atan2(dx, dz) - e.rot)) < 1.15;
      e.state = 'rest'; e.t = hit ? 0.5 : 0.7;
      if (hit && f.block) { clank(); burst((pl.x + e.x) / 2, 1.3, (pl.z + e.z) / 2, 0xffe08a, 6); e.state = 'stagger'; e.t = 1.05; e.kx = -dx / d * 3; e.kz = -dz / d * 3; ARN.cheer(0.5); }
      else if (hit) {
        f.hp--; f.hits++; f.stun = 0.3; f.swing = 0; f.kx = dx / d * 5.5; f.kz = dz / d * 5.5;
        sfx(170, 0.22, 'square', 0.07, -80); noise(0.1, 0.08, 900); burst(pl.x, 1.4, pl.z, 0xffffff, 6); fightHud();
        if (f.hp <= 0) { f.lost = true; f.over = 1.8; jingle([392, 330, 262], 0.16, 'triangle', 0.06); ARN.cheer(0.6); return; }
      }
      if (e.state === 'rest' && Math.random() < d0.combo) { e.state = 'wind'; e.t = e.windT = e.wind * 0.75; sfx(280, e.t, 'sawtooth', 0.03, 520); }
    }
  } else if (e.t <= 0) { e.cd = rand(...d0.rest) * (e.state === 'hurt' ? 0.5 : 1); e.state = 'approach'; e.side = pick([-1, 1]); }
  // nobody walks through anybody, and nobody leaves the ring
  dx = pl.x - e.x; dz = pl.z - e.z; d = Math.hypot(dx, dz) || 0.01;
  if (d < 0.95) { const push = (0.95 - d) / 2; pl.x += dx / d * push; pl.z += dz / d * push; e.x -= dx / d * push; e.z -= dz / d * push; }
  ringIn(pl); ringIn(e);
}
// Called every frame after the walking animation: swords, shields, and whoever has fallen over.
function fightPose(dt) {
  const f = fight, e = f.foe, u = player.userData, eu = e.g.userData;
  u.armR.rotation.x = f.swing > 0 ? swingArm(1 - f.swing / SWING) : -0.9;
  f.guard = lerp(f.guard, f.block ? 1 : 0, Math.min(1, dt * 18)); setShield(player, f.guard); u.armL.rotation.x = -0.3 - f.guard * 0.9;
  f.fall = clamp(f.fall + (f.lost ? dt * 3 : -dt * 3), 0, 1);
  player.rotation.set(-f.fall * 1.45, pl.rot, f.stun > 0 ? Math.sin(time * 40) * 0.08 : 0); player.position.y += f.fall * 0.2;
  // your rival
  if (!dlg && e.state !== 'down') e.ph += dt * 9 * e.moving;
  animPerson(e.g, e.ph, dlg ? 0 : e.moving);
  const want = e.state === 'wind' ? lerp(-0.9, -2.9, Math.min(1, (1 - e.t / e.windT) / 0.45)) : e.state === 'strike' ? lerp(-2.9, -0.15, clamp(1 - e.t / 0.16, 0, 1)) : e.state === 'stagger' || e.state === 'down' ? -0.2 : -0.9;
  e.arm = e.state === 'wind' || e.state === 'strike' ? want : lerp(e.arm, want, Math.min(1, dt * 10)); eu.armR.rotation.x = e.arm;
  e.guard = lerp(e.guard, e.guardT > 0 ? 1 : 0, Math.min(1, dt * 18)); setShield(e.g, e.guard); eu.armL.rotation.x = -0.3 - e.guard * 0.9;
  e.fall = clamp(e.fall + (e.state === 'down' ? dt * 3 : 0), 0, 1);
  e.g.position.set(e.x, e.fall * 0.2, e.z);
  e.g.rotation.set(-e.fall * 1.45, e.rot, e.state === 'stagger' ? Math.sin(time * 13) * 0.16 : e.state === 'hurt' ? Math.sin(time * 40) * 0.08 : 0);
  const v = new THREE.Vector3(e.x, 2.75, e.z).project(camera), b = f.bub;
  b.textContent = e.state === 'wind' ? '❗' : e.state === 'stagger' || e.state === 'down' ? '💫' : '';
  b.style.left = (v.x + 1) / 2 * innerWidth + 'px'; b.style.top = (1 - v.y) / 2 * innerHeight + 'px'; b.style.visibility = b.textContent && !dlg && v.z < 1 ? 'visible' : 'hidden';
}
function boutOver() {
  const f = fight, e = f.foe, n = e.d.name;
  if (f.practice) return openDlg(f.won ? `<div class="big">💪</div><h2>Well fought!</h2>${n} sits down in the sand and laughs. "You are ready for the real tournament!"`
    : `<div class="big">💫</div><h2>${n} got you!</h2>"Keep your shield up when you see the ❗, then hit back!"`,
    [{ label: 'Leave the ring <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'], fn: leaveArena }]);
  if (!f.won) return openDlg(`<div class="big">💫</div><h2>You yield!</h2>You sit down in the sand, and ${n} helps you up again. "Well fought!"<br><br>
    ${f.pot ? `You keep the <b>${f.pot} 🪙</b> you won today.` : 'No prize this time.'} Rest, eat well, and come back tomorrow.`,
    [{ label: 'Leave the ring <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'], fn: leaveArena }]);
  const p = prize(f.round); S.coins += p; S.total.earned += p; S.today.earned += p; f.pot += p; hudT = 0;
  burst(pl.x, 1.6, pl.z, 0xf2c94c, 14);
  if (f.round >= FOES.length - 1) {
    S.arena.titles++; f.champ = true; roar(1); jingle([523, 659, 784, 1047, 784, 1047, 1319], 0.13);
    return openDlg(`<div class="big">👑⚔️</div><h2>Champion of Lindendijk!</h2>${n} bows low. The whole village is cheering for you!<br><br>
      The champion's purse: <b>${p} 🪙</b>. You won <b>${f.pot} 🪙</b> today!<br>Come back tomorrow. The knights will train harder, and the purses will be bigger.`,
      [{ label: 'Hooray! <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'], fn: leaveArena }]);
  }
  const nx = FOES[f.round + 1];
  openDlg(`<div class="big">🏆</div><h2>You won!</h2>${n} sits down in the sand and yields. The crowd goes wild!<br>You win <b>${p} 🪙</b>.<br><br>
    Next is <b>${nx.name}</b>, for <b>${prize(f.round + 1)} 🪙</b>. You get 3 hearts back first.`, [
    { label: 'Next fight! <kbd>E</kbd>', keys: ['KeyE', 'Enter'], fn: () => { f.round++; startBout(); } },
    { label: 'Take my coins and go', plain: 1, keys: ['KeyX'], fn: leaveArena }]);
}
// Take the ring apart again, wherever the fight had got to.
function dropFight() {
  const f = fight; if (!f) return null;
  scene.remove(f.foe.g); f.bub.remove(); disarm(player); player.rotation.set(0, pl.rot, 0);
  fight = null; $('fightHud').style.display = 'none'; $('hud').classList.remove('fighting');
  return f;
}
function leaveArena() {
  const f = dropFight(); if (!f) return;
  [pl.x, pl.z] = ARENA.out; pl.rot = 0; wasHome = false; snapCam();
  S.hour += 0.35 * f.bouts; S.hunger = Math.max(0, S.hunger - 2 * f.bouts);       // a fight makes you tired and hungry
  S.health = Math.max(10, S.health - 2 * f.bouts - 2 * f.hits);
  sync();
  if (f.champ) { addRep(2); toast('Everybody is talking about the new champion! ⭐', 1); }
  else if (f.pot) toast(`You won ${f.pot} coins in the tournament!`, 1);
}

function nearThing() {
  let best = null, bd = 99, bestOk = false;
  for (const t of things) {
    if ((t.job && t.job !== S.job) || t.notJob === S.job || (t.level | 0) !== pl.level) continue;
    const d = Math.hypot(pl.x - t.x, pl.z - t.z);
    if (d > t.r) continue;
    const i = t.info(); if (!i) continue;
    const ok = !!i.act;
    if ((ok && !bestOk) || (ok === bestOk && d < bd)) { best = { ...i, thing: t }; bd = d; bestOk = ok; }
  }
  return best;
}

// One step of the work on an order: use up the materials, play the little game, and count the result.
function runStep(o, name, st, m) {
  for (const k in m) give(k, -m[k]);
  if (S.job === 'cobbler' && name === 'dye') { W.dyeLiquid.material = W.dyeLiquid.material.clone(); W.dyeLiquid.material.color.set(DYES[o.color]); }
  const finish = q => {
    o.q += q; o.step++;
    if (o.step >= K(o).steps.length) { o.state = 'done'; S.total.made++; jingle([523, 659, 784, 1047]); toast(J.seated ? (o.kind === 'room' ? 'The room is ready! Go and tell your guest.' : `${desc(o)} is ready! Carry it to your guest.`) : S.job === 'stable' ? `${o.name}'s horse is ready! Lead it back to its stall.` : `${desc(o)} finished! ${J.words.put}.`, 1); }
    else sfx(660, 0.12, 'triangle', 0.06);
    sync();
  };
  if (st.busy) { startBusy(st.busy[0], st.busy[1], () => finish(0.85), st.busy[2]); sync(); return; }
  const cfg = st.cfg(o, 1 + Math.min(0.35, S.rep / 300), K(o), itemColor(o));
  const waste = (k, n, text) => { n = Math.min(n, have(k)); if (n > 0) { give(k, -n); toast(`${text} (-${n} ${ITEM[k].n.toLowerCase()})`); } return n; };
  startMini(st.game, st.title, st.help, cfg, r => {
    let q = r.q; const [wk, wtext, wnone] = st.waste ?? [];
    if (wk) {                        // clumsy work wastes your supplies
      if ((st.game === 'steer' || st.game === 'dip') && r.ruined) { if (waste(wk, 1, wtext)) q = 0.4; else if (wnone) toast(wnone); }
      if (st.game === 'seam' && r.tangles >= cfg.n / 2) waste(wk, 1, wtext);
      if (st.game === 'strike' && r.bent) waste(wk, r.bent, wtext);
      if (st.game === 'rub' && r.smear) waste(wk, 1, wtext);
      if (st.game === 'pour' && r.spilled) waste(wk, r.spilled, wtext);
    }
    if (r.ouch) toast('Ouch! That hurt.');
    finish(q);
  });
  sync();
}

// ---------- shopping ----------
// def: { title, intro, items, mult, npc (whose shop it is), extras: [{ n, p, note, off, fn }], direct (no basket) }
function shopDlg(def) {
  const friend = def.npc && (S.friends[def.npc] ?? 0) >= 3;
  const cost = p => Math.max(1, Math.round(p * (def.mult ?? 1) * (friend ? 0.75 : 1)));
  const rows = [...def.items.map(k => ({ n: ITEM[k].n, p: cost(ITEM[k].p), note: `you have ${have(k) + (S.basket[k] ?? 0)}`,
    fn: () => { if (def.direct || ITEM[k].gift || ITEM[k].keep) give(k, 1); else S.basket[k] = (S.basket[k] ?? 0) + 1; } })), ...(def.extras ?? []).map(e => ({ ...e, p: cost(e.p) }))];
  const hearts = def.npc ? `<br>${'❤️'.repeat(S.friends[def.npc] ?? 0)}${'🤍'.repeat(5 - (S.friends[def.npc] ?? 0))}${friend ? ' Friends get a lower price!' : ''}` : '';
  const gift = def.npc && S.gifted[def.npc] !== S.day && (S.friends[def.npc] ?? 0) < 5 ? Object.keys(ITEM).find(k => ITEM[k].gift && have(k) > 0) : null;
  const tr = rows.map((r, i) => `<tr class="${S.coins < r.p || r.off ? 'off' : ''}"><td><kbd>${i + 1}</kbd></td><td><b>${r.n}</b></td><td>${r.p} 🪙</td><td>${r.note ?? ''}</td></tr>`).join('');
  openDlg(`<h2>${def.title}</h2>${def.intro ?? ''}${hearts}<table class="shop">${tr}</table>You have <b>${S.coins} 🪙</b>`,
    [...rows.map((r, i) => ({ label: r.n, keys: ['Digit' + (i + 1), 'Numpad' + (i + 1)], stay: 1, fn: () => {
      if (S.coins < r.p || r.off) { sfx(150, 0.15, 'square', 0.05); return; }
      S.coins -= r.p; r.fn(); sfx(880, 0.07, 'triangle', 0.07); sfx(1320, 0.1, 'triangle', 0.05); sync();
      shopDlg(def.remake ? def.remake() : def); } })),
    ...(gift ? [{ label: `🎁 Give ${ITEM[gift].n.toLowerCase()}`, plain: 1, keys: ['KeyG'], stay: 1, fn: () => {
      give(gift, -1); S.gifted[def.npc] = S.day; S.friends[def.npc] = (S.friends[def.npc] ?? 0) + 1; addRep(1); jingle([660, 880, 1047]);
      toast(`${JOBS[def.npc].name} loves the ${ITEM[gift].n.toLowerCase()}! ❤️`, 1); sync(); shopDlg(def.remake ? def.remake() : def); } }] : []),
    { label: 'Done', plain: 1, keys: ['Escape', 'KeyE', 'Enter'] }]);
}
// Talking to a villager who is played by a bot.
function npcDlg(k, who) {
  const Jk = JOBS[k];
  emote(who && FOLK.lijsbet.g.visible ? FOLK.lijsbet.actor : npcA[k], (S.friends[k] ?? 0) >= 3 ? 'heyyooo' : MOODS[npcA[k].mood].hello, { force: 1 });
  const make = () => ({ title: who?.title ?? `${Jk.name} the ${Jk.title}`, intro: `"${who?.hello ?? Jk.hello}"`, items: Jk.sells ?? [], npc: k, remake: make,
    extras: k === 'cobbler' ? [{ n: 'Walking shoes', p: 10, off: S.shoes >= S.day, note: S.shoes >= S.day ? 'you are wearing them' : 'run for 4 days without getting tired',
      fn: () => { S.shoes = S.day + 3; toast('New shoes! Now you can run and run.', 1); } }]
    : k === 'inn' ? [{ n: 'Bowl of hot stew', p: 3, off: S.hunger > 92, note: S.hunger > 92 ? 'you are full' : 'eat it right now',
      fn: () => { S.hunger = Math.min(100, S.hunger + 70); S.health = Math.min(100, S.health + 10); S.chores[S.hour >= 16 ? 'supper' : 'eat'] = 1; toast('Mmm! Hot stew by the fire.', 1); } },
    { n: 'Bed for the night', p: 6, off: S.room === S.day, note: S.room === S.day ? 'your bed is ready upstairs' : 'sleep upstairs, breakfast included',
      fn: () => { S.room = S.day; toast('Your bed is upstairs. Sleep well!', 1); } }] : [] });
  shopDlg(make());
}
function unloadBasket() {
  const ks = Object.keys(S.basket); if (!ks.length) return;
  for (const k of ks) give(k, S.basket[k]);
  S.basket = {}; jingle([440, 554, 659]); toast('You put your shopping away.', 1); sync();
}

// ---------- customers ----------
const queue = () => custs.filter(c => c.state === 'in' || c.state === 'wait');
const farEnd = () => { const x = J.path[0][0]; return [Math.random() < 0.5 ? Math.max(-38, x - 30) : Math.min(58, x + 28), rand(8.6, 10.4)]; };
function spawnCust(type, data) {
  const slot = queue().length; if (slot >= 3) return null;
  const g = makePerson(LOOKS[data.look]); scene.add(g);
  const b = document.createElement('div'); b.textContent = type === 'new' ? '❗' : J.icon; $('bubbles').append(b);
  const [x, z] = farEnd();
  const c = { g, b, type, ...data, x, z, path: [...J.path, J.P.queue[slot]], state: 'in', slot, patience: 3.2, phase: 0 };
  c.actor = adopt(g, { ...customerVoice(data.look ?? 0), name: data.name, give: 0.6 });
  custs.push(c); return c;
}
function leave(c, happy) {
  const inQueue = c.state === 'in' || c.state === 'wait';
  c.state = 'out'; c.sit = false; c.b.textContent = happy === undefined ? '' : happy ? '😊' : '😠'; if (happy === undefined) c.b.style.display = 'none';
  if (happy !== undefined && !AUTO) emote(c.actor, happy ? 'thanks' : 'grr');
  c.path = [...J.path].reverse().concat([farEnd()]);
  if (inQueue) for (const o of queue()) { o.slot--; if (o.path.length) o.path[o.path.length - 1] = J.P.queue[o.slot]; else { o.path = [J.P.queue[o.slot]]; if (o.state === 'wait') o.state = 'in'; } }
}
function removeCust(c) { scene.remove(c.g); c.b.remove(); unadopt(c.actor); custs = custs.filter(x => x !== c); }
// What customers may ask for. Guests at the inn only order what is in the pantry.
function offerPool() {
  const can = k => !J.seated || J.kinds[k].steps.every(s => !lacks(J.steps[s].mats?.({ kind: k }) ?? {}).length);
  return J.pool.flatMap(([k, minRep, n]) => S.rep >= minRep && can(k) ? Array(n).fill(k) : []);
}
function makeOffer() {
  const pool = offerPool();
  if (!pool.length) return null;
  const kind = S.served === 0 && pool.includes(J.first) ? J.first : pick(pool), look = Math.floor(Math.random() * LOOKS.length), k = J.kinds[kind];
  return { kind, look, name: NAMES[look], color: k.colored ? pick(['red', 'green', 'blue', 'black']) : 'brown', price: Math.max(2, k.price + Math.floor(rand(-1, 3))) };
}
// The customer pays: coins, a tip for good work, and stars.
function pay(c, o) {
  const k = K(o), q = o.q / k.steps.length, tip = Math.round(q * o.price * 0.3), sum = o.price + tip;
  S.coins += sum; S.total.earned += sum; S.today.earned += sum; S.today.done++;
  if (S.carry?.id === o.id) S.carry = null;
  S.orders = S.orders.filter(x => x !== o);
  jingle([784, 988, 1175, 1568]); burst(c.x, 1.4, c.z - 0.6, 0xf2c94c, 12);
  addRep(Math.round(J.seated ? 1 + q * 2 + (k.steps.length >= 3 ? 2 : 0) : (k.steps.length >= 3 ? 4 : 2) + q * 5 - (o.late ? 2 : 0)));
  leave(c, true); sync();
  return { q, tip };
}
function serve(c, o) {
  const { q, tip } = pay(c, o);
  toast(`${c.name}: "${q > 0.85 ? 'Wonderful!' : q > 0.55 ? 'Thank you!' : 'Hmm. It will do.'}" +${o.price + tip} 🪙`, q > 0.55);
}
function talk(c) {
  emote(c.actor, c.type === 'new' ? 'herro' : 'heyyooo', { force: 1 });
  if (S.dust.some(Boolean) && !c.dusty) { c.dusty = 1; addRep(-1); toast(S.job === 'stable' ? '"Phew! Your stable needs mucking out!"' : `"Achoo! Your ${J.shop} is dusty!"`); }
  if (c.type === 'new') {
    const k = J.kinds[c.kind], today = k.quick && S.hour < 13, dueDay = J.seated || today ? S.day : nextWork(S.day);
    const o = { kind: c.kind, color: c.color }, ask = typeof k.ask === 'function' ? k.ask(c.color) : k.ask;
    openDlg(`<h2>${c.name}</h2>"${J.words.greet} ${ask}"<br><br><b>${desc(o)}</b> · pays <b>${c.price} 🪙</b><br>${J.seated ? 'Your guest will sit down and wait.' : `Ready by <b>${today ? 'this afternoon' : WD[wd(dueDay)]}</b>`}`, [
      { label: 'Yes, I will do it <kbd>E</kbd>', keys: ['KeyE', 'Enter'], fn: () => {
        const inHand = J.seated && !S.carry, slot = [0, 1, 2, 3].find(i => !S.orders.some(x => x.slot === i)) ?? 0;
        const od = { id: S.nextId++, kind: c.kind, color: c.color, name: c.name, look: c.look, price: c.price, dueDay, slot, coat: pick(COATS),
          pickupHour: today ? Math.max(15, Math.min(17, S.hour + 3)) : rand(9.5, 15), dueHour: S.hour + 2.6 + k.steps.length * 0.5, step: 0, q: 0, late: 0, visited: false,
          state: k.raw ? 'todo' : 'wip', where: k.raw ? 'none' : inHand ? 'hand' : 'shelf' };
        S.orders.push(od); S.served++; jingle([660, 784]);
        if (J.seated) {
          if (inHand) S.carry = { t: 'item', id: od.id };
          const inQ = queue().filter(x => x !== c);
          c.state = 'toSeat'; c.seat = slot; c.orderId = od.id; c.type = 'guest'; c.path = [J.P.seats[slot]]; c.b.textContent = k.icon;
          for (const x of inQ) if (x.slot > c.slot) { x.slot--; if (x.path.length) x.path[x.path.length - 1] = J.P.queue[x.slot]; else { x.path = [J.P.queue[x.slot]]; x.state = 'in'; } }
          toast(`${c.name} sits down. Next: ${J.steps[k.steps[0]].verb.toLowerCase()}.`);
        } else {
          toast(S.job === 'stable' ? `${c.name}'s horse is in a stall. Lead it out to start.` : k.raw ? `New order! Take ${ITEM[J.raw].n.toLowerCase()} from the ${J.rackName.toLowerCase()}.` : 'New order! It is waiting on your shelf.');
          leave(c, true);
        }
        sync(); } },
      { label: 'Sorry, I can\'t <kbd>X</kbd>', plain: 1, keys: ['KeyX', 'Escape'], fn: () => leave(c) }]);
  } else {
    const o = order(c.orderId);
    if (!o) return leave(c);
    if (o.state === 'done') {
      const k = K(o), q = o.q / k.steps.length, tip = Math.round(q * o.price * 0.3);
      const praise = q > 0.85 ? 'Just perfect!' : q > 0.55 ? 'Nice work!' : 'Hmm, a bit rough, but it will do.';
      openDlg(`<h2>${c.name}</h2>"My ${what(o)}! ${praise}"<br><div class="big">🪙</div>You earned <b>${o.price}</b> coins${tip ? ` and a tip of <b>${tip}</b>` : ''}!`, [
        { label: 'Thank you! <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'], fn: () => pay(c, o) }]);
    } else {
      const gone = orderLate(o);
      openDlg(`<h2>${c.name}</h2>"Is my ${what(o)} not ready yet?"<br><br>${gone ? '"Then I will go somewhere else!"' : '"I will come back on ' + WD[wd(o.dueDay)] + '. Please be ready then!"'}`,
        [{ label: 'Sorry! <kbd>E</kbd>', plain: 1, keys: ['KeyE', 'Enter', 'Escape'], fn: () => { leave(c, false); sync(); } }]);
    }
  }
}
function dropOrder(o) { S.orders = S.orders.filter(x => x !== o); if (S.carry?.id === o.id) S.carry = null; S.today.lost++; }
// Returns true when the customer gives up on the order.
function orderLate(o) {
  o.late++; sfx(200, 0.3, 'sawtooth', 0.05, -90);
  if (o.late >= 2) { dropOrder(o); addRep(-8); return true; }
  o.dueDay = nextWork(S.day); o.pickupHour = rand(9.5, 15); addRep(-3); return false;
}
function updateCusts(dt, dtH) {
  if (S.shopOpen && !weekend(S.day)) {
    if (S.hour >= 8 && S.hour < 17.5) {
      S.nextCust -= dtH;
      if (S.nextCust <= 0 && S.orders.length < 4 && !custs.some(c => c.type === 'new' && c.state !== 'out')) { const offer = makeOffer(); if (offer && spawnCust('new', offer)) S.nextCust = J.seated ? rand(0.6, 1.3) : rand(1.0, 2.0); }
    }
    if (!J.seated) for (const o of S.orders) if (o.dueDay <= S.day && !o.visited && S.hour >= o.pickupHour && S.hour < 19 && queue().length < 3) {
      o.visited = true; spawnCust('pickup', { orderId: o.id, name: o.name, look: o.look });
    }
  }
  for (const c of [...custs]) {
    if (c.path.length) {
      const [tx, tz] = c.path[0], dx = tx - c.x, dz = tz - c.z, d = Math.hypot(dx, dz), step = 2.5 * dt;
      if (d <= step) { c.x = tx; c.z = tz; c.path.shift(); if (c.state === 'in' && c.path.length === 1) { sfx(1320, 0.5, 'sine', 0.06); sfx(1760, 0.6, 'sine', 0.04); } }
      else { c.x += dx / d * step; c.z += dz / d * step; c.g.rotation.y = Math.atan2(dx, dz); }
      c.phase += dt * 9; animPerson(c.g, c.phase, 1);
    } else if (c.state === 'in') { c.state = 'wait'; c.g.rotation.y = Math.PI; animPerson(c.g, 0, 0); }
    else if (c.state === 'toSeat') { c.state = 'seated'; c.sit = true; c.g.rotation.y = J.P.seats[c.seat][2]; animPerson(c.g, 0, 0); c.g.userData.legL.rotation.x = c.g.userData.legR.rotation.x = -1.5; }
    else if (c.state === 'out') { removeCust(c); continue; }
    else if (c.state === 'seated') {
      const o = order(c.orderId);
      if (!o) leave(c);
      else if (S.hour > o.dueHour) { toast(`${c.name} got tired of waiting and left.`); dropOrder(o); addRep(-3); sfx(200, 0.3, 'sawtooth', 0.05, -90); leave(c, false); sync(); }
    } else if (c.slot === 0) {
      c.patience -= dtH;
      if (c.patience <= 0) {
        toast(`${c.name} got tired of waiting and left.`); addRep(-2);
        if (c.type === 'pickup') { const o = order(c.orderId); if (o) o.visited = false, o.pickupHour = S.hour + 1.5; }
        leave(c, false);
      }
    }
    c.g.position.set(c.x, c.sit ? -0.25 : groundY(c.x, c.z), c.z);
  }
}

// ---------- day and night ----------
// Reset the things that start fresh every morning.
function dayReset(c, forced) {
  c.hour = 6; c.health = clamp((c.health ?? 100) + (forced ? 20 : c.hunger < 15 ? 30 : 50), 0, 100); c.hunger = Math.max(12, c.hunger - 22); c.hearth = 0;
  c.chores = {}; c.eggsReady = 3; c.dust = [1, 1, 1, 1]; c.fuel = 0; c.shopOpen = false; c.market = false; c.nextCust = rand(0.3, 0.9);
  c.today = { earned: 0, done: 0, lost: 0 }; c.carry = null;
  if (JOBS[c.job].seated) c.orders = [];
  for (const o of c.orders) { o.visited = false; if (o.where === 'hand') o.where = 'shelf'; if (o.dueDay < c.day) o.dueDay = c.day; }
  c.stamp = c.day;
}
function endDay(forced, atInn) {
  if (sleeping) return; sleeping = true;
  mini = busy = null; stopMini(); $('mini').style.display = $('busy').style.display = 'none';
  $('fade').style.opacity = 1; sfx(330, 0.6, 'sine', 0.06, -150);
  setTimeout(() => {
    const lines = [];
    if (forced) lines.push('You stayed up far too late, and fell asleep on your feet!');
    if (S.sick) lines.push(`${nurse()} looks after you all through the night.`);
    if (S.job === 'smith' && S.chores.open && !weekend(S.day)) { const n = 3 + Math.floor(rand(0, 5)); S.coins += n; S.today.earned += n; S.total.earned += n; lines.push(`Lijsbet sold nails and horseshoes in the front shop: <b>+${n} 🪙</b>`); }
    if (atInn) lines.push('You slept in a soft bed at the Swan, and breakfast was waiting when you woke.');
    if (S.shopOpen) { S.shopOpen = false; if (S.food.bread > 0) { S.food.bread--; lines.push(`You forgot to close the ${J.shop}. Mice crept in and ate a loaf of bread!`); } }
    let missed = 0;
    if (!weekend(S.day) && !J.seated) for (const o of [...S.orders]) if (o.dueDay <= S.day && !o.visited) { missed++; orderLate(o); }
    if (missed) lines.push(`${missed} customer${missed > 1 ? 's' : ''} came by, but ${missed > 1 ? 'their orders were' : 'the order was'} not ready.`);
    const t = S.today, d = S.day + 1;
    openDlg(`<div class="big">🌙</div><h2>Good night!</h2>${WD[wd(S.day)]}, day ${S.day} is over.
      <table><tr><td>Coins earned today</td><td><b>${t.earned} 🪙</b></td></tr><tr><td>Orders handed over</td><td><b>${t.done}</b></td></tr>
      <tr><td>Your stars</td><td><b>${stars()}</b></td></tr></table>${lines.join('<br>')}${lines.length ? '<br>' : ''}
      Tomorrow is <b>${WD[wd(d)]}</b>${weekend(d) ? '. Market day! The stalls sell food and gifts.' : '.'}`,
      [{ label: 'Wake up <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Space'], fn: () => newDay(forced, atInn) }]);
  }, AUTO ? 0 : 700);
}
function newDay(forced, atInn) {
  // The bots had a day at work too.
  for (const k of JOB_KEYS) if (k !== S.job) {
    const c = V.chars[k];
    if (!weekend(V.day)) { const n = Math.floor(rand(3, 11)); c.coins += n; c.total.earned += n; c.total.made++; c.rep = clamp(c.rep + pick([-1, 0, 0, 1, 1]), 15, 90); }
  }
  S.day++; V.day = S.day; V.hour = 6; dayReset(S, forced);
  if (atInn) { S.hunger = Math.min(100, S.hunger + 45); S.health = Math.min(100, S.health + 10); }
  const wasSick = S.sick; S.sick = wasSick && S.health < 40;
  [...custs].forEach(removeCust);
  wakeAt(atInn);
  sleeping = false; $('fade').style.opacity = 0; sync(); save();
  jingle([523, 659, 784, 659, 1047], 0.13, 'sawtooth', 0.04);
  toast(`Good morning! It is ${WD[wd(S.day)]}.`, 1);
  if (S.sick) { toBed(); sickDlg(`You are still poorly this morning. ${nurse()} is here with breakfast.`); }
  else if (wasSick) toast('A good long sleep, and you feel well again!', 1);
}
function wakeAt(atInn) {
  const [x, z] = atInn ? [16.1, 3.0] : J.start;
  pl.x = x; pl.z = z; pl.level = atInn ? 1 : (J.startLevel | 0); pl.rot = 1.2; wasHome = inHome(); snapCam();
}
function winScreen() {
  jingle([523, 659, 784, 1047, 784, 1047, 1319], 0.14);
  openDlg(`<div class="big">👑${J.emoji}</div><h2>Master ${cap(J.title)}!</h2>${J.words.master}
    <table><tr><td>Days it took</td><td><b>${S.day}</b></td></tr><tr><td>Orders finished</td><td><b>${S.total.made}</b></td></tr><tr><td>Score: coins earned</td><td><b>${S.total.earned} 🪙</b></td></tr></table>`,
    [{ label: 'Keep playing', keys: ['Enter', 'KeyE'] }, { label: 'Pick another villager', plain: 1, fn: toMenu }]);
}
function loseScreen() {
  if (mode !== 'play') return;
  mode = 'over';
  const job = S.job, old = S;
  V.chars[job] = { ...newChar(job), day: V.day, stamp: V.day, met: 1 }; save();
  jingle([392, 330, 262, 196], 0.2, 'sawtooth', 0.05);
  openDlg(`<div class="big">🚪</div><h2>The ${J.shop} has closed</h2>${J.words.lost}
    <table><tr><td>Days you lasted</td><td><b>${old.day}</b></td></tr><tr><td>Orders finished</td><td><b>${old.total.made}</b></td></tr><tr><td>Score: coins earned</td><td><b>${old.total.earned} 🪙</b></td></tr></table>`,
    [{ label: 'Start again', keys: ['Enter', 'KeyE'], fn: () => start(job) }, { label: 'Menu', plain: 1, keys: ['Escape'], fn: toMenu }]);
}

// What should the player do next? Shown at the top, and marked with the yellow diamond.
// Returns [text, [x, z], level].
function choreGoal(k) {
  const P = J.P, me = S.job;
  if (k === 'water') return [me === 'stable' ? 'Draw water at the well for the trough' : 'Fetch water from the well', P.well];
  if (k === 'fire') return me === 'cobbler' ? ['Chop firewood in the yard', P.chop] : me === 'smith' ? (have('coal') ? ['Light the forge', P.forge] : ['Order charcoal at your supply chest', P.chest]) : ['Light the kitchen fire', P.hearth];
  if (k === 'eggs') return S.eggsReady ? ['Collect the eggs from the hens', P.coop] : null;
  if (k === 'eat') {
    if (me === 'cobbler' && S.food.egg && S.fuel > 0 && S.water && !S.food.meal) return ['Cook breakfast at the fire', P.hearth];
    return hasFood() ? ['Eat breakfast at the table', P.table] : S.hunger < 60 ? ['No food at home! Buy bread from the baker', W.stalls.find(s => s.key === 'baker').pos] : null;
  }
  if (k === 'sweep') { const d = S.dust.findIndex(Boolean); return d >= 0 && !weekend(S.day) ? [J.words.dust, P.dust[d]] : null; }
  return null;
}
// The first thing you have run out of, and where to get more of it.
function missing() {
  for (const o of S.orders) {
    if (o.state === 'done') continue;
    const m = o.state === 'todo' ? { [J.raw]: K(o).raw } : J.steps[nextStep(o)].mats?.(o) ?? {};
    const k = Object.keys(m).find(k => have(k) + (S.basket[k] ?? 0) < m[k]);
    if (k) return k;
  }
  if (J.seated) return ['cider', 'bread', 'cheese', 'cabbage'].find(k => have(k) + (S.basket[k] ?? 0) < 1);
  return null;
}
function shopFor(k) {
  const n = ITEM[k].n.toLowerCase(), j = JOB_KEYS.find(j => j !== S.job && JOBS[j].sells?.includes(k));
  if (k === 'water') return ['Fetch water from the well', J.P.well];
  if (J.supplies?.includes(k)) return [`You need ${n}. Order some at your supply chest`, J.P.chest];
  if (j) return awake() ? [`You need ${n}. Buy some ${j === 'smith' ? 'at the smithy' : `from ${JOBS[j].name} the ${JOBS[j].title}`}`, j === 'smith' && !weekend(S.day) && S.hour >= 7 && S.hour < 18 ? [27.3, 3.7] : [npcT[j].x, npcT[j].z]] : [`You need ${n}, but ${JOBS[j].name} is asleep. Try tomorrow`, null];
  const st = W.stalls.find(s => s.key !== 'peddler' && STALL[s.key].items.includes(k)), ped = W.stalls.find(s => s.key === 'peddler');
  if (st?.open) return [`You need ${n}. Buy some at the market`, st.pos];
  if (ped.open && J.peddler.includes(k)) return [`You need ${n}. Buy some from the peddler's cart`, ped.pos];
  return [`You need ${n}. The market sells it on Saturday and Sunday`, null];
}
function goal() {
  const c = S.carry, o = held(), P = J.P;
  if (fight) return [fight.practice ? 'Practice fight: knock your rival down!' : 'Win the fight for the prize!', null];
  if (S.sick) return ['Rest in bed until you feel better', null];
  if (c?.t === 'bucket') return S.job === 'stable' ? ['Pour the water into the trough', P.trough] : ['Pour the water into the barrel', P.barrel];
  if (c?.t === 'wood') return ['Put the wood on the fire', P.hearth];
  const waiting = custs.find(x => x.state === 'wait' && x.slot === 0);
  if (o) {
    if (o.state === 'done') {
      if (J.seated) { const g = custs.find(x => x.orderId === o.id && x.state !== 'out'); return g ? [`Carry it to ${g.name}`, P.seats[g.seat]] : [J.words.put, P.shelf]; }
      return waiting?.orderId === o.id ? [`${waiting.name} is here for it. Go to the counter`, P.counter] : [J.words.put, P.shelf];
    }
    const st = J.steps[nextStep(o)], miss = lacks(st.mats?.(o) ?? {});
    if (st.needsFire && S.fuel <= 0) return [st.needsFire, P.forge ?? P.hearth];
    if (miss.length) return [`You are out of ${miss.join(' and ')}. ${J.words.put}`, P.shelf];
    return [`${st.verb} at the ${st.place}`, st.pos, st.level];
  }
  if (waiting) return ['A customer is waiting', P.counter];
  const we = weekend(S.day), ch = S.chores;
  if (!S.shopOpen && !ch.open && S.hour < 18) {
    for (const [k] of J.chores) if (!ch[k]) { const g = choreGoal(k); if (g) return g; }
    if (!we && S.hour < 18.5) return [`Open the ${J.shop}`, P.door];
  }
  if (Object.keys(S.basket).length) return J.drop ? ['Carry your shopping to the smithy', J.drop] : ['Carry your shopping home', J.start, J.startLevel];
  if (we && !S.market) return ['Walk to the market for food and gifts', [MARKET.x - 3, MARKET.z]];
  if (S.shopOpen && S.hour >= 18) return [`Close the ${J.shop} for the night`, P.door];
  const ready = x => { const st = J.steps[nextStep(x)]; return !lacks(st.mats?.(x) ?? {}).length; };
  const wip = S.orders.find(x => x.where === 'shelf' && (x.state === 'wip' ? ready(x) : J.seated));
  if (wip) return [S.job === 'stable' ? `Lead ${wip.name}'s horse out of its stall` : `Work on the ${desc(wip).toLowerCase()}`, P.shelf];
  const todo = S.orders.find(x => x.state === 'todo');
  if (todo && have(J.raw) >= K(todo).raw) return [`Start the ${desc(todo).toLowerCase()}: take ${ITEM[J.raw].n.toLowerCase()}`, P.rack];
  const gone = missing();
  if (gone && !S.shopOpen) return shopFor(gone);
  if (!S.shopOpen && (S.hour >= 18 || (we && S.hour >= 10))) {
    if (S.hunger < 65 && hasFood()) return ['Eat supper at the table', P.table];
    return S.room === S.day && S.job !== 'inn' ? ['Go to your rented bed at the Swan inn', JOBS.inn.P.guestBed, 1] : ['Go to bed', P.bed, J.bedLevel];
  }
  if (S.hunger < 30) return hasFood() ? ['You are hungry. Eat at the table', P.table] : ['You are hungry! Buy bread from the baker, or eat at the inn', W.stalls.find(s => s.key === 'baker').pos];
  if (gone) return shopFor(gone);
  if (S.shopOpen) return [S.hour < 8 ? 'Customers come from 8 in the morning' : 'Wait for customers', null];
  return [we ? 'Enjoy your day off. Visit the market, or fight in the tournament at the arena!' : 'Rest until evening', null];
}

function drawHud() {
  const we = weekend(S.day), ch = S.chores, night = S.hour < 6 || S.hour >= 19;
  $('clock').innerHTML = `${night ? '🌙' : S.hour < 8 || S.hour > 17 ? '🌅' : '☀️'} ${WD[wd(S.day)]} · ${clock(S.hour)}
    <small>${J.emoji} ${J.name} the ${J.title} · Day ${S.day}<br>${cap(J.shop)} is <span class="${S.shopOpen ? 'open' : 'closed'}">${S.shopOpen ? 'OPEN' : 'CLOSED'}</span>${we ? ' · Market day' : ''}</small>`;
  const li = (k, t) => `<div class="${ch[k] ? 'done' : ''}">${ch[k] ? '☑' : '☐'} ${t}</div>`;
  $('todo').innerHTML = S.hour >= 17.5 || (ch.open && !we)
    ? `<b>${S.hour >= 17.5 ? 'Evening' : 'Work day'}</b>${we || S.hour >= 17.5 ? '' : `<div>☐ ${J.words.work}</div>`}${we ? '' : li('close', `Close the ${J.shop}`)}${li('supper', 'Eat supper')}<div>☐ Go to bed</div>`
    : `<b>Morning chores</b>${J.chores.filter(([k]) => !(we && k === 'sweep')).map(([k, t]) => li(k, t)).join('')}`
      + (we ? `<div class="${S.market ? 'done' : ''}">${S.market ? '☑' : '☐'} Go to the market</div>` : li('open', `Open the ${J.shop}`));
  const bar = (v, c) => `<div class="bar"><i style="width:${clamp(v, 0, 100)}%;background:${v < 25 ? '#d0342c' : c}"></i></div>`;
  $('stats').innerHTML = `<span class="coins">🪙 ${S.coins}</span> &nbsp; <span style="color:#b8860b;font-size:20px">${stars()}</span>
    ${bar(S.rep, '#e0a92e')}🍞 Food${bar(S.hunger, '#6fae4f')}❤️ Health${bar(S.health, '#e0566f')}`;
  $('orders').innerHTML = S.orders.map(o => {
    const mine = S.carry?.id === o.id, late = o.late || o.dueDay < S.day || (J.seated && S.hour > o.dueHour - 0.7);
    const next = o.state === 'done' ? '✅ Ready!' : o.state === 'todo' ? `Start: take ${ITEM[J.raw].n.toLowerCase()}` : 'Next: ' + J.steps[nextStep(o)].verb.toLowerCase();
    return `<div class="o panel ${o.state === 'done' ? 'ready' : late ? 'late' : ''} ${mine ? 'mine' : ''}"><b>${K(o).icon ?? J.icon} ${desc(o)}</b><br>for ${o.name} · ${J.seated ? 'wants it' : 'due'} ${dueText(o)}<br>${next}</div>`;
  }).join('');
  const it = (n, v) => `<span class="${v ? '' : 'zero'}">${n} ${v}</span>`;
  const f = S.food, bk = Object.keys(S.basket), gifts = Object.keys(ITEM).filter(k => ITEM[k].gift && have(k) > 0), keeps = Object.keys(ITEM).filter(k => ITEM[k].keep && have(k) > 0);
  const foods = ['bread', 'egg', 'cheese', 'cabbage', 'apple', 'milk', 'honey'].filter(k => f[k] > 0 || k === 'bread').map(k => it(ITEM[k].n, f[k]));
  if (f.meal) foods.push('Hot meals ' + f.meal); if (f.broth) foods.push('Broth ' + f.broth);
  if (S.job === 'cobbler' || S.job === 'stable') foods.push(it('Water', S.water));
  $('stock').innerHTML = `${J.show.map(k => it(ITEM[k].n, have(k))).join(' · ')}<br>${foods.join(' · ')}`
    + (keeps.length ? `<br>⚔️ Yours to keep: ${keeps.map(k => `${ITEM[k].n} ${have(k)}`).join(', ')}` : '')
    + (gifts.length ? `<br>🎁 Gifts: ${gifts.map(k => `${ITEM[k].n} ${have(k)}`).join(', ')}` : '')
    + (bk.length ? `<br>🧺 In your basket: ${bk.map(k => `${ITEM[k].n} ${S.basket[k]}`).join(', ')}` : '');
  const g = goal(); $('goal').textContent = g ? '➜ ' + g[0] : '';
  drawHud.goal = g;
}

// ---------- start, menu, pause ----------
function start(job) {
  dropFight(); [...custs].forEach(removeCust);
  V = (TESTING ? null : loadVillage()) ?? V ?? newVillage();
  S = V.chars[job] = fixChar(V.chars[job] ?? {}, job); J = JOBS[job];
  const first = !S.met; S.met = 1;
  S.day = V.day; S.hour = V.who === job || V.who === null ? (V.hour ?? S.hour) : Math.max(6, V.hour ?? 6); V.who = job;
  if (S.stamp !== V.day) dayReset(S, false);
  if (J.seated) S.orders = [];
  for (const o of S.orders) { o.visited = false; if (o.where === 'hand') o.where = 'shelf'; }
  S.carry = null;
  mode = 'play'; dlg = mini = busy = null; stopMini(); sleeping = false;
  $('dlgWrap').classList.remove('on'); $('mini').style.display = $('busy').style.display = 'none';
  $('menu').classList.add('hidden'); $('hud').classList.add('on'); $('fade').style.opacity = 0;
  scene.remove(player); player = makePerson(J.look); scene.add(player);
  wakeAt(false);
  if (S.sick) toBed();
  sync(); save();
  if (!first && !S.arenaTold) { S.arenaTold = 1; setTimeout(() => toast('🏟️ New! Walk under the ARENA arch at the west end of the street and win sword fights for coins!', 1), 1200); }
  if (first) openDlg(`<div class="big">${J.emoji}</div><h2>Good morning, ${J.name}!</h2>It is the year 1500, in the little Dutch village of <b>Lindendijk</b>. You are the village <b>${J.title}</b>. ${J.words.intro}<br><br>
    Every job is done with your own hands, so take care! Follow the <b style="color:#b8860b">yellow marker</b>.`,
    [{ label: 'Let\'s go! <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Space', 'Escape'] }]);
  else if (S.sick) sickDlg(`You are still sick in bed. ${nurse()} is looking after you.`);
}
function toMenu() {
  dropFight();
  if (mode === 'play' && S) { V.hour = S.hour; save(); }
  mode = 'menu'; dlg = null; $('dlgWrap').classList.remove('on');
  $('menu').classList.remove('hidden'); $('hud').classList.remove('on');
  const v = TESTING ? V : loadVillage();
  $('chars').innerHTML = '';
  for (const k of JOB_KEYS) {
    const Jk = JOBS[k], c = v?.chars[k], el = document.createElement('button'); el.className = 'char' + (v?.who === k ? ' me' : '');
    el.innerHTML = `<span class="em">${Jk.emoji}</span><b>${Jk.name}</b><i>the ${Jk.title}</i><small>${Jk.blurb}</small>
      <span class="st">${c ? `🪙 ${c.coins} &nbsp;<span style="color:#b8860b">${stars(c.rep)}</span>` : ''}</span><span class="tag">${v?.who === k ? 'You, last time' : v ? 'Played by a bot' : 'New'}</span>`;
    el.onclick = () => start(k); $('chars').append(el);
  }
  $('day').textContent = v ? `Your village: day ${v.day}, ${WD[wd(v.day)]}. It is saved every morning.` : 'A brand new village. It is saved every morning.';
  $('btnNew').style.display = v ? '' : 'none';
}
$('btnNew').onclick = () => openDlg('<h2>Start a new village?</h2>Everybody starts again from day 1. Your old village will be gone.', [
  { label: 'Yes, a new village', fn: () => { try { localStorage.removeItem(SAVE); localStorage.removeItem(OLD_SAVE); } catch { /* fine */ } V = null; toMenu(); } },
  { label: 'No, keep it', plain: 1, keys: ['Escape'], fn: toMenu }]);
function pauseDlg() {
  openDlg(`<h2>Paused</h2>You are ${J.name} the ${J.title}. The village is saved every morning when you wake up.`, [
    { label: 'Keep playing', keys: ['Escape', 'Enter', 'KeyE'] }, { label: 'Menu: pick another villager', plain: 1, fn: toMenu }]);
}

// How far the camera can pull back from (fx, fy, fz), going the way (dx, dy, dz), before it would poke into a
// building. Every house, shop, stall and mill counts, with a little room to spare for roofs that stick out.
function clearArm(fx, fy, fz, dx, dy, dz, want) {
  let best = want;
  for (const s of W.solids) {
    let m = 0.5;
    if (fx > s[0] - m && fx < s[2] + m && fz > s[1] - m && fz < s[3] + m && fy < s[4]) m = 0;      // you are standing right against its wall
    let t0 = 0, t1 = best, miss = false;
    for (const [p, d, lo, hi] of [[fx, dx, s[0] - m, s[2] + m], [fy, dy, -2, s[4]], [fz, dz, s[1] - m, s[3] + m]]) {
      if (Math.abs(d) < 1e-6) { if (p < lo || p > hi) { miss = true; break; } continue; }
      let u = (lo - p) / d, w = (hi - p) / d; if (u > w) [u, w] = [w, u];
      t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) { miss = true; break; }
    }
    if (!miss && t0 < best) best = t0;
  }
  return best;
}

function collide(p, r = 0.35) {
  for (const [x1, z1, x2, z2, lv] of W.colliders) {
    if (lv !== undefined && lv !== p.level) continue;
    const cx = clamp(p.x, x1, x2), cz = clamp(p.z, z1, z2), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
    else { const l = p.x - x1, rr = x2 - p.x, t = p.z - z1, b = z2 - p.z, m = Math.min(l, rr, t, b);
      if (m === l) p.x = x1 - r; else if (m === rr) p.x = x2 + r; else if (m === t) p.z = z1 - r; else p.z = z2 + r; }
  }
  if (!p.level) for (const [x, z, rad] of W.rounds) {        // tree trunks, ponds, haystacks
    const dx = p.x - x, dz = p.z - z, m = rad + r, d2 = dx * dx + dz * dz;
    if (d2 < m * m && d2 > 1e-8) { const d = Math.sqrt(d2); p.x = x + dx / d * m; p.z = z + dz / d * m; }
  }
  p.x = clamp(p.x, WORLD.x1 + 0.5, WORLD.x2 - 0.5); p.z = clamp(p.z, WORLD.z1 + 0.5, WORLD.z2 - 0.5);      // the fence at the far border
}

// Nobody walks through anybody. Whoever you walk into is pushed a little, you are pushed back, and they tell you
// how they feel about it. While your hands are busy at your work, you stand firm and everybody steps round you.
function bumpActors(firm) {
  for (const a of ACTORS) {
    if (!a.on || (a.level | 0) !== pl.level) continue;
    const dx = pl.x - a.x, dz = pl.z - a.z, m = a.r + 0.33, d2 = dx * dx + dz * dz;
    if (d2 >= m * m) continue;
    const d = Math.sqrt(d2), nx = d > 1e-3 ? dx / d : -Math.sin(pl.rot), nz = d > 1e-3 ? dz / d : -Math.cos(pl.rot), pen = m - d, give = firm ? 1 : a.give;
    if (give > 0) a.push?.(-nx * pen * give, -nz * pen * give);
    if (!firm) { pl.x += nx * pen * (1 - give); pl.z += nz * pen * (1 - give); }
    const hit = -(pl.vx * nx + pl.vz * nz);          // how fast you were going at them
    if (hit > 0.7) a.bump?.(hit, nx, nz);
  }
}

// ---------- one step of the game ----------
function play(dt) {
  if (fight) return fightStep(dt);       // the clock stands still while you are in the ring
  const dtH = dt / HOUR_SEC;
  S.hour += dtH;
  S.hunger = Math.max(0, S.hunger - dtH * 5.2);
  S.health -= dtH * ((S.hunger <= 0 ? 9 : 2.2) + (S.hour > 22 ? 6 : 0));     // a long day wears you down; going hungry or staying up late is worse
  if (S.fuel > 0) S.fuel -= dtH;
  if (S.hearth > 0) S.hearth -= dtH;
  if (S.hour >= 23.98) return endDay(true);
  if (S.sick) return sickDlg(`${nurse()} is looking after you.`);
  if (S.health <= 0) return getSick();
  // the church bell rings the hours
  const hr = Math.floor(S.hour);
  if (hr !== play.hr) { if (play.hr !== undefined && hr >= 7 && hr <= 21) for (let i = 0; i < (hr === 12 ? 3 : 1); i++) setTimeout(() => { sfx(392, 2.2, 'sine', 0.035); sfx(786, 1.4, 'sine', 0.012); }, i * 1100); play.hr = hr; }
  updateCusts(dt, dtH);

  let prompt = null;
  pl.moving = 0; pl.vx = pl.vz = 0;
  if (mini) {
    const r = updateMini(dt); if (r) endMini(r);
  } else if (busy) {
    busy.t += dt; busy.tick -= dt; $('busyFill').style.width = Math.min(100, busy.t / busy.sec * 100) + '%';
    if (busy.tick <= 0) { busy.tick = 0.32; pl.swing = 1; busy.snd === 'sweep' ? noise(0.2, 0.07, 2400) : busy.snd === 'bubble' ? sfx(rand(200, 400), 0.1, 'sine', 0.05, 200) : busy.snd === 'munch' ? noise(0.08, 0.08, 500) : sfx(rand(300, 340), 0.12, 'sawtooth', 0.02, 60); }
    if (busy.t >= busy.sec) { const b = busy; busy = null; $('busy').style.display = 'none'; b.done(); }
  } else {
    // W A S D (or the arrow keys) walk you up, left, down and right on the screen. You turn to face the way you walk.
    const ax = axisX() || (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0), ay = axisY(), key = Math.round(ax * 2) + ',' + Math.round(ay * 2);
    if (steerLock && steerLock.key !== key) steerLock = null;
    steerYaw = steerLock ? steerLock.yaw : cam.yaw; steerKey = key;
    if (ax || ay) stopWalk();                // any walking key (or the thumb stick) takes over from a click
    const auto = !(ax || ay) && walkStep(dt);
    if (ax || ay || auto) {
      let mx = auto ? auto[0] : Math.cos(steerYaw) * ax - Math.sin(steerYaw) * ay, mz = auto ? auto[1] : -Math.sin(steerYaw) * ax - Math.cos(steerYaw) * ay;
      const l = Math.hypot(mx, mz); mx /= l; mz /= l;
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const sp = (run ? 6.6 : 4.3) * (S.hunger <= 0 ? 0.6 : 1);
      if (run && S.shoes < S.day) S.health -= dtH * 3;
      pl.x += mx * sp * dt; pl.z += mz * sp * dt; pl.vx = mx * sp; pl.vz = mz * sp; collide(pl); autoStairs();
      pl.rot += wrapAngle(Math.atan2(mx, mz) - pl.rot) * Math.min(1, dt * 12);
      pl.moving = run ? 1.4 : 1; pl.phase += dt * (run ? 13 : 9.5);
      if (Math.sin(pl.phase) > 0.96 && !pl.stepped) { noise(0.04, 0.025, indoors() ? 300 : 1200); pl.stepped = 1; } else if (Math.sin(pl.phase) < 0) pl.stepped = 0;
    }
    prompt = nearThing();
    if (prompt?.act && wasPressed('KeyE', 'Space')) {
      pl.rot = Math.atan2(prompt.thing.x - pl.x, prompt.thing.z - pl.z); prompt.act(); prompt = null;
    } else if (wasPressed('Escape')) pauseDlg();
  }
  $('prompt').innerHTML = prompt ? (prompt.act ? `${touch.on ? '👆' : '<kbd>E</kbd>'} ${prompt.t}` : prompt.t) : '';
  touchUse(!!prompt?.act);
  $('prompt').className = 'panel' + (prompt && !prompt.act ? ' no' : '');
  if (!sleeping && !S.sick) { bumpActors(!!(mini || busy || dlg)); collide(pl); }

  const home = inHome();
  if (home && !wasHome) unloadBasket();
  wasHome = home;
  if (S.health < 25 && !play.weak) { play.weak = 1; toast('You feel weak and dizzy. Eat a hot meal and rest, or you will get sick!'); sfx(220, 0.4, 'sine', 0.06, -60); } else if (S.health > 40) play.weak = 0;
  if (S.hunger <= 0 && !play.warned) { play.warned = 1; toast('You are very hungry! Eat something.'); } else if (S.hunger > 20) play.warned = 0;
}

// The bots go through the motions of their day, and the horses stand in their stalls or follow you.
function villagers(dt, hour) {
  const up = hour >= 6.5 && hour < 21, menu = mode !== 'play', we = !menu && weekend(S.day), meSmith = !menu && S.job === 'smith';
  for (const k of JOB_KEYS) {
    const g = npcs[k], n = JOBS[k].npc;
    if (!menu && k === S.job) { g.visible = false; continue; }
    const s = k === 'smith' ? bramSpot(hour, we) : up ? { x: n.pos[0], z: n.pos[1], rot: n.rot } : null;
    placeFolk(g, s, 1, n.pos[0]);
    if (k === 'smith') { npcT.smith.x = s.x; npcT.smith.z = s.z; }
  }
  for (const k in FOLK) {
    const f = FOLK[k], s = folkSpot(k, hour, we, meSmith); placeFolk(f.g, s, f.s ?? 1, f.seed);
    f.t.level = s && !s.lie ? (s.level | 0) : -1; if (s) { f.t.x = s.x; f.t.z = s.z; }
  }
  healer.visible = !menu && S.sick && !meSmith && !sleeping;
  if (healer.visible) { const [x, z] = J.P.bed, [bx, bz] = J.P.bedAt; placeFolk(healer, { x, z, rot: Math.atan2(bx - x, bz - z) }, 1, 2); healer.position.y = J.bedLevel ? UP_Y : 0; healer.visible = true; }
  patrons.forEach((g, i) => { g.visible = hour > 10 && hour < 21.5 && (mode === 'menu' || S?.job !== 'inn'); g.userData.armR.rotation.x = -0.9 - Math.max(0, Math.sin(time * 0.7 + i * 2.2)) * 1.3; g.userData.armL.rotation.x = -0.5; });
  const fireOn = menu ? up : null, work = !we && hour >= 7 && hour < 18;
  W.shops.setForge(fireOn ?? (meSmith ? S.fuel > 0 : work), time, work && (!meSmith || S.fuel > 0), W.night);
  W.shops.homeFire.visible = fireOn ?? (meSmith ? S.hearth > 0 : up);
  W.shops.innFire.visible = fireOn ?? (S.job === 'inn' ? S.fuel > 0 : true);
  for (const h of horses.values()) {
    let tx, tz, trotting = false;
    if (h.follow) { tx = pl.x - Math.sin(pl.rot) * 2.0; tz = pl.z - Math.cos(pl.rot) * 2.0; } else [tx, tz] = W.shops.horseSpots[h.slot];
    const dx = tx - h.x, dz = tz - h.z, d = Math.hypot(dx, dz);
    if (d > 0.25) { const sp = Math.min(d * 3, 7) * dt; h.x += dx / d * sp; h.z += dz / d * sp; h.rot += wrapAngle(Math.atan2(dx, dz) - h.rot) * Math.min(1, dt * 6); trotting = true; }
    else if (!h.follow) h.rot += wrapAngle(0 - h.rot) * Math.min(1, dt * 3);
    if (trotting) h.ph += dt * 9;
    h.actor.x = h.x; h.actor.z = h.z; h.actor.on = !h.follow && !trotting;
    trot(h.g, h.ph, trotting ? 0.5 : 0); h.g.position.set(h.x, 0, h.z); h.g.rotation.y = h.rot + (trotting ? 0 : Math.sin(time * 0.4 + h.slot * 2) * 0.12);
  }
}

let last = performance.now();
function frame(now) { requestAnimationFrame(frame); tick(now); }
function tick(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; time += dt;

  if (dlg) { pl.vx = pl.vz = 0; dlg.btns.forEach((b, i) => { if (dlg && b.keys && wasPressed(...b.keys)) pressDlg(i); }); }
  else if (mode === 'play' && !sleeping) play(dt);
  if (!dlg) talkTo = null;
  if (walk && (mode !== 'play' || dlg || mini || busy || fight || sleeping)) stopWalk();
  if (walkMark.visible) { const u = walkMark.userData, k = 1 + Math.sin((u.t += dt) * 7) * 0.12; u.ring.scale.set(k, k, 1); }
  if (touch.on) touchContext(mode !== 'play' || dlg || sleeping || busy ? '' : mini ? 'mini' : fight ? 'fight' : 'walk');
  if (fight && !mini && !dlg) cam.look += ((keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0)) * dt * 1.8;      // in the ring the arrows turn the view

  const menu = mode === 'menu', hour = menu || !S ? 9.5 + Math.sin(time * 0.05) * 2 : S.hour;
  const homeFire = !menu && S.job === 'cobbler' ? S.fuel > 0 : hour >= 6.5 && hour < 21;
  W.update(dt, time, hour, S ? weekend(S.day) : false, menu ? [] : [pl, ...custs], homeFire, !menu && indoors(), menu ? null : pl);
  villagers(dt, hour); ARN.update(dt, time, hour, menu ? 0 : pl.x, menu ? 0 : pl.z);
  W.playerSpeed = menu ? 0 : Math.hypot(pl.vx, pl.vz);
  PEOPLE.update(dt, { t: time, hour, we: S ? weekend(S.day) : false, day: S?.day ?? 0, me: menu ? null : pl, quiet: menu || !!(dlg || mini || busy || fight || sleeping), talkTo });
  for (const v of PEOPLE.list) { const th = v.thing; th.x = v.x; th.z = v.z; th.level = v.on ? 0 : -1; }
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.life -= dt; b.vy -= 9 * dt; b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt;
    if (b.life <= 0) { scene.remove(b.m); b.m.geometry.dispose(); bits.splice(i, 1); }
  }

  // you
  pl.swing = Math.max(0, pl.swing - dt * 4);
  const gy = pl.level ? UP_Y : groundY(pl.x, pl.z);
  const leading = S?.job === 'stable' && S.carry?.t === 'item';
  if (S?.sick && mode === 'play') {          // sick in bed, flat on your back
    const [bx, bz] = J.P.bedAt, d = J.bedDir ?? -1;
    player.rotation.set(d * Math.PI / 2, d > 0 ? Math.PI : 0, 0); player.position.set(bx, gy + 0.93, bz - d * 0.9); animPerson(player, 0, 0);
  } else {
    player.position.set(pl.x, gy, pl.z); player.rotation.set(0, pl.rot, 0);
    animPerson(player, pl.phase, pl.moving ? 1 : 0, mini || busy ? 'work' : S?.carry && !leading ? 'carry' : null, Math.sin(pl.swing * Math.PI));
    if (fight) fightPose(dt);
  }
  player.visible = !menu && !(cam.view === cam.out && cam.near < 1.0);      // never look out through the back of your own head

  // the camera, and the roofs that lift off when you are indoors
  const focus = new THREE.Vector3(pl.x, cam.lift + gy, pl.z);
  if (menu) {
    const a = Math.sin(time * 0.08) * 0.8; camera.position.set(Math.sin(a) * 19, 7.5, 3 + Math.cos(a) * 19); camera.lookAt(0, 4.4, 3);
    W.view(null); focus.set(3, 0, 3);
    fadeForest(null, null, dt);
  } else {
    const v = camView(), ease = Math.min(1, dt * 3.2);
    if (v !== cam.view) {
      if (v !== cam.out && steerKey !== '0,0' && !steerLock) steerLock = { yaw: steerYaw, key: steerKey };
      if (v === cam.out) cam.soft = 0.9;       // stepping outside: the camera swoops down to you instead of jumping
      cam.view = v;
    }
    cam.soft = Math.max(0, (cam.soft ?? 0) - dt);
    // Out of doors the camera never goes into a building. With a wall close behind you it pulls in, climbs higher,
    // and (while you walk) drifts round to the side where there is more room.
    const arm = (yaw, pitch, want) => clearArm(cam.x, cam.lift + cam.y, cam.z, Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch), want);
    let room = v.dist, swing = 0;
    if (v === cam.out) {
      room = arm(cam.yaw, v.pitch, v.dist);
      if (room < 5 && pl.moving) { const l = arm(cam.yaw - 0.7, v.pitch, v.dist), r = arm(cam.yaw + 0.7, v.pitch, v.dist); if (Math.max(l, r) > room + 1.5) swing = r > l ? 0.85 : -0.85; }
    }
    if (v === cam.out) {
      // Trail behind. Only moving sideways across the screen turns the camera: walking away from it or towards it
      // leaves it be, and so does pushing against a wall. The turn has a top speed and eases in and out, so the
      // village glides by instead of spinning.
      const side = dt > 0 ? ((pl.x - cam.px) * Math.cos(cam.yaw) - (pl.z - cam.pz) * Math.sin(cam.yaw)) / dt : 0;
      cam.spin += (clamp(-side * 0.21 + swing, -1.15, 1.15) - cam.spin) * Math.min(1, dt * 3.5);
      cam.yaw = wrapAngle(cam.yaw + cam.spin * dt);
    } else {
      cam.spin = 0;
      cam.yaw += wrapAngle((v === cam.ring ? cam.look : 0) - cam.yaw) * (v === cam.ring ? Math.min(1, dt * 7) : ease);
    }
    cam.px = pl.x; cam.pz = pl.z;
    // follow a step behind, so little bumps, stairs and sudden stops never jolt the picture
    if (Math.hypot(pl.x - cam.x, pl.z - cam.z) > 7) { cam.x = pl.x; cam.z = pl.z; cam.y = gy; }
    const tug = Math.min(1, dt * 9);
    cam.x += (pl.x - cam.x) * tug; cam.z += (pl.z - cam.z) * tug; cam.y += (gy - cam.y) * Math.min(1, dt * 5);
    let pitch = v.pitch, want = S.sick ? Math.min(v.dist, 9.5) : v.dist;
    if (v === cam.out) {             // a wall close behind you? Climb, to look down over your shoulder
      if (room < 5.5) for (let p = v.pitch + 0.14; p <= 1.3; p += 0.14) { const r = arm(cam.yaw, p, v.dist); if (r > room + 0.4) { room = r; pitch = p; } if (r >= 5.5) break; }
      want = Math.max(1.1, Math.min(v.dist, room - 0.3));
    }
    cam.pitch += (pitch - cam.pitch) * ease; cam.lift += (v.lift - cam.lift) * ease;
    cam.dist += (want - cam.dist) * (want < cam.dist ? Math.min(1, dt * 9) : Math.min(1, dt * 2.2));
    focus.set(cam.x, cam.lift + cam.y, cam.z);
    // the last word: wherever the easing has got to, the lens itself stays outside the walls
    let d = cam.dist;
    if (v === cam.out && cam.soft <= 0) d = Math.max(0.8, Math.min(d, arm(cam.yaw, cam.pitch, d + 0.3) - 0.3));
    cam.near = d;
    const cp = Math.cos(cam.pitch);
    if (S.sick) { focus.x += Math.sin(cam.yaw) * 2.6; focus.z += Math.cos(cam.yaw) * 2.6; }     // keep the bed clear of the words at the bottom
    camera.position.set(focus.x + Math.sin(cam.yaw) * cp * d, focus.y + Math.sin(cam.pitch) * d, focus.z + Math.cos(cam.yaw) * cp * d);
    camera.lookAt(focus); camera.updateMatrixWorld();
    W.view(camera.position, focus, pl);
    fadeForest(camera.position, focus, dt);          // leaves that get between you and the camera thin out
    // at night you carry a candle around other people's houses
    if (inBox(JOBS.cobbler.box)) W.candleLight.position.set(2.6, 2.2, 2.6); else W.candleLight.position.set(pl.x, gy + 2.3, pl.z);
  }
  if (hash.cam) {                  // a free camera for test pictures: cam=x,y,z,lookX,lookY,lookZ
    const c = hash.cam.split(',').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); camera.updateMatrixWorld();
    if (!('cut' in hash)) W.view(null);
  }
  W.setTime(hour, focus);

  // marker and speech bubbles
  const g = mode === 'play' && !dlg ? drawHud.goal : null;
  guide.visible = !!g?.[1];
  if (guide.visible) {
    let [x, z] = g[1], lv = g[2] | 0;
    if (lv !== pl.level) { const st = (pl.level ? STAIRS.find(s => inBox(s.box)) : STAIRS.find(s => inBox(s.box, x, z))) ?? STAIRS[0]; [x, z] = pl.level ? st.top : st.foot; lv = pl.level; }   // the way there is by the stairs
    guide.position.set(x, 2.7 + (lv ? UP_Y : groundY(x, z)) + Math.sin(time * 4) * 0.25, z); guide.rotation.y = time * 2;
  }
  const v = new THREE.Vector3();
  // When the yellow marker is out of sight, an arrow near the edge of the screen points the way to it:
  // up means straight ahead, down means it is behind you.
  let lost = false;
  if (guide.visible && !mini && !fight) {
    v.copy(guide.position).project(camera);
    lost = v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.82;
    if (lost) {
      v.copy(guide.position).applyMatrix4(camera.matrixWorldInverse);
      const a = Math.atan2(v.x, -v.z), st = $('way').style;
      st.left = innerWidth / 2 + Math.sin(a) * innerWidth * 0.3 + 'px'; st.top = innerHeight * 0.52 - Math.cos(a) * innerHeight * 0.3 + 'px';
      st.transform = `translate(-50%, -50%) rotate(${a.toFixed(3)}rad) scale(${(1 + Math.sin(time * 6) * 0.12).toFixed(3)})`;
    }
  }
  $('way').style.display = lost ? 'block' : 'none';
  for (const c of custs) {
    v.set(c.x, c.sit ? 2.2 : 2.5, c.z).project(camera);
    c.b.style.left = (v.x + 1) / 2 * innerWidth + 'px'; c.b.style.top = (1 - v.y) / 2 * innerHeight + 'px';
    c.b.style.visibility = v.z < 1 && (c.state === 'wait' || c.state === 'seated' || c.b.textContent.length > 1 && c.state === 'out') ? 'visible' : 'hidden';
  }
  if (mode === 'play') { hudT -= dt; if (hudT <= 0) { hudT = 0.25; drawHud(); } }
  PEOPLE.after(dt, camera, mode === 'play' && !sleeping);          // shoves, feelings and speech bubbles
  if (!window.NORENDER) renderer.render(scene, camera);       // tests can switch drawing off while they drive the game
  endFrame();
}

// ---------- test hooks (only used when checking the game from the command line) ----------
window.G = { get S() { return S; }, get V() { return V; }, get fight() { return fight; }, pl, cam, custs: () => custs, things, start, spawnCust, makeOffer, sync, pressDlg, endDay, drawHud, PEOPLE, ACTORS, W, walkTo, clickWalk, get walk() { return walk; }, camera };
// Checks every walk on the villagers' map against every wall, fence, tree and pond. Returns the ones that are blocked.
function navTest() {
  const bad = [], R = 0.3;
  const blocked = (ax, az, bx, bz) => {
    for (const [x1, z1, x2, z2, lv] of W.colliders) {
      if (lv === 1) continue;
      let t0 = 0, t1 = 1, miss = false;
      for (const [p, d, lo, hi] of [[ax, bx - ax, x1 - R, x2 + R], [az, bz - az, z1 - R, z2 + R]]) {
        if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { miss = true; break; } continue; }
        let u = (lo - p) / d, w = (hi - p) / d; if (u > w) [u, w] = [w, u];
        t0 = Math.max(t0, u); t1 = Math.min(t1, w); if (t0 > t1) { miss = true; break; }
      }
      if (!miss) return `wall ${x1.toFixed(1)},${z1.toFixed(1)} to ${x2.toFixed(1)},${z2.toFixed(1)}`;
    }
    for (const [x, z, r] of W.rounds) {
      const dx = bx - ax, dz = bz - az, k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      if (Math.hypot(ax + dx * k - x, az + dz * k - z) < r + R) return `round thing at ${x.toFixed(1)},${z.toFixed(1)} (r ${r.toFixed(2)})`;
    }
    return null;
  };
  for (const [a, b] of EDGES) { if (SPOT[a]?.through || SPOT[b]?.through) continue; const h = blocked(...NODES[a], ...NODES[b]); if (h) bad.push(`${a}-${b}: ${h}`); }
  return bad;
}
toMenu();
if ('go' in hash) {
  start(hash.job ?? 'cobbler'); pressDlg(0);
  if (hash.day) S.day = V.day = +hash.day;
  if (hash.h) S.hour = +hash.h;
  if (hash.x) { pl.x = +hash.x; pl.z = +hash.z; pl.level = +(hash.level ?? 0); wasHome = inHome(); }
  if (hash.rot) pl.rot = +hash.rot;
  if (hash.keys) for (const k of hash.keys.split(',')) keys.add(k);       // hold keys down, to test walking and turning
  if (hash.pitch) camView().pitch = +hash.pitch;
  if (hash.dist) camView().dist = +hash.dist;
  snapCam();
  if (hash.yaw) cam.yaw = +hash.yaw;
  if ('arena' in hash) { S.hour = 11; if (hash.arena === 'own') S.stock.sword = 1; enterArena(false); pressDlg(0); if (hash.round) { fight.round = +hash.round; startBout(); pressDlg(0); } }
  if ('sick' in hash) { AUTO = true; S.health = 0; play(0.05); AUTO = false; }
  if ('demo' in hash) {            // a busy moment, for screenshots
    for (const [k] of J.chores) S.chores[k] = 1;
    S.chores.open = 1; S.shopOpen = true; S.water = 6; S.fuel = 8; S.dust = [0, 0, 0, 0]; S.rep = 62; S.coins = 47; S.eggsReady = 0; S.nextCust = 99;
    const kinds = Object.keys(J.kinds);
    if (J.seated) {
      for (const kind of ['stew', 'cider', 'room']) { const c = spawnCust('new', { ...makeOffer(), kind }); [c.x, c.z] = J.P.queue[0]; c.path = []; c.state = 'wait'; talk(c); pressDlg(0); }
      const o = S.orders[0]; o.step = 1; o.q = 1; o.state = 'done';
    } else
    [[kinds[kinds.length - 1], 'hand', 1], [kinds[1], 'shelf', 9], [kinds[0], 'shelf', 0]].forEach(([kind, where, step], i) => {
      const n = J.kinds[kind].steps.length, st = Math.min(step, n);
      S.orders.push({ id: 90 + i, kind, color: 'red', name: NAMES[3 + i * 2], look: 3 + i * 2, price: J.kinds[kind].price, dueDay: S.day + (J.seated ? 0 : 1), dueHour: 30, pickupHour: 23, slot: i, coat: COATS[i],
        step: st, q: st * 0.8, late: 0, visited: false, state: st >= n ? 'done' : 'wip', where });
    });
    S.carry = { t: 'item', id: 90 };
    const c = spawnCust('new', { ...makeOffer(), look: 5, name: NAMES[5] }); c.x = J.path[J.path.length - 1][0]; c.z = J.path[J.path.length - 1][1]; c.path = [J.P.queue[0]];
  }
  sync();
  if (hash.mini) {
    const M = { strike: { art: 'sole', n: 5, band: [0.45, 0.8], sweet: [0.57, 0.7], speed: 1.15, wob: 9 }, iron: { art: 'iron', n: 6, band: [0.5, 0.86], sweet: [0.63, 0.77], speed: 1.15, wob: 9 }, hoof: { art: 'hoof', n: 6, band: [0.45, 0.8], sweet: [0.57, 0.7], speed: 1.1, wob: 9 },
      chop: { art: 'log', n: 3, band: [0.7, 1], sweet: [0.88, 1], speed: 1.05, wob: 15 }, crank: {}, nest: { n: 3 }, pot: { speed: 1.25 }, steer: { len: 700, speed: 96 }, seam: { n: 6, speed: 78 }, dip: { color: '#b5332b', speed: 1 }, rub: { color: '#8b5a2b', time: 8 },
      fire: { color: '#55585e', time: 8, art: 'fire', label: 'HEAT' }, horse: { color: '#7a4a26', time: 8, art: 'horse', label: 'CLEAN' }, cloth: { color: '#b5332b', time: 8, art: 'cloth', label: 'SMOOTH' }, pour: { n: 2, speed: 1 } };
    const type = { chop: 'strike', iron: 'strike', hoof: 'strike', fire: 'rub', horse: 'rub', cloth: 'rub' }[hash.mini] ?? hash.mini;
    startMini(type, 'Test: ' + hash.mini, 'Test', M[hash.mini], r => toast(JSON.stringify(r)));
  }
}
if ('navtest' in hash || 'voicetest' in hash) {
  const out = document.createElement('pre'); out.id = 'selftest'; document.body.append(out);
  if ('navtest' in hash) { const bad = navTest(); out.textContent = `NAVTEST ${EDGES.length} walks, ${bad.length} blocked\n${bad.join('\n')}\ncolliders ${W.colliders.length}, rounds ${W.rounds.length}, solids ${W.solids.length}, actors ${ACTORS.length}`; }
  else voiceTest().then(t => { out.textContent = 'VOICETEST\n' + t; });
}
if (hash.tp) {                     // stand next to a villager (tp=wiebe), and maybe make them say something (say=grr)
  tick(last + 33);
  const v = PEOPLE.list.find(v => v.id === hash.tp);
  if (v) { pl.x = v.x + 1.6; pl.z = v.z + 1.2; pl.rot = Math.atan2(v.x - pl.x, v.z - pl.z); snapCam(); if (hash.yaw) cam.yaw = +hash.yaw; if (hash.say) setTimeout(() => v.say(hash.say, { force: 1 }), 50); if ('talk' in hash) villagerDlg(v); }
}
if ('fps' in hash) { let n = 0; setInterval(() => { $('err').textContent = `${n} fps, ${renderer.info.render.calls} calls, ${renderer.info.render.triangles} tris`; n = 0; }, 1000); (function tick() { n++; requestAnimationFrame(tick); })(); }
if (hash.warp) for (let i = 0; i < +hash.warp; i++) tick(last + 33);   // run ahead, for test screenshots
if ('selftest' in hash) selftest();
if ('fighttest' in hash) {          // a simple bot fights the whole tournament: it blocks every blow and hits back (or just stands there, with fighttest=idle)
  const log = [], out = document.createElement('pre'); out.id = 'selftest'; document.body.append(out);
  try {
    enterArena(false);
    for (let i = 0; i < 30000 && fight; i++) {
      if (dlg) { log.push(`${Math.round(i * 0.033)}s: ${$('dlg').querySelector('h2').textContent} | hearts ${fight.hp}, coins ${S.coins}`); pressDlg(0); continue; }
      const e = fight.foe, d = Math.hypot(e.x - pl.x, e.z - pl.z);
      keys.delete('ShiftLeft');
      if (hash.fighttest !== 'idle') {
        if (e.state === 'wind' || e.state === 'strike') keys.add('ShiftLeft');
        else if ((e.state === 'stagger' || e.state === 'rest') && d < 2 && fight.swing <= 0 && !fight.over) fight.swing = SWING;
      }
      fightStep(0.033); fightPose(0.033);
    }
    keys.delete('ShiftLeft'); log.push(`end: coins ${S.coins}, titles ${S.arena.titles}, rep ${S.rep}, health ${Math.round(S.health)}, hour ${S.hour.toFixed(2)}, fight ${fight}, kit ${player.userData.kit}`);
  } catch (e) { log.push('FAIL ' + e.stack); }
  out.textContent = log.join('\n');
}
requestAnimationFrame(frame);

// Plays a day in every job with perfect hands, and writes down what happened.
function selftest() {
  const log = [], out = document.createElement('pre'); out.id = 'selftest'; document.body.append(out);
  const use = name => {
    const t = things.find(t => t.name === S.job + ':' + name) ?? things.find(t => t.name === name);
    pl.x = t.x; pl.z = t.z; pl.level = t.level | 0; const i = t.info(); log.push(`  ${name}: ${i ? i.t : 'null'}${i?.act ? '' : ' [no]'}`); i?.act?.(); return !!i?.act;
  };
  const arrive = c => { c.x = J.P.queue[0][0]; c.z = J.P.queue[0][1]; c.path = []; c.state = 'wait'; };
  try {
    AUTO = true;
    for (const job of JOB_KEYS) {
      V = null; start(job); pressDlg(0); log.push(`== ${job}: ${J.name}`);
      if (job === 'cobbler') ['well', 'barrel', 'chop', 'hearth', 'coop', 'hearth'].forEach(use);
      if (job === 'stable') ['well', 'trough'].forEach(use);
      if (job === 'smith') { use('hearth'); use('hearth'); log.push('  meals ' + S.food.meal); use('forge'); for (const k in FOLK) { use('folk:' + k); pressDlg(0); } pl.level = 0; }
      if (job === 'inn') use('fire');
      ['table', 'dust0', 'dust1', 'dust2', 'dust3', 'door'].forEach(use);
      log.push('  chores ' + JSON.stringify(S.chores) + ' rep ' + S.rep);
      S.hour = 9;
      for (const kind of Object.keys(J.kinds)) {
        for (const k of J.show) S.stock[k] = 6;
        Object.assign(S.food, { bread: 4, cheese: 4, cabbage: 4 }); S.water = 6;
        arrive(spawnCust('new', { ...makeOffer(), kind, color: J.kinds[kind].colored ? 'red' : 'brown' })); use('counter'); pressDlg(0);
        const o = S.orders[S.orders.length - 1];
        if (!J.seated) use(J.kinds[kind].raw ? 'rack' : 'shelf');
        for (const st of J.kinds[kind].steps) use(st);
        log.push(`  ${kind}: state ${o.state} q ${o.q.toFixed(1)}`);
        const before = S.coins;
        if (J.seated) { const g = custs.find(c => c.orderId === o.id); g.path = []; g.x = J.P.seats[g.seat][0]; g.z = J.P.seats[g.seat][1]; updateCusts(0.01, 0); use('seat' + g.seat); }
        else { use('shelf'); arrive(spawnCust('pickup', { orderId: o.id, name: o.name, look: o.look })); use('counter'); pressDlg(0); }
        log.push(`  paid ${S.coins - before}, rep ${S.rep}, orders ${S.orders.length}, custs ${custs.length}`);
        [...custs].forEach(removeCust);
      }
      if (!J.seated) {               // an order that is not ready, twice
        arrive(spawnCust('new', { ...makeOffer(), kind: J.first })); use('counter'); pressDlg(0);
        const o = S.orders[0];
        for (let i = 0; i < 2; i++) { arrive(spawnCust('pickup', { orderId: o.id, name: o.name, look: o.look })); use('counter'); pressDlg(0); log.push(`  late ${i}: rep ${S.rep} orders ${S.orders.length}`); }
      }
      if (J.supplies) { use('chest'); pressDlg(0); pressDlg(dlg.btns.length - 1); }
      // visit the neighbours and the market
      for (const k of JOB_KEYS) if (k !== job) { use(k + ':npc'); pressDlg(0); pressDlg(dlg.btns.length - 1); }
      S.coins += 20; S.day = V.day = 3; sync(); use('stall-flowers'); pressDlg(0); pressDlg(1);
      use('stall-peddler'); use('stall-baker'); pressDlg(0); pressDlg(1);
      {                              // the tournament: win one fight, then take the coins home
        const c0 = S.coins; S.hour = 10; S.carry = null; use('arena:herald'); pressDlg(0); pressDlg(0);
        for (let i = 0; i < 40; i++) fightStep(0.05);
        const e = fight.foe; log.push(`  arena: round ${fight.round} you ${fight.hp} foe ${e.hp} ${e.state}`);
        e.x = pl.x + 1.2; e.z = pl.z; pl.rot = Math.PI / 2; e.state = 'rest'; e.t = 9; fight.dmg = 99; strike();
        for (let i = 0; i < 60 && !dlg; i++) fightStep(0.05);
        pressDlg(1); log.push(`  arena: won ${S.coins - c0}, fight ${fight}, at ${pl.x},${pl.z}, day ${S.arena.day}`);
        use('arena:herald'); log.push(`  arena again: ${dlg.btns.length} buttons`); pressDlg(dlg.btns.length - 1);
      }
      const friend = job === 'dress' ? 'smith' : 'dress'; use(friend + ':npc'); pressDlg(dlg.btns.length - 2); pressDlg(dlg.btns.length - 1);
      log.push(`  basket ${JSON.stringify(S.basket)} coins ${S.coins} friends ${JSON.stringify(S.friends)} shoes ${S.shoes} room ${S.room}`);
      pl.x = 0; pl.z = 9; pl.level = 0; wasHome = false; play(0.016); [pl.x, pl.z] = J.start; play(0.016);
      log.push('  stock ' + JSON.stringify(S.stock) + ' food ' + JSON.stringify(S.food));
      use('sleep'); use('door'); S.hour = 19;
      if (job !== 'inn') { [pl.x, pl.z] = STAIRS[0].foot; pl.level = 0; pl.onStairs = false; autoStairs(); log.push('  stairs level ' + pl.level); use('inn:guestbed'); }
      use('sleep'); pressDlg(0);
      log.push(`  day ${S.day} hour ${S.hour} level ${pl.level} goal ${goal()[0]}`);
      for (let i = 0; i < 400; i++) play(0.05);
      sleeping = false; S.health = 0; play(0.05); log.push(`  sick ${S.sick} open ${S.shopOpen} at ${pl.x},${pl.z},${pl.level}`);
      for (let i = 0; i < 6 && S.sick; i++) pressDlg(i % 3);
      log.push(`  health ${S.health} sick ${S.sick} hour ${S.hour.toFixed(1)}`); pressDlg(0); play(0.05);
      drawHud(); log.push('  hud ok, hour ' + S.hour.toFixed(2) + ' bots ' + JOB_KEYS.map(k => V.chars[k].coins).join(','));
    }
    toMenu(); log.push('menu cards ' + $('chars').children.length);
    log.push('SELFTEST DONE');
  } catch (e) { log.push('FAIL ' + e.stack); }
  AUTO = false; out.textContent = log.join('\n');
}
