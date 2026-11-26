// Cobbler 1500: the rules of the day. Chores, customers, shoemaking, the market and sleep.
import { THREE, keys, wasPressed, endFrame, axisX, axisY, clamp, rand, pick, wrapAngle,
  sfx, noise, jingle, box, cyl, put, makePerson, animPerson, LOOKS } from './common.js';
import { buildWorld, makeShoe, P, HOUSE, MARKET, DYES } from './world.js';
import { groundY } from './kit.js';
import { initMini, startMini as mgStart, updateMini, stopMini, autoResult } from './minigames.js';

const $ = id => document.getElementById(id);
const HOUR_SEC = 24;                 // one game hour lasts this many real seconds
const SAVE = 'cobbler1500-save';
const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const wd = d => (d + 2) % 7;         // day 1 is a Thursday
const weekend = d => wd(d) >= 5;
const nextWork = d => { do d++; while (weekend(d)); return d; };

const KIND = {
  repair: { name: 'Shoe repair', steps: ['stitch', 'sole'], price: 6, leather: 0 },
  shoes: { name: 'Simple shoes', steps: ['cut', 'stitch', 'sole'], price: 14, leather: 1 },
  boots: { name: 'Tall boots', steps: ['cut', 'stitch', 'sole', 'polish'], price: 24, leather: 2 },
  fancy: { name: 'buckle shoes', steps: ['cut', 'dye', 'stitch', 'sole', 'polish'], price: 36, leather: 1 },
};
const STEP = {
  cut: { verb: 'Cut the leather', title: '🔪 Cut along the chalk line', game: 'steer',
    help: 'Steer the knife with <kbd>A</kbd> <kbd>D</kbd> or the mouse. Stay on the white chalk line!' },
  dye: { verb: 'Dye the leather', title: '🎨 Dip it in the dye', game: 'dip',
    help: 'Hold <kbd>Space</kbd> to dip the leather. Let go when you think it matches the colour on the card. Too long and it goes black!' },
  stitch: { verb: 'Stitch the shoes', title: '🧵 Stitch it together', game: 'seam',
    help: 'Keep the needle on the seam with <kbd>W</kbd> <kbd>S</kbd> or the mouse. Press <kbd>Space</kbd> as it passes each hole!' },
  sole: { verb: 'Hammer on the soles', title: '🔨 Nail on the sole', game: 'strike',
    help: 'Aim the hammer at the glowing nail with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> when the power is in the green. Too hard bends the nail!' },
  polish: { verb: 'Wax and polish', title: '✨ Wax and polish', game: 'rub',
    help: 'Rub by tapping <kbd>A</kbd> and <kbd>D</kbd> in turn, or wiggle the mouse. Keep your speed in the green!' },
};
const PLACE = { cut: 'cutting table', dye: 'dye tub', stitch: 'stitching bench', sole: 'hammer stump', polish: 'polishing table' };
const ITEM = {
  leather: { n: 'Leather', p: 4 }, thread: { n: 'Thread', p: 1 }, nails: { n: 'Nails', p: 1 }, wax: { n: 'Wax', p: 2 },
  dye: { n: 'Dye', p: 3 }, buckle: { n: 'Buckles', p: 4 }, bread: { n: 'Bread', p: 1, food: 1 }, cheese: { n: 'Cheese', p: 2, food: 1 }, egg: { n: 'Eggs', p: 1, food: 1 },
};
const STALL = {
  tanner: { who: 'the tanner', items: ['leather'] }, thread: { who: 'the thread seller', items: ['thread', 'wax'] },
  smith: { who: 'the blacksmith', items: ['nails', 'buckle'] }, dyer: { who: 'the dyer', items: ['dye'] },
  baker: { who: 'the baker', items: ['bread'] }, farmer: { who: 'the farmer', items: ['cheese', 'egg'] },
  peddler: { who: 'the peddler', items: ['leather', 'thread', 'nails', 'wax'], mult: 2 },
};
const FOOD = { meal: { n: 'a hot meal', v: 70 }, cheese: { n: 'cheese', v: 45 }, bread: { n: 'bread', v: 32 }, broth: { n: 'thin broth', v: 26 } };
const NAMES = ['Farmer Klaas', 'Baker Griet', 'Goodwife Aleid', 'Lady Machteld', 'Old Mother Trijn', 'Miller Dirck', 'Milkmaid Neeltje', 'Sir Floris'];
function matsFor(o, step) {
  if (step === 'stitch') return { thread: o.kind === 'boots' ? 2 : 1 };
  if (step === 'sole') return { nails: 1 };
  if (step === 'dye') return { dye: 1 };
  if (step === 'polish') return o.kind === 'fancy' ? { wax: 1, buckle: 1 } : { wax: 1 };
  return {};
}

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 900);
const W = buildWorld(scene);
const player = makePerson({ tunic: 0x4f7a4a, legs: 0x5a4632, hair: 0x6b3f1c, apron: 0x8a5a33, hat: 'cap', hatColor: 0x7a3b2e });
scene.add(player);
const pl = { x: P.start[0], z: P.start[1], rot: 0, phase: 0, moving: 0, swing: 0 };
const cam = { yaw: 0, pitch: 0.92, dist: 15 };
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

// ---------- state ----------
let S = null, mode = 'menu', dlg = null, mini = null, busy = null, paused = false, sleeping = false, AUTO = false;
let custs = [], hudT = 0, time = 0, wasHome = true;
const newState = () => ({
  day: 1, hour: 6, coins: 10, rep: 35, hunger: 70, energy: 100,
  stock: { leather: 4, thread: 6, nails: 6, wax: 2, dye: 1, buckle: 0 },
  food: { bread: 3, cheese: 0, meal: 0, egg: 0, broth: 0 }, water: 0, fuel: 0, basket: {},
  orders: [], nextId: 1, shopOpen: false, chores: {}, eggsReady: 3, dust: [1, 1, 1, 1],
  carry: null, nextCust: 0.3, market: false, won: false, served: 0,
  total: { earned: 0, made: 0 }, today: { earned: 0, done: 0, lost: 0 },
});
const order = id => S.orders.find(o => o.id === id);
const held = () => S.carry?.t === 'shoe' ? order(S.carry.id) : null;
const cap = s => s[0].toUpperCase() + s.slice(1);
const desc = o => o.kind === 'fancy' ? `${cap(o.color)} buckle shoes` : KIND[o.kind].name;
const nextStep = o => KIND[o.kind].steps[o.step];
const shoeColor = o => o.kind === 'repair' ? 0x6b4a2b : o.kind === 'fancy' && o.step > 1 ? DYES[o.color] : DYES.brown;
const inHouse = (x = pl.x, z = pl.z, m = 0) => x > HOUSE.x1 - m && x < HOUSE.x2 + m && z > HOUSE.z1 - m && z < HOUSE.z2 + m;
const clock = h => { const hh = Math.floor(h) % 24, mm = Math.floor((h % 1) * 6) * 10; return `${(hh + 11) % 12 + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`; };
const dueText = o => o.dueDay < S.day || o.late ? 'LATE!' : o.dueDay === S.day ? 'today' : o.dueDay === S.day + 1 ? 'tomorrow' : 'on ' + WD[wd(o.dueDay)];

function save() { try { localStorage.setItem(SAVE, JSON.stringify(S)); } catch { /* no storage, no saves */ } }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE)); return s && s.day ? s : null; } catch { return null; } }

function toast(text, good) {
  const d = document.createElement('div'); d.textContent = text; if (good) d.style.background = '#2f6b33ee';
  $('toast').append(d); while ($('toast').children.length > 3) $('toast').firstChild.remove();
  setTimeout(() => d.remove(), 3800);
}

// Makes the 3D world match the numbers in S.
function sync() {
  W.setHides(S.stock.leather); W.setSign(S.shopOpen); W.setDust(S.dust); W.setMarket(weekend(S.day));
  W.setShelf(S.orders.filter(o => o.where === 'shelf').map(o => ({ kind: o.kind, color: shoeColor(o), cut: o.step > 0 || o.kind === 'repair' })));
  W.eggs.forEach((e, i) => { e.visible = i < S.eggsReady; });
  W.water.visible = S.water > 0; W.water.position.y = 0.3 + S.water / 8 * 0.62;
  W.bread.visible = S.food.bread + S.food.cheese + S.food.meal + S.food.broth > 0;
  const h = player.userData.hold; h.clear();
  const c = S.carry;
  if (c?.t === 'bucket') { put(h, cyl(0.2, 0.32, 0x8a5a33, 10, 0.25), 0, 0, 0); if (c.w > 0) put(h, cyl(0.22, 0.03, 0x4aa3d9, 10), 0, -0.1 + c.w * 0.06, 0); }
  if (c?.t === 'wood') for (let i = 0; i < 3; i++) put(h, cyl(0.09, 0.7, 0x8a5a33, 6), 0, (i === 2 ? 0.14 : 0), (i - 0.5) * (i === 2 ? 0 : 0.18)).rotation.z = Math.PI / 2;
  if (c?.t === 'shoe') {
    const o = order(c.id);
    if (o) h.add(o.step > 0 || o.kind === 'repair' ? makeShoe(o.kind, shoeColor(o), 1.5) : box(0.5, 0.05, 0.4, 0x9a6a3a));
  }
  hudT = 0;
}

function addRep(n) {
  S.rep = clamp(S.rep + n, 0, 100);
  if (S.rep >= 100 && !S.won) { S.won = true; setTimeout(winScreen, 900); }
  else if (S.rep <= 0) setTimeout(loseScreen, 900);
}

// ---------- dialogs ----------
function openDlg(html, btns) {
  dlg = { btns };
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

// ---------- working: the timing game and the wait bar ----------
initMini($('mg'));
// Shaky hands: being worn out or starving makes every job harder.
const clumsy = () => 1 + (S.energy < 30 ? 0.6 : 0) + (S.hunger < 15 ? 0.4 : 0);
function startMini(type, title, help, cfg, onDone) {
  cfg = { clumsy: clumsy(), ...cfg };
  if (AUTO) return onDone(autoResult(type, cfg));
  mini = { onDone, chip: cfg.chip ?? 0xc9a56a };
  mgStart(type, cfg, good => { pl.swing = 1; burst(pl.x + Math.sin(pl.rot) * 0.7, 1.1, pl.z + Math.cos(pl.rot) * 0.7, mini?.chip ?? 0xc9a56a, good ? 6 : 2); });
  $('mini').style.display = 'block'; $('miniTitle').textContent = title; $('miniHelp').innerHTML = help;
}
function endMini(r) {
  const m = mini; mini = null; $('mini').style.display = 'none';
  S.energy -= 1.5 + 2.5 * (r.ouch ?? 0);
  m.onDone(r);
}
function startBusy(sec, text, done, snd) {
  if (AUTO) return done();
  busy = { t: 0, sec, done, snd, tick: 0 }; $('busy').style.display = 'block'; $('busyText').textContent = text;
}

// ---------- things you can use ----------
const things = [];
const thing = (name, [x, z], r, info) => things.push({ name, x, z, r, info });
const full = { t: 'Your hands are full.' };
const need = t => ({ t });
const lacks = m => Object.keys(m).filter(k => (S.stock[k] ?? 0) < m[k]).map(k => ITEM[k].n.toLowerCase());

thing('well', P.well, 2, () => S.carry ? (S.carry.t === 'bucket' ? null : full) : {
  t: 'Draw a bucket of water', act: () => startMini('crank', '🪣 Wind up the bucket',
    'Hold <kbd>Space</kbd> to turn the crank. Let go when the bucket swings too much, or it bangs the wall and spills!', {}, r => {
      if (r.water < 1) { toast('The bucket came up empty! Try again, more gently.'); return; }
      S.carry = { t: 'bucket', w: r.water }; toast(r.water === 4 ? 'A full bucket of water!' : `You spilled some. Only ${r.water} of 4 left in the bucket.`, r.water === 4); sync(); }) });
thing('barrel', P.barrel, 1.7, () => S.carry?.t === 'bucket' ? {
  t: 'Pour the water into the barrel', act: () => { S.water = Math.min(8, S.water + (S.carry.w ?? 4)); S.carry = null; S.chores.water = 1; noise(0.5, 0.12, 700); toast('Fresh water for the day!', 1); sync(); } }
  : need(`Water barrel: ${S.water} of 8. Fill it at the well in the yard.`));
thing('chop', P.chop, 1.7, () => S.carry ? (S.carry.t === 'wood' ? null : full) : {
  t: 'Chop firewood', act: () => startMini('strike', '🪓 Split the logs',
    'Aim at the middle of the log with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> when the power is right at the top!',
    { art: 'log', n: 3, band: [0.7, 1], sweet: [0.88, 1], speed: 1.05, wob: 15 }, r => {
      const fuel = Math.round(r.scores.reduce((a, b) => a + b, 0) * 3);
      if (!fuel) { toast('Not one log split! No firewood. Try again.'); return; }
      S.carry = { t: 'wood', fuel }; toast(fuel >= 7 ? 'A fine armful of firewood! Carry it to the fireplace.' : 'Only a few sticks. The fire will not burn for long.', fuel >= 7); sync(); }) });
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
});
thing('coop', P.coop, 1.7, () => S.carry ? null : S.eggsReady > 0 ? {
  t: 'Collect the eggs', act: () => startMini('nest', '🥚 Take the eggs from the nest',
    'Move your hand with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> when the ring is <b>green</b> to pick an egg up gently, then carry it to the basket. Keep out of the nest when the hen looks!',
    { n: S.eggsReady }, r => {
      S.food.egg += r.eggs; S.eggsReady = 0; S.chores.eggs = 1;
      if (r.eggs) jingle([660, 880]);
      toast(r.eggs === 0 ? 'Every egg broke! No eggs today.' : r.cracked ? `${r.eggs} egg${r.eggs > 1 ? 's' : ''} in the basket. ${r.cracked} broke!` : `${r.eggs} fresh eggs, not one broken!`, !r.cracked); sync(); }) }
  : need('No eggs right now. The hens lay more every morning.'));
thing('table', P.table, 1.9, () => {
  if (S.carry) return null;
  const f = Object.keys(FOOD).find(k => S.food[k] > 0);
  if (!f) return need('No food! Cook eggs at the fire or buy bread from the baker.');
  if (S.hunger > 92) return need('You are full.');
  return { t: `Eat ${FOOD[f].n}`, act: () => startBusy(1.8, 'Eating…', () => {
    S.food[f]--; S.hunger = Math.min(100, S.hunger + FOOD[f].v); S.chores[S.hour >= 16 ? 'supper' : 'eat'] = 1; jingle([523, 659]); sync(); }, 'munch') };
});
P.dust.forEach((p, i) => thing('dust' + i, p, 1.4, () => S.dust[i] && !S.carry ? {
  t: 'Sweep up the dust', act: () => startBusy(1.1, 'Sweeping…', () => { S.dust[i] = 0; if (!S.dust.some(Boolean)) { S.chores.sweep = 1; toast('The shop is clean!', 1); } sync(); }, 'sweep') } : null));
thing('door', P.door, 1.6, () => {
  if (S.shopOpen) return { t: 'Close the shop', act: () => { S.shopOpen = false; S.chores.close = 1; sfx(300, 0.15, 'triangle', 0.07, -120); toast('The shop is closed.'); sync(); } };
  if (weekend(S.day)) return need('No shop today. It is market day!');
  if (S.hour >= 18.5) return need('It is too late to open the shop.');
  return { t: 'Open the shop', act: () => {
    S.shopOpen = true; jingle([523, 659, 784]);
    const all = ['water', 'fire', 'eggs', 'eat', 'sweep'].every(k => S.chores[k]);
    if (all && !S.chores.open) { addRep(2); toast('All chores done. A fine start to the day! ⭐', 1); } else toast('The shop is open!', 1);
    S.chores.open = 1; sync(); } };
});
thing('rack', P.rack, 1.7, () => {
  if (S.carry) return null;
  const o = S.orders.filter(o => o.state === 'todo').sort((a, b) => a.dueDay - b.dueDay)[0];
  if (!o) return need(`Leather rack: ${S.stock.leather} pieces.`);
  const n = KIND[o.kind].leather;
  if (S.stock.leather < n) return need(`You need ${n} leather for ${desc(o).toLowerCase()}. Buy more at the market!`);
  return { t: `Take leather for ${desc(o).toLowerCase()}`, act: () => { S.stock.leather -= n; o.state = 'wip'; o.where = 'hand'; S.carry = { t: 'shoe', id: o.id }; noise(0.12, 0.06, 1200); sync(); } };
});
for (const st of Object.keys(STEP)) thing(st, P[st], 1.7, () => {
  const o = held(), s = STEP[st];
  if (!o) return null;
  if (o.state === 'done') return need('These shoes are finished. Put them on the shelf.');
  if (nextStep(o) !== st) return need(`Next, go to the ${PLACE[nextStep(o)]}.`);
  const m = matsFor(o, st), miss = lacks(m);
  if (miss.length) return need(`You need more ${miss.join(' and ')}. Buy some at the market!`);
  if (st === 'dye' && S.water < 1) return need('You need water in the barrel to dye leather.');
  return { t: s.verb, act: () => {
    for (const k in m) S.stock[k] -= m[k];
    const css = '#' + DYES[o.color].toString(16).padStart(6, '0');
    if (st === 'dye') { S.water--; W.dyeLiquid.material = W.dyeLiquid.material.clone(); W.dyeLiquid.material.color.set(DYES[o.color]); }
    const hard = 1 + Math.min(0.35, S.rep / 300), big = o.kind === 'boots', small = o.kind === 'repair';
    const cfg = {
      cut: { len: 560 + KIND[o.kind].leather * 130, speed: 96 * hard },
      dye: { color: css, speed: hard },
      stitch: { n: small ? 4 : big ? 8 : 6, speed: (small ? 66 : 78) * hard },
      sole: { art: 'sole', n: small ? 3 : 5, band: [0.45, 0.8], sweet: [0.57, 0.7], speed: 1.15 * hard, wob: 9, chip: 0xd0d0d0 },
      polish: { color: '#' + shoeColor(o).toString(16).padStart(6, '0'), time: 8 },
    }[st];
    if (st === 'dye') cfg.chip = DYES[o.color];
    const waste = (k, n, text) => { n = Math.min(n, S.stock[k]); if (n > 0) { S.stock[k] -= n; toast(`${text} (-${n} ${ITEM[k].n.toLowerCase()})`); } return n; };
    startMini(s.game, s.title, s.help, cfg, r => {
      let q = r.q;
      // Clumsy work wastes your supplies.
      if (st === 'cut' && r.ruined) { if (waste('leather', 1, 'You ruined the leather and had to cut a fresh piece!')) q = 0.4; else toast('The cut is a mess, and there is no more leather. These will be ugly shoes!'); }
      if (st === 'dye' && r.ruined) { if (waste('dye', 1, 'Far too dark! You had to mix fresh dye and start again.')) q = 0.4; }
      if (st === 'stitch' && r.tangles >= cfg.n / 2) waste('thread', 1, 'The thread got in a tangle!');
      if (st === 'sole' && r.bent) waste('nails', r.bent, `You bent ${r.bent} nail${r.bent > 1 ? 's' : ''}!`);
      if (st === 'polish' && r.smear) waste('wax', 1, 'You smeared the wax all over!');
      if (r.ouch) toast('Ouch! That hurt. You feel more tired.');
      o.q += q; o.step++;
      if (o.step >= KIND[o.kind].steps.length) { o.state = 'done'; S.total.made++; jingle([523, 659, 784, 1047]); toast(`${desc(o)} finished! Put them on the shelf.`, 1); }
      else sfx(660, 0.12, 'triangle', 0.06);
      sync();
    });
    sync(); } };
});
thing('shelf', P.shelf, 1.8, () => {
  const o = held();
  if (o) return { t: 'Put the shoes on the shelf', act: () => { o.where = 'shelf'; S.carry = null; sfx(240, 0.08, 'triangle', 0.06); sync(); } };
  if (S.carry) return null;
  const w = S.orders.filter(o => o.where === 'shelf' && o.state === 'wip').sort((a, b) => a.dueDay - b.dueDay)[0];
  if (!w) return need('Order shelf. Finished shoes wait here for their owners.');
  return { t: `Take the ${w.kind === 'repair' ? 'worn shoes to mend' : desc(w).toLowerCase()}`, act: () => { w.where = 'hand'; S.carry = { t: 'shoe', id: w.id }; sfx(300, 0.08, 'triangle', 0.06); sync(); } };
});
thing('counter', P.counter, 2.3, () => {
  const c = custs.find(c => c.state === 'wait' && c.slot === 0);
  return c ? { t: `Talk to ${c.name}`, act: () => talk(c) } : null;
});
thing('bed', P.bed, 1.8, () => {
  if (S.carry) return null;
  if (S.shopOpen) return need('Close the shop before you go to bed.');
  if (S.hour >= 18 || S.energy < 25 || (weekend(S.day) && S.hour >= 10)) return { t: 'Go to sleep', act: () => endDay(false) };
  return need('Too early for bed. You can sleep after 6 in the evening.');
});
for (const st of W.stalls) thing('stall-' + st.key, st.pos, 2, () => st.open
  ? { t: `Shop at ${STALL[st.key].who}`, act: () => shopDlg(st.key) }
  : need(st.key === 'peddler' ? 'The peddler only comes by on work days.' : `${cap(STALL[st.key].who)} is only here on Saturday and Sunday.`));

function nearThing() {
  let best = null, bd = 99, bestOk = false;
  for (const t of things) {
    const d = Math.hypot(pl.x - t.x, pl.z - t.z);
    if (d > t.r) continue;
    const i = t.info(); if (!i) continue;
    const ok = !!i.act;
    if ((ok && !bestOk) || (ok === bestOk && d < bd)) { best = { ...i, thing: t }; bd = d; bestOk = ok; }
  }
  return best;
}

// ---------- the market ----------
function shopDlg(key) {
  const st = STALL[key], mult = st.mult ?? 1;
  S.market = true;
  const rows = st.items.map((k, i) => `<tr class="${S.coins < ITEM[k].p * mult ? 'off' : ''}"><td><kbd>${i + 1}</kbd></td><td><b>${ITEM[k].n}</b></td><td>${ITEM[k].p * mult} 🪙</td><td>you have ${(ITEM[k].food ? S.food[k] : S.stock[k]) + (S.basket[k] ?? 0)}</td></tr>`).join('');
  openDlg(`<h2>${cap(st.who).replace('The ', '')}'s ${key === 'peddler' ? 'cart' : 'stall'}</h2>${mult > 1 ? 'I come by on work days. My prices are higher than the market!<br>' : ''}
    <table class="shop">${rows}</table>You have <b>${S.coins} 🪙</b>`,
    [...st.items.map((k, i) => ({ label: `Buy ${ITEM[k].n.toLowerCase()}`, keys: ['Digit' + (i + 1), 'Numpad' + (i + 1)], stay: 1, fn: () => {
      if (S.coins < ITEM[k].p * mult) { sfx(150, 0.15, 'square', 0.05); return; }
      S.coins -= ITEM[k].p * mult; S.basket[k] = (S.basket[k] ?? 0) + 1; sfx(880, 0.07, 'triangle', 0.07); sfx(1320, 0.1, 'triangle', 0.05);
      shopDlg(key); } })),
    { label: 'Done', plain: 1, keys: ['Escape', 'KeyE', 'Enter'] }]);
}
function unloadBasket() {
  const ks = Object.keys(S.basket); if (!ks.length) return;
  for (const k of ks) (ITEM[k].food ? S.food : S.stock)[k] += S.basket[k];
  S.basket = {}; jingle([440, 554, 659]); toast('You put your new supplies away.', 1); sync();
}

// ---------- customers ----------
const queue = () => custs.filter(c => c.state !== 'out');
function spawnCust(type, data) {
  const slot = queue().length; if (slot >= 3) return null;
  const g = makePerson(LOOKS[data.look]); scene.add(g);
  const b = document.createElement('div'); b.textContent = type === 'new' ? '❗' : '👞'; $('bubbles').append(b);
  const c = { g, b, type, ...data, x: Math.random() < 0.5 ? -30 : 28, z: rand(8.6, 10.4), path: [[P.door[0], 8.4], [P.door[0], 5.2], P.queue[slot]], state: 'in', slot, patience: 3.2, phase: 0 };
  custs.push(c); return c;
}
function leave(c, happy) {
  c.state = 'out'; c.b.textContent = happy === undefined ? '' : happy ? '😊' : '😠'; if (happy === undefined) c.b.style.display = 'none';
  c.path = [[P.door[0], 5.2], [P.door[0], 8.4], [Math.random() < 0.5 ? -32 : 30, rand(8.6, 10.4)]];
  for (const o of queue()) { o.slot--; if (o.path.length) o.path[o.path.length - 1] = P.queue[o.slot]; else { o.path = [P.queue[o.slot]]; if (o.state === 'wait') o.state = 'in'; } }
}
function removeCust(c) { scene.remove(c.g); c.b.remove(); custs = custs.filter(x => x !== c); }
function makeOffer() {
  const pool = ['repair', 'repair', 'shoes', 'shoes', 'shoes'];
  if (S.rep >= 45) pool.push('boots', 'boots');
  if (S.rep >= 60) pool.push('fancy', 'fancy', 'fancy');
  const kind = S.served === 0 ? 'shoes' : pick(pool), look = Math.floor(Math.random() * LOOKS.length);
  return { kind, look, name: NAMES[look], color: kind === 'fancy' ? pick(['red', 'green', 'blue', 'black']) : 'brown', price: KIND[kind].price + Math.floor(rand(-1, 3)) };
}
function talk(c) {
  sfx(500, 0.08, 'triangle', 0.06); sfx(640, 0.1, 'triangle', 0.05);
  if (S.dust.some(Boolean) && !c.dusty) { c.dusty = 1; addRep(-1); toast('"Achoo! Your shop is dusty!"'); }
  if (c.type === 'new') {
    const today = c.kind === 'repair' && S.hour < 13, dueDay = today ? S.day : nextWork(S.day);
    const o = { kind: c.kind, color: c.color };
    const ask = { repair: 'My old shoes have a hole in them. Can you mend them?', shoes: 'I need a pair of simple shoes.',
      boots: 'I need a pair of tall boots for riding.', fancy: `I want fine <b>${c.color}</b> shoes with shiny buckles!` }[c.kind];
    openDlg(`<h2>${c.name}</h2>"Good morrow, cobbler! ${ask}"<br><br><b>${desc(o)}</b> · pays <b>${c.price} 🪙</b><br>Ready by <b>${today ? 'this afternoon' : WD[wd(dueDay)]}</b>`, [
      { label: 'Yes, I will make them <kbd>E</kbd>', keys: ['KeyE', 'Enter'], fn: () => {
        S.orders.push({ id: S.nextId++, kind: c.kind, color: c.color, name: c.name, look: c.look, price: c.price, dueDay,
          pickupHour: today ? Math.max(15, Math.min(17, S.hour + 3)) : rand(9.5, 15), step: 0, q: 0, late: 0, visited: false,
          state: c.kind === 'repair' ? 'wip' : 'todo', where: c.kind === 'repair' ? 'shelf' : 'none' });
        S.served++; jingle([660, 784]); toast(c.kind === 'repair' ? 'The worn shoes are on your shelf.' : 'New order! Get leather from the rack.'); leave(c, true); sync(); } },
      { label: 'Sorry, I can\'t <kbd>X</kbd>', plain: 1, keys: ['KeyX', 'Escape'], fn: () => leave(c) }]);
  } else {
    const o = order(c.orderId);
    if (!o) return leave(c);
    if (o.state === 'done') {
      const q = o.q / KIND[o.kind].steps.length, tip = Math.round(q * o.price * 0.3), pay = o.price + tip;
      const stars = q > 0.85 ? 'They are perfect!' : q > 0.55 ? 'Nice work!' : 'Hmm, a bit wobbly, but they fit.';
      openDlg(`<h2>${c.name}</h2>"My ${desc(o).toLowerCase()}! ${stars}"<br><div class="big">🪙</div>You earned <b>${o.price}</b> coins${tip ? ` and a tip of <b>${tip}</b>` : ''}!`, [
        { label: 'Thank you! <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Escape'], fn: () => {
          S.coins += pay; S.total.earned += pay; S.today.earned += pay; S.today.done++;
          if (S.carry?.id === o.id) S.carry = null;
          S.orders = S.orders.filter(x => x !== o);
          jingle([784, 988, 1175, 1568]); burst(c.x, 1.4, c.z - 0.6, 0xf2c94c, 12);
          addRep(Math.round((o.kind === 'repair' ? 2 : 4) + q * 5 - (o.late ? 2 : 0))); leave(c, true); sync(); } }]);
    } else {
      const gone = orderLate(o);
      openDlg(`<h2>${c.name}</h2>"My ${desc(o).toLowerCase()} are not ready?"<br><br>${gone ? '"Then I will go to another cobbler!"' : '"I will come back on ' + WD[wd(o.dueDay)] + '. Please have them ready!"'}`,
        [{ label: 'Sorry! <kbd>E</kbd>', plain: 1, keys: ['KeyE', 'Enter', 'Escape'], fn: () => { leave(c, false); sync(); } }]);
    }
  }
}
// Returns true when the customer gives up on the order.
function orderLate(o) {
  o.late++; sfx(200, 0.3, 'sawtooth', 0.05, -90);
  if (o.late >= 2) { S.orders = S.orders.filter(x => x !== o); if (S.carry?.id === o.id) S.carry = null; S.today.lost++; addRep(-8); return true; }
  o.dueDay = nextWork(S.day); o.pickupHour = rand(9.5, 15); addRep(-3); return false;
}
function updateCusts(dt, dtH) {
  if (S.shopOpen && !weekend(S.day)) {
    if (S.hour >= 8 && S.hour < 17.5) {
      S.nextCust -= dtH;
      if (S.nextCust <= 0 && S.orders.length < 4 && !custs.some(c => c.type === 'new' && c.state !== 'out')) { if (spawnCust('new', makeOffer())) S.nextCust = rand(1.0, 2.0); }
    }
    for (const o of S.orders) if (o.dueDay <= S.day && !o.visited && S.hour >= o.pickupHour && S.hour < 19 && queue().length < 3) {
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
    else if (c.state === 'out') { removeCust(c); continue; }
    else if (c.slot === 0) {
      c.patience -= dtH;
      if (c.patience <= 0) {
        toast(`${c.name} got tired of waiting and left.`); addRep(-2);
        if (c.type === 'pickup') { const o = order(c.orderId); if (o) o.visited = false, o.pickupHour = S.hour + 1.5; }
        leave(c, false);
      }
    }
    c.g.position.set(c.x, 0, c.z);
  }
}

// ---------- day and night ----------
function endDay(forced) {
  if (sleeping) return; sleeping = true;
  mini = busy = null; stopMini(); $('mini').style.display = $('busy').style.display = 'none';
  $('fade').style.opacity = 1; sfx(330, 0.6, 'sine', 0.06, -150);
  setTimeout(() => {
    const lines = [];
    if (forced) lines.push('You were so tired that you fell asleep on your feet!');
    if (S.shopOpen) { S.shopOpen = false; if (S.food.bread > 0) { S.food.bread--; lines.push('You forgot to close the shop. Mice crept in and ate a loaf of bread!'); } }
    let missed = 0;
    if (!weekend(S.day)) for (const o of [...S.orders]) if (o.dueDay <= S.day && !o.visited) { missed++; orderLate(o); }
    if (missed) lines.push(`${missed} customer${missed > 1 ? 's' : ''} came for shoes, but could not get them.`);
    const t = S.today, d = S.day + 1;
    openDlg(`<div class="big">🌙</div><h2>Good night!</h2>${WD[wd(S.day)]}, day ${S.day} is over.
      <table><tr><td>Coins earned today</td><td><b>${t.earned} 🪙</b></td></tr><tr><td>Orders handed over</td><td><b>${t.done}</b></td></tr>
      <tr><td>Your stars</td><td><b>${stars()}</b></td></tr></table>${lines.join('<br>')}${lines.length ? '<br>' : ''}
      Tomorrow is <b>${WD[wd(d)]}</b>${weekend(d) ? '. Market day! Walk to the market and stock up.' : '.'}`,
      [{ label: 'Wake up <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Space'], fn: () => newDay(forced) }]);
  }, AUTO ? 0 : 700);
}
function newDay(forced) {
  S.day++; S.hour = 6; S.energy = forced ? 70 : 100; S.hunger = Math.max(12, S.hunger - 22);
  S.chores = {}; S.eggsReady = 3; S.dust = [1, 1, 1, 1]; S.fuel = 0; S.shopOpen = false; S.market = false; S.nextCust = rand(0.3, 0.9);
  S.today = { earned: 0, done: 0, lost: 0 };
  for (const o of S.orders) { o.visited = false; if (o.where === 'hand') o.where = 'shelf'; }
  S.carry = null; [...custs].forEach(removeCust);
  pl.x = P.start[0]; pl.z = P.start[1]; pl.rot = 1.2; wasHome = true;
  sleeping = false; $('fade').style.opacity = 0; sync(); save();
  jingle([523, 659, 784, 659, 1047], 0.13, 'sawtooth', 0.04);
  toast(`Good morning! It is ${WD[wd(S.day)]}.`, 1);
}
const stars = () => '★'.repeat(Math.floor(S.rep / 20)) + '☆'.repeat(5 - Math.floor(S.rep / 20));
function winScreen() {
  jingle([523, 659, 784, 1047, 784, 1047, 1319], 0.14);
  openDlg(`<div class="big">👑👞</div><h2>Master Cobbler!</h2>The Shoemakers' Guild has made you a <b>Master</b>. Everyone in town wears your shoes!
    <table><tr><td>Days it took</td><td><b>${S.day}</b></td></tr><tr><td>Shoes made</td><td><b>${S.total.made}</b></td></tr><tr><td>Score: coins earned</td><td><b>${S.total.earned} 🪙</b></td></tr></table>`,
    [{ label: 'Keep playing', keys: ['Enter', 'KeyE'] }, { label: 'New game', plain: 1, fn: () => start(true) }]);
}
function loseScreen() {
  if (mode !== 'play') return;
  mode = 'over'; try { localStorage.removeItem(SAVE); } catch { /* fine */ }
  jingle([392, 330, 262, 196], 0.2, 'sawtooth', 0.05);
  openDlg(`<div class="big">🚪</div><h2>The shop has closed</h2>Too many customers went home unhappy, and nobody comes to your shop any more.
    <table><tr><td>Days you lasted</td><td><b>${S.day}</b></td></tr><tr><td>Shoes made</td><td><b>${S.total.made}</b></td></tr><tr><td>Score: coins earned</td><td><b>${S.total.earned} 🪙</b></td></tr></table>`,
    [{ label: 'Play again', keys: ['Enter', 'KeyE'], fn: () => start(true) }, { label: 'Menu', plain: 1, keys: ['Escape'], fn: toMenu }]);
}

// What should the player do next? Shown at the top, and marked with the yellow diamond.
function goal() {
  const c = S.carry, o = held();
  if (c?.t === 'bucket') return ['Pour the water into the barrel', P.barrel];
  if (c?.t === 'wood') return ['Put the wood on the fire', P.hearth];
  const waiting = custs.find(x => x.state === 'wait' && x.slot === 0);
  if (o) {
    if (o.state === 'done') return waiting?.orderId === o.id ? ['Give the shoes to ' + waiting.name, P.counter] : ['Put the finished shoes on the shelf', P.shelf];
    const st = nextStep(o), miss = lacks(matsFor(o, st));
    if (miss.length) return [`You are out of ${miss.join(' and ')}. Put the shoes on the shelf`, P.shelf];
    if (st === 'dye' && S.water < 1) return ['Put the shoes down and fetch water for the dye', P.shelf];
    return [`${STEP[st].verb} at the ${PLACE[st]}`, P[st]];
  }
  if (waiting) return ['A customer is waiting at the counter', P.counter];
  const we = weekend(S.day), ch = S.chores;
  if (!S.shopOpen && !ch.open && S.hour < 18) {
    if (!ch.water) return ['Fetch water from the well', P.well];
    if (!ch.fire) return ['Chop firewood in the yard', P.chop];
    if (!ch.eggs && S.eggsReady) return ['Collect the eggs from the hens', P.coop];
    if (!ch.eat) return S.food.egg && S.fuel > 0 && S.water && !S.food.meal ? ['Cook breakfast at the fire', P.hearth] : ['Eat breakfast at the table', P.table];
    if (!we) {
      const d = S.dust.findIndex(Boolean);
      if (d >= 0) return ['Sweep the shop floor', P.dust[d]];
      if (S.hour < 18.5) return ['Open the shop', P.door];
    }
  }
  if (Object.keys(S.basket).length) return ['Carry your supplies home', [P.door[0], 5]];
  if (we && !S.market) return ['Walk to the market and buy supplies', [MARKET.x - 3, MARKET.z]];
  if (S.shopOpen && S.hour >= 18) return ['Close the shop for the night', P.door];
  const wip = S.orders.find(x => x.state === 'wip' && x.where === 'shelf' && !lacks(matsFor(x, nextStep(x))).length);
  if (wip) return [`Work on the ${desc(wip).toLowerCase()} from the shelf`, P.shelf];
  const todo = S.orders.find(x => x.state === 'todo');
  if (todo && S.stock.leather >= KIND[todo.kind].leather) return [`Start the ${desc(todo).toLowerCase()}: take leather`, P.rack];
  if (!S.shopOpen && (S.hour >= 18 || (we && S.hour >= 10))) {
    if (S.hunger < 65 && Object.keys(FOOD).some(k => S.food[k] > 0)) return ['Eat supper at the table', P.table];
    return ['Go to bed', P.bed];
  }
  if (S.hunger < 30 && Object.keys(FOOD).some(k => S.food[k] > 0)) return ['You are hungry. Eat at the table', P.table];
  if (S.shopOpen) return [S.hour < 8 ? 'Customers come from 8 in the morning' : 'Wait for customers', null];
  return [we ? 'Enjoy your day off, or work on your orders' : 'Rest until evening', null];
}

function drawHud() {
  const we = weekend(S.day), ch = S.chores, night = S.hour < 6 || S.hour >= 19;
  $('clock').innerHTML = `${night ? '🌙' : S.hour < 8 || S.hour > 17 ? '🌅' : '☀️'} ${WD[wd(S.day)]} · ${clock(S.hour)}
    <small>Day ${S.day} · Shop is <span class="${S.shopOpen ? 'open' : 'closed'}">${S.shopOpen ? 'OPEN' : 'CLOSED'}</span>${we ? ' · Market day' : ''}</small>`;
  const li = (k, t) => `<div class="${ch[k] ? 'done' : ''}">${ch[k] ? '☑' : '☐'} ${t}</div>`;
  $('todo').innerHTML = S.hour >= 17.5 || (ch.open && !we)
    ? `<b>${S.hour >= 17.5 ? 'Evening' : 'Shop day'}</b>${we || S.hour >= 17.5 ? '' : `<div>☐ Make shoes for customers</div>`}${we ? '' : li('close', 'Close the shop')}${li('supper', 'Eat supper')}<div>☐ Go to bed</div>`
    : `<b>Morning chores</b>${li('water', 'Fetch water')}${li('fire', 'Light the fire')}${li('eggs', 'Collect the eggs')}${li('eat', 'Eat breakfast')}`
      + (we ? `<div class="${S.market ? 'done' : ''}">${S.market ? '☑' : '☐'} Go to the market</div>` : li('sweep', 'Sweep the shop') + li('open', 'Open the shop'));
  const bar = (v, c) => `<div class="bar"><i style="width:${clamp(v, 0, 100)}%;background:${v < 25 ? '#d0342c' : c}"></i></div>`;
  $('stats').innerHTML = `<span class="coins">🪙 ${S.coins}</span> &nbsp; <span style="color:#b8860b;font-size:20px">${stars()}</span>
    ${bar(S.rep, '#e0a92e')}🍞 Food${bar(S.hunger, '#6fae4f')}💤 Energy${bar(S.energy, '#4a8fd9')}`;
  $('orders').innerHTML = S.orders.map(o => {
    const mine = S.carry?.id === o.id, late = o.late || o.dueDay < S.day;
    const next = o.state === 'done' ? '✅ Ready!' : o.state === 'todo' ? 'Start: take leather' : 'Next: ' + STEP[nextStep(o)].verb.toLowerCase();
    return `<div class="o panel ${o.state === 'done' ? 'ready' : late ? 'late' : ''} ${mine ? 'mine' : ''}"><b>👞 ${desc(o)}</b><br>for ${o.name} · due ${dueText(o)}<br>${next}</div>`;
  }).join('');
  const it = (n, v) => `<span class="${v ? '' : 'zero'}">${n} ${v}</span>`;
  const s = S.stock, f = S.food, bk = Object.keys(S.basket);
  $('stock').innerHTML = `${it('Leather', s.leather)} · ${it('Thread', s.thread)} · ${it('Nails', s.nails)} · ${it('Wax', s.wax)} · ${it('Dye', s.dye)} · ${it('Buckles', s.buckle)}<br>
    ${it('Bread', f.bread)} · ${it('Eggs', f.egg)} · ${it('Cheese', f.cheese)} · ${it('Hot meals', f.meal)}${f.broth ? ' · Broth ' + f.broth : ''} · ${it('Water', S.water)}`
    + (bk.length ? `<br>🧺 In your basket: ${bk.map(k => `${ITEM[k].n} ${S.basket[k]}`).join(', ')}` : '');
  const g = goal(); $('goal').textContent = g ? '➜ ' + g[0] : '';
  drawHud.goal = g;
}

// ---------- start, menu, pause ----------
function start(fresh) {
  [...custs].forEach(removeCust);
  S = fresh ? newState() : (loadSave() ?? newState());
  mode = 'play'; dlg = mini = busy = null; stopMini(); paused = sleeping = false; S.food.broth ??= 0;
  $('dlgWrap').classList.remove('on'); $('mini').style.display = $('busy').style.display = 'none';
  $('menu').classList.add('hidden'); $('hud').classList.add('on'); $('fade').style.opacity = 0;
  pl.x = P.start[0]; pl.z = P.start[1]; pl.rot = 1.2; cam.yaw = 0; cam.dist = 15; wasHome = true;
  for (const o of S.orders) if (o.where === 'hand') o.where = 'shelf';
  S.carry = null; sync();
  if (fresh) { save(); openDlg(`<div class="big">👞</div><h2>Good morning, cobbler!</h2>It is Thursday, in the year 1500, in the little Dutch village of <b>Lindendijk</b>. Your shop is at the front of your house, under the big pointed gable, and you live in the kitchen at the back.<br><br>
    Do your <b>morning chores</b>, then <b>open the shop</b>. Make shoes for your customers with your tools. On <b>Saturday and Sunday</b>, walk to the market for more supplies.<br><br>Every job is done with your own hands, so take care: clumsy work spills water, cracks eggs and bends nails!<br>Follow the <b style="color:#b8860b">yellow marker</b>.`,
    [{ label: 'Let\'s go! <kbd>E</kbd>', keys: ['KeyE', 'Enter', 'Space', 'Escape'] }]); }
}
function toMenu() {
  if (mode === 'play' && S) save();
  mode = 'menu'; dlg = null; $('dlgWrap').classList.remove('on');
  $('menu').classList.remove('hidden'); $('hud').classList.remove('on');
  $('btnCont').style.display = loadSave() ? '' : 'none';
  const s = loadSave(); if (s) $('btnCont').textContent = `Keep playing (day ${s.day})`;
}
$('btnNew').onclick = () => start(true);
$('btnCont').onclick = () => start(false);
function pauseDlg() {
  openDlg('<h2>Paused</h2>Your game is saved every morning when you wake up.', [
    { label: 'Keep playing', keys: ['Escape', 'Enter', 'KeyE'] }, { label: 'Back to the menu', plain: 1, fn: toMenu }]);
}

// mouse: drag to turn the view, wheel to zoom
let drag = null;
$('c').addEventListener('pointerdown', e => { if (!mini) drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointerup', () => { drag = null; });
addEventListener('pointermove', e => {
  if (!drag) return;
  cam.yaw -= (e.clientX - drag.x) * 0.006; cam.pitch = clamp(cam.pitch + (e.clientY - drag.y) * 0.004, 0.3, 1.35);
  drag = { x: e.clientX, y: e.clientY };
});
addEventListener('wheel', e => { cam.dist = clamp(cam.dist + Math.sign(e.deltaY) * 1.5, 7, 30); }, { passive: true });

function collide(p, r = 0.35) {
  for (const [x1, z1, x2, z2] of W.colliders) {
    const cx = clamp(p.x, x1, x2), cz = clamp(p.z, z1, z2), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
    else { const l = p.x - x1, rr = x2 - p.x, t = p.z - z1, b = z2 - p.z, m = Math.min(l, rr, t, b);
      if (m === l) p.x = x1 - r; else if (m === rr) p.x = x2 + r; else if (m === t) p.z = z1 - r; else p.z = z2 + r; }
  }
  p.x = clamp(p.x, -40, 63.5); p.z = clamp(p.z, -21, 24);
}

// ---------- one step of the game ----------
function play(dt) {
  const dtH = dt / HOUR_SEC;
  S.hour += dtH;
  S.hunger = Math.max(0, S.hunger - dtH * 5.2);
  S.energy -= dtH * (S.hunger <= 0 ? 12 : 4.6);
  if (S.fuel > 0) S.fuel -= dtH;
  if (S.hour >= 23.98 || S.energy <= 0) return endDay(true);
  // the church bell rings the hours
  const hr = Math.floor(S.hour);
  if (hr !== play.hr) { if (play.hr !== undefined && hr >= 7 && hr <= 21) for (let i = 0; i < (hr === 12 ? 3 : 1); i++) setTimeout(() => { sfx(392, 2.2, 'sine', 0.035); sfx(786, 1.4, 'sine', 0.012); }, i * 1100); play.hr = hr; }
  updateCusts(dt, dtH);

  let prompt = null;
  pl.moving = 0;
  if (mini) {
    const r = updateMini(dt); if (r) endMini(r);
  } else if (busy) {
    busy.t += dt; busy.tick -= dt; $('busyFill').style.width = Math.min(100, busy.t / busy.sec * 100) + '%';
    if (busy.tick <= 0) { busy.tick = 0.32; pl.swing = 1; busy.snd === 'sweep' ? noise(0.2, 0.07, 2400) : busy.snd === 'bubble' ? sfx(rand(200, 400), 0.1, 'sine', 0.05, 200) : busy.snd === 'munch' ? noise(0.08, 0.08, 500) : sfx(rand(300, 340), 0.12, 'sawtooth', 0.02, 60); }
    if (busy.t >= busy.sec) { const b = busy; busy = null; $('busy').style.display = 'none'; b.done(); }
  } else {
    const ax = axisX(), ay = axisY();
    if (ax || ay) {
      let mx = Math.cos(cam.yaw) * ax - Math.sin(cam.yaw) * ay, mz = -Math.sin(cam.yaw) * ax - Math.cos(cam.yaw) * ay;
      const l = Math.hypot(mx, mz); mx /= l; mz /= l;
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const sp = (run ? 6.6 : 4.3) * (S.hunger <= 0 ? 0.6 : 1);
      if (run) S.energy -= dtH * 5;
      pl.x += mx * sp * dt; pl.z += mz * sp * dt; collide(pl);
      pl.rot += wrapAngle(Math.atan2(mx, mz) - pl.rot) * Math.min(1, dt * 12);
      pl.moving = run ? 1.4 : 1; pl.phase += dt * (run ? 13 : 9.5);
      if (Math.sin(pl.phase) > 0.96 && !pl.stepped) { noise(0.04, 0.025, inHouse() ? 300 : 1200); pl.stepped = 1; } else if (Math.sin(pl.phase) < 0) pl.stepped = 0;
    }
    prompt = nearThing();
    if (prompt?.act && wasPressed('KeyE', 'Space')) {
      pl.rot = Math.atan2(prompt.thing.x - pl.x, prompt.thing.z - pl.z); prompt.act(); prompt = null;
    } else if (wasPressed('Escape')) pauseDlg();
  }
  $('prompt').innerHTML = prompt ? (prompt.act ? `<kbd>E</kbd> ${prompt.t}` : prompt.t) : '';
  $('prompt').className = 'panel' + (prompt && !prompt.act ? ' no' : '');

  const home = inHouse();
  if (home && !wasHome) unloadBasket();
  wasHome = home;
  if (S.hunger <= 0 && !play.warned) { play.warned = 1; toast('You are very hungry! Eat something.'); } else if (S.hunger > 20) play.warned = 0;
}

let last = performance.now();
function frame(now) { requestAnimationFrame(frame); tick(now); }
function tick(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now; time += dt;

  if (dlg) { dlg.btns.forEach((b, i) => { if (dlg && b.keys && wasPressed(...b.keys)) pressDlg(i); }); }
  else if (mode === 'play' && !sleeping) play(dt);
  if (!mini && keys.has('ArrowLeft')) cam.yaw -= dt * 1.8;
  if (!mini && keys.has('ArrowRight')) cam.yaw += dt * 1.8;

  const hour = mode === 'menu' ? 9.5 + Math.sin(time * 0.05) * 2 : S.hour;
  const people = [pl, ...custs];
  W.update(dt, time, hour, S ? weekend(S.day) : false, mode === 'menu' ? [] : people, S ? S.fuel > 0 : true, mode !== 'menu', mode === 'menu' ? null : pl);
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.life -= dt; b.vy -= 9 * dt; b.m.position.x += b.vx * dt; b.m.position.y += b.vy * dt; b.m.position.z += b.vz * dt;
    if (b.life <= 0) { scene.remove(b.m); b.m.geometry.dispose(); bits.splice(i, 1); }
  }

  // the cobbler
  pl.swing = Math.max(0, pl.swing - dt * 4);
  const gy = groundY(pl.x, pl.z);
  player.position.set(pl.x, gy, pl.z); player.rotation.y = pl.rot;
  animPerson(player, pl.phase, pl.moving ? 1 : 0, mini || busy ? 'work' : S?.carry ? 'carry' : null, Math.sin(pl.swing * Math.PI));
  player.visible = mode !== 'menu';

  // the camera, and the roof that lifts off when you are indoors
  const focus = new THREE.Vector3(pl.x, 1.2 + gy, pl.z);
  if (mode === 'menu') {
    const a = Math.sin(time * 0.08) * 0.8; camera.position.set(Math.sin(a) * 19, 7.5, 3 + Math.cos(a) * 19); camera.lookAt(0, 4.4, 3);
    W.upper.visible = true; W.occlude(null); focus.set(3, 0, 3);
  } else {
    const cp = Math.cos(cam.pitch), d = cam.dist;
    camera.position.set(pl.x + Math.sin(cam.yaw) * cp * d, 1.2 + gy + Math.sin(cam.pitch) * d, pl.z + Math.cos(cam.yaw) * cp * d);
    camera.lookAt(focus);
    W.upper.visible = !inHouse(pl.x, pl.z, 0.4);
    W.occlude(camera.position, focus);
  }
  W.setTime(hour, focus);

  // marker and speech bubbles
  const g = mode === 'play' && !dlg ? drawHud.goal : null;
  guide.visible = !!g?.[1];
  if (guide.visible) { guide.position.set(g[1][0], 2.7 + groundY(g[1][0], g[1][1]) + Math.sin(time * 4) * 0.25, g[1][1]); guide.rotation.y = time * 2; }
  const v = new THREE.Vector3();
  for (const c of custs) {
    v.set(c.x, 2.5, c.z).project(camera);
    c.b.style.left = (v.x + 1) / 2 * innerWidth + 'px'; c.b.style.top = (1 - v.y) / 2 * innerHeight + 'px';
    c.b.style.visibility = v.z < 1 && (c.state === 'wait' || c.b.textContent.length > 1 && c.state === 'out') ? 'visible' : 'hidden';
  }
  if (mode === 'play') { hudT -= dt; if (hudT <= 0) { hudT = 0.25; drawHud(); } }
  renderer.render(scene, camera);
  endFrame();
}

// ---------- test hooks (only used when checking the game from the command line) ----------
const hash = Object.fromEntries(location.hash.slice(1).split('&').filter(Boolean).map(s => s.split('=')));
window.G = { get S() { return S; }, pl, cam, custs: () => custs, things, start, spawnCust, makeOffer, sync, pressDlg, endDay, drawHud };
toMenu();
if ('go' in hash) {
  start(true); pressDlg(0);
  if (hash.day) S.day = +hash.day;
  if (hash.h) S.hour = +hash.h;
  if (hash.x) { pl.x = +hash.x; pl.z = +hash.z; wasHome = inHouse(); }
  if (hash.yaw) cam.yaw = +hash.yaw;
  if (hash.dist) cam.dist = +hash.dist;
  if ('demo' in hash) {
    Object.assign(S.chores, { water: 1, fire: 1, eggs: 1, eat: 1, sweep: 1, open: 1 }); S.shopOpen = true; S.water = 6; S.fuel = 8; S.dust = [0, 0, 0, 0]; S.rep = 62; S.coins = 47; S.eggsReady = 0;
    S.orders.push({ id: 90, kind: 'fancy', color: 'red', name: NAMES[3], look: 3, price: 37, dueDay: S.day + 1, pickupHour: 12, step: 3, q: 2.5, late: 0, visited: false, state: 'wip', where: 'hand' },
      { id: 91, kind: 'boots', color: 'brown', name: NAMES[7], look: 7, price: 25, dueDay: S.day, pickupHour: 23, step: 4, q: 3.5, late: 0, visited: false, state: 'done', where: 'shelf' },
      { id: 92, kind: 'repair', color: 'brown', name: NAMES[0], look: 0, price: 6, dueDay: S.day, pickupHour: 23, step: 0, q: 0, late: 0, visited: false, state: 'wip', where: 'shelf' });
    S.carry = { t: 'shoe', id: 90 }; S.nextCust = 99;
    const c = spawnCust('new', { ...makeOffer(), kind: 'boots', look: 5, name: NAMES[5] }); c.x = P.door[0]; c.z = 7; c.path = [[P.door[0], 5.2], P.queue[0]];
  }
  sync();
  if (hash.mini) {
    const M = { strike: { art: 'sole', n: 5, band: [0.45, 0.8], sweet: [0.57, 0.7], speed: 1.15, wob: 9 }, chop: { art: 'log', n: 3, band: [0.7, 1], sweet: [0.88, 1], speed: 1.05, wob: 15 },
      crank: {}, nest: { n: 3 }, pot: { speed: 1.25 }, steer: { len: 700, speed: 96 }, seam: { n: 6, speed: 78 }, dip: { color: '#b5332b', speed: 1 }, rub: { color: '#8b5a2b', time: 8 } };
    startMini(hash.mini === 'chop' ? 'strike' : hash.mini, 'Test: ' + hash.mini, 'Test', M[hash.mini], r => toast(JSON.stringify(r)));
  }
}
if ('fps' in hash) { let n = 0; setInterval(() => { $('err').textContent = `${n} fps, ${renderer.info.render.calls} calls, ${renderer.info.render.triangles} tris`; n = 0; }, 1000); (function tick() { n++; requestAnimationFrame(tick); })(); }
if (hash.warp) for (let i = 0; i < +hash.warp; i++) tick(last + 33);   // run ahead, for test screenshots
if ('selftest' in hash) selftest();
requestAnimationFrame(frame);

function selftest() {
  const log = [], out = document.createElement('pre'); out.id = 'selftest'; document.body.append(out);
  const use = name => { const t = things.find(t => t.name === name); pl.x = t.x; pl.z = t.z; const i = t.info(); log.push(`${name}: ${i ? i.t : 'null'}${i?.act ? '' : ' [no]'}`); i?.act?.(); return !!i?.act; };
  const arrive = c => { c.x = P.queue[0][0]; c.z = P.queue[0][1]; c.path = []; c.state = 'wait'; };
  try {
    AUTO = true; start(true); pressDlg(0);
    ['well', 'barrel', 'chop', 'hearth', 'coop', 'hearth', 'table', 'dust0', 'dust1', 'dust2', 'dust3', 'door'].forEach(use);
    log.push('chores ' + JSON.stringify(S.chores) + ' rep ' + S.rep);
    S.hour = 9;
    for (const kind of ['shoes', 'repair', 'fancy', 'boots']) {
      S.stock.buckle = 1; S.stock.leather = 4;
      arrive(spawnCust('new', { ...makeOffer(), kind, color: kind === 'fancy' ? 'red' : 'brown' })); use('counter'); pressDlg(0);
      const o = S.orders[S.orders.length - 1];
      use(kind === 'repair' ? 'shelf' : 'rack');
      for (const st of KIND[kind].steps) use(st);
      log.push(`${kind}: state ${o.state} q ${o.q.toFixed(1)}`);
      use('shelf');
      const before = S.coins;
      arrive(spawnCust('pickup', { orderId: o.id, name: o.name, look: o.look })); use('counter'); pressDlg(0);
      log.push(`paid ${S.coins - before}, rep ${S.rep}, orders ${S.orders.length}, custs ${custs.length}`);
    }
    // an order that is not ready, twice
    arrive(spawnCust('new', { ...makeOffer(), kind: 'shoes' })); use('counter'); pressDlg(0);
    const o = S.orders[0];
    for (let i = 0; i < 2; i++) { arrive(spawnCust('pickup', { orderId: o.id, name: o.name, look: o.look })); use('counter'); pressDlg(0); log.push(`late ${i}: rep ${S.rep} orders ${S.orders.length}`); }
    S.day = 3; sync(); use('stall-tanner'); pressDlg(0); pressDlg(0); pressDlg(1);
    use('stall-peddler'); use('stall-baker'); pressDlg(0); pressDlg(1);
    log.push('basket ' + JSON.stringify(S.basket) + ' coins ' + S.coins);
    pl.x = 0; pl.z = 9; wasHome = false; play(0.016); pl.x = 0; pl.z = 3; play(0.016);
    log.push('stock ' + JSON.stringify(S.stock) + ' food ' + JSON.stringify(S.food));
    use('bed'); use('door'); S.hour = 19; use('bed'); pressDlg(0);
    log.push(`day ${S.day} hour ${S.hour} goal ${goal()[0]}`);
    for (let i = 0; i < 400; i++) play(0.05);
    drawHud(); log.push('hud ok, hour ' + S.hour.toFixed(2));
    log.push('SELFTEST DONE');
  } catch (e) { log.push('FAIL ' + e.stack); }
  AUTO = false; out.textContent = log.join('\n');
}
