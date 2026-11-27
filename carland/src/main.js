// Car Soccer: the menu, the drawing loop, and the glue between a match and the ABV server.
import { THREE, wasPressed, endFrame, disposeScene, sfx, clamp, coarse } from './common.js';
import { setPlaying } from './touch.js';
import { createSoccer } from './soccer.js';
import { createMatch } from './online.js';
import { AbvNet } from '../vendor/abv-net.js';
import { AbvLobby } from '../vendor/abv-lobby.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// Sharp but not too heavy: at most 2 pixels per CSS pixel, and 1.5 on phones.
const phone = coarse && Math.min(screen.width, screen.height) < 600;
renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const hud = { top: $('top'), banner: $('banner'), help: $('help'), boost: $('boost'), boostFill: $('boostFill'), arrow: $('arrow'),
  tags: $('tags'), note: $('note') };
const menu = $('menu'), menuMsg = $('menuMsg');
let game = null;     // the match on the screen (solo or online)
let match = null;    // the online part of it, when it is an online match
const test = { matchSeconds: 0, record: false, render: true };   // knobs for the automated checks (see __soccer below)

function clearHud() {
  hud.top.innerHTML = ''; hud.banner.innerHTML = ''; hud.help.innerHTML = ''; hud.tags.innerHTML = '';
  hud.boost.style.display = 'none'; hud.arrow.style.display = 'none';
  hud.banner.style.color = '#fff';
}
function stop() {
  if (game) disposeScene(game.scene);
  match?.dispose();
  game = null; match = null;
  clearHud();
  updateNote();
}
function begin(driver) {
  game = createSoccer({ hud, restart: start, driver });
  menu.classList.add('hidden');
  menuMsg.textContent = '';
  resize();
  sfx(660, 0.1, 'triangle');
}
function start() { stop(); begin(null); }
function toMenu(message = '') { stop(); menuMsg.textContent = message; menu.classList.remove('hidden'); }

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (game) {
    const aspect = innerWidth / innerHeight;
    game.camera.aspect = aspect;
    game.camera.fov = aspect < 1 ? 62 + (1 - aspect) * 60 : 62;   // a tall screen (iPad held upright) sees wider
    game.camera.updateProjectionMatrix();
  }
}
addEventListener('resize', resize);
resize();

// ---------- online ----------
const TITLES = { versus: 'Car Soccer: Versus', teamup: 'Car Soccer: Team up' };
const net = new AbvNet({ game: 'carsoccer' });
// Esc while the room screen is up in the middle of a match means "back to the game". Left alone, the lobby takes
// Esc as "leave the room", which is easy to do by accident. This listener must be added before the lobby adds its own.
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !lobby.isOpen || !lobby.playing || lobby.sub || !net.room) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  lobby.close();
}, true);
const lobby = new AbvLobby(net, { title: 'Car Soccer', min: 2, max: 4, mode: 'versus', onStart: startOnline, onBack: () => toMenu(), onResume: () => {} });
const roster = new Map();   // everyone seen in the room, so we can still name a player after they left
let seenRoom = false;       // has this window been in a room yet?
let lastHost = null;        // who was the host at the last room news
let closedAt = -1e9;        // when a match last ended because the room went away

// A menu card was picked. Versus is for 2 to 4 players. Team up is for 2, because Blue has two cars.
function openLobby(mode) {
  lobby.opts.mode = mode;
  lobby.opts.max = mode === 'teamup' ? 2 : 4;
  lobby.opts.title = TITLES[mode];
  menuMsg.textContent = '';
  lobby.open();
}
// Esc or "Play again" in an online match: show the room. The match keeps running behind it.
function openRoom() {
  if (match) lobby.open({ playing: !match.over });
}
// Everyone gets this when the host presses Start in the lobby.
function startOnline() {
  stop();
  match = createMatch(net, { mode: lobby.opts.mode, blocked: () => lobby.isOpen, again: openRoom, test });
  begin(match);
  updateNote();
}

net.on('msg', (d, from) => {
  if (!d || typeof d !== 'object' || !net.room || net.room.game !== net.game) return;
  if (d.t === 'i') return void match?.onInput(d, from);
  if (d.t === 'h') {
    // A guest tells the host where the match stands. That matters only when we are the host and know nothing:
    // this window was opened (again) while the match was running somewhere else.
    const live = !!d.s && d.s.p !== 3 && Array.isArray(d.s.seats) && d.s.seats.includes(from);
    if (!net.isHost || match || !live) return;
    if (lobby.isOpen) lobby.close();
    startOnline();
    if (!match.adopt(d.s)) toast('Starting a new match.');
    return;
  }
  if (d.t !== 's' || from !== net.room.host) return;
  // A snapshot of a match we are not showing: we missed Start (we were reconnecting, or this window was reopened).
  if (!match || (match.matchId != null && match.matchId !== d.m && !net.isHost)) {
    const mine = d.p !== 3 && Array.isArray(d.seats) && d.seats.includes(net.me?.id);
    if (mine) { if (lobby.isOpen && !lobby.playing) lobby.close(); startOnline(); }
    else if (!match) return;
  }
  match.onSnap(d, from);
});

net.on('room', (room, why, who) => {
  // A player keeps their seat for a little while after closing a game, and the server hands it back to whichever
  // ABV game they open next. A room that belongs to another game is of no use here: leave it.
  if (room && room.game !== net.game) return void net.leave();
  if (!room) {
    roster.clear(); lastHost = null;
    if (match) { lobby.close(); toMenu(why === 'leave' ? 'You left the match.' : 'The room closed.'); closedAt = performance.now(); }
    return;
  }
  // The same goes for a seat from an earlier Car Soccer window when nobody else is there any more: start fresh.
  const stale = !seenRoom && why === 'back' && who === net.me?.id && !room.players.some(p => p.id !== who && !p.away);
  if (stale) return void net.leave();
  seenRoom = true;
  if (TITLES[room.mode] && lobby.opts.title !== TITLES[room.mode]) {   // joined a friend's room with a code: it may be the other kind
    lobby.opts.title = TITLES[room.mode];
    if (lobby.isOpen) lobby.render();
  }
  if (match && who && who !== net.me?.id) {
    const p = roster.get(who) || room.players.find(q => q.id === who);
    const name = p ? `${p.avatar} ${p.name}` : 'A player';
    const alone = room.players.filter(q => !q.away).length <= 1 ? ' It is you and the robots now!' : '';
    if (why === 'away') toast(`${name} lost the connection. A robot is driving their car.${alone}`);
    else if (why === 'gone' || why === 'leave') toast(`${name} left. A robot took over their car.${alone}`);
    else if (why === 'back') toast(`${name} is back!`);
  }
  for (const p of room.players) roster.set(p.id, p);
  if (match && (why === 'back' || room.host !== lastHost)) match.tellHost();
  lastHost = room.host;
});

net.on('status', status => {
  // The server hung up on purpose: this player signed in somewhere else, or was blocked. Say why.
  if (status === 'offline' && !net.room && (match || performance.now() - closedAt < 1000)) {
    lobby.close();
    toMenu(net.lastError?.msg || 'Lost the game server.');
  }
  updateNote();
});

// The small line under the score: "Reconnecting…" while the server is out of reach, or the latest news.
let toastText = '', toastTimer = 0;
function toast(text, ms = 6000) {
  toastText = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastText = ''; updateNote(); }, ms);
  updateNote();
}
function updateNote() {
  hud.note.textContent = !match ? '' : net.status !== 'ready' ? '📡 Reconnecting…' : toastText;
}

// ---------- menu ----------
$('play').addEventListener('click', e => { e.currentTarget.blur(); start(); });
$('versus').addEventListener('click', e => { e.currentTarget.blur(); openLobby('versus'); });
$('teamup').addEventListener('click', e => { e.currentTarget.blur(); openLobby('teamup'); });

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!game) {
    if (lobby.isOpen) { /* the lobby has the keyboard */ }
    else if (wasPressed('Enter') || wasPressed('Space') || wasPressed('Digit1')) start();
    else if (wasPressed('Digit2')) openLobby('versus');
    else if (wasPressed('Digit3')) openLobby('teamup');
  } else if (wasPressed('Escape')) {
    if (match) openRoom(); else toMenu();
  } else {
    game.update(dt);
    if (game && test.render) renderer.render(game.scene, game.camera);
  }
  setPlaying(!!game && !lobby.isOpen);   // the touch controls show only while driving
  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for testing: index.html?play
if (new URLSearchParams(location.search).has('play')) start();
window.__carsoccer = { get game() { return game; } };

// For testing from the browser console (and the automated checks).
const xyz = v => [v.x, v.y, v.z].map(n => Math.round(n * 100) / 100);
window.__soccer = {
  net, lobby, test,
  get game() { return game; },
  get match() { return match; },
  get screen() { return lobby.isOpen ? 'lobby' : !game ? 'menu' : match ? 'online' : 'solo'; },
  /** Where everything is. Online, a guest sees the host's match a moment late; tick says which moment. */
  get state() {
    if (match) return match.state();
    const w = game?.driver.sim.w;
    return w ? { role: 'solo', me: 0, tick: w.tick, phase: w.state, phaseT: w.stateT, clock: w.clock, score: w.score.slice(), ball: xyz(w.ball.pos),
      cars: w.cars.map(c => ({ pos: xyz(c.pos), yaw: c.yaw, boost: c.boost, human: c.human, boosting: c.boosting, onGround: c.onGround })) } : null;
  },
  get banner() { return hud.banner.textContent; },
  get note() { return hud.note.textContent; },
  get menuMessage() { return menuMsg.textContent; },
  get stats() { return match?.stats || null; },
  /** Online: drive this player's car, e.g. setInput({ throttle: 1, steer: 0, boost: true, jump: true }). null gives the keyboard back. */
  setInput: inp => match?.setInput(inp),
  /** Shorten the match (test only). Online it works on the host; set test.matchSeconds before Start for a short match from the kickoff. */
  setClock: seconds => (match ? match.setClock(seconds) : game ? ((game.driver.sim.w.clock = seconds), true) : false),
  start: kind => (kind === 'versus' || kind === 'teamup' ? openLobby(kind) : start()),
  menu: () => toMenu(),
};
