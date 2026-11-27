// Crazy Eights: menus, turns, robots and online play.
//
// HOW ONLINE PLAY WORKS
// One player in the room is the host (the server picks; net.isHost). The host
// owns the game: it deals, checks every move with src/rules.js, and after each
// move sends the WHOLE game state to everybody ({ a: 'state', state }). The
// other players only send what they want to do ({ a: 'play' | 'draw' | 'pass' })
// to the host, and draw whatever state comes back.
//
// The state holds every hand, and every player gets all of it. Each screen
// just shows its own hand face up and the others face down. That keeps the
// code tiny and lets any player carry on as host if the host leaves. It also
// means a sneaky player could peek with the browser tools. This is a friendly
// kids' game, not a cheat-proof one.
import { THREE, sounds, sound, clamp, isPhone } from './common.js';
import { createTable, SEAT_COLORS } from './table.js';
import * as R from './rules.js';
import { suitIcon, suitColor } from './cards.js';
import { AbvNet } from '../vendor/abv-net.js';
import { AbvLobby } from '../vendor/abv-lobby.js';

const AWAY_MS = 12000;      // how long the host waits for a player who dropped out before playing for them
const $ = id => document.getElementById(id);
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}
/** Replaces everything inside el. Kids can be nodes, text, lists, or nothing. */
function fill(el, ...kids) { el.replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false)); }
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window */ } },
};

// ---------- the 3D view ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, isPhone() ? 1.5 : 2));   // phones: fewer pixels, cooler battery
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const table = createTable();

// ---------- what is going on ----------
let mode = 'menu';          // 'menu' | 'solo' | 'online'
let atTable = false;        // is the card table on screen (not the menu or the lobby)?
let state = null;           // the game state (see src/rules.js)
let myId = 'me';
let turnStamp = 0;          // when the current state arrived
let botWait = 1000;         // how long a robot "thinks" this time
let waitUntil = 0;          // nobody moves before this (the dealing animation)
let pending = 0;            // when I sent a move to the host and am still waiting for the answer
let satOut = false;         // I went back to the room in the middle of a round
let wasHost = false;
let awayAuto = '';          // the turn the host already started playing for an away player
let aloneFor = '';          // the game we already said "everyone left" about
let speed = 1;              // tests can make the robots faster
let overTimer = 0, robots = Number(store.get('crazyeights.robots')) || 2;
const awaySince = new Map();

const net = new AbvNet({ game: 'crazyeights' });
const lobby = new AbvLobby(net, { title: 'Crazy Eights', min: 2, max: 4, onStart: onLobbyStart, onBack: () => toMenu(), onResume: () => rejoin() });

const me = () => (state ? state.seats.findIndex(s => s.id === myId) : -1);
const isHost = () => mode === 'solo' || (mode === 'online' && net.status === 'ready' && net.isHost);
const locked = () => performance.now() < waitUntil || !!pending;
const RANK_NAMES = { A: 'ace', J: 'jack', Q: 'queen', K: 'king' };
const cardName = c => `${RANK_NAMES[R.rankOf(c)] || R.rankOf(c)} of ${R.SUIT_NAMES[R.suitOf(c)]}`;
const seatName = (s, i) => (i === me() ? 'You' : s.name);
const isRobot = s => s.robot || s.gone || s.out;

// ---------- showing a state ----------
function show(next) {
  const prev = state, now = performance.now();
  state = next;
  const my = me();
  const fresh = !prev || prev.gid !== next.gid || prev.round !== next.round;
  const dealing = fresh && next.last?.type === 'deal';
  table.sync(next, my, dealing ? 'deal' : fresh ? 'snap' : undefined);
  if (fresh) { hideOver(); table.stopParty(); closePicker(); }
  if (fresh || prev.seq !== next.seq) {
    turnStamp = now;
    botWait = (next.drew ? 700 : 900 + Math.random() * 700) / speed;
    pending = 0;
    const dealTime = dealing ? (350 + next.hands[0].length * next.seats.length * 95 + 900) / speed : 0;
    if (dealing) waitUntil = now + dealTime;
    if (atTable) effects(prev, next, my, fresh, dealTime);
  }
  refresh();
}

function effects(prev, next, my, fresh, dealTime) {
  const L = next.last || {};
  const who = L.seat != null && next.seats[L.seat] ? seatName(next.seats[L.seat], L.seat) : '';
  if (L.type === 'deal') feed('');
  else if (L.type === 'play') {
    sounds.play();
    if (L.eight) {
      setTimeout(sounds.eight, 140);
      table.sparkle(true);
      feed(`${who} played a wild 8 and picked ${R.SUIT_NAMES[L.suit]}!`);
    } else {
      table.sparkle(false);
      feed(`${who} played the ${cardName(L.card)}.`);
    }
  } else if (L.type === 'draw') {
    sounds.draw();
    if (L.reshuffled) sounds.shuffle();
    feed(`${who} drew a card.${L.reshuffled ? ' The pile was shuffled.' : ''}`);
  } else if (L.type === 'pass') {
    sounds.pass();
    feed(`${who} passed.`);
  }
  clearTimeout(overTimer);
  if (next.phase === 'over') {
    const justNow = !fresh && prev.phase === 'play';
    if (justNow) {
      const n = next.seats.length, view = my >= 0 ? my : 0;
      table.party((next.result.winner - view + n) % n);
      setTimeout(next.result.winner === my ? sounds.win : sounds.lose, 350);
    }
    overTimer = setTimeout(showOver, justNow ? 1300 : 0);
  } else if (next.turn === my && (fresh || prev.turn !== my || prev.turnNo !== next.turnNo)) {
    setTimeout(() => {
      if (state === next && atTable) { sounds.turn(); pop('Your turn!'); }
    }, dealTime || 300);
  }
}

let feedText = '';
function feed(text) { feedText = text; }
function pop(text) {
  const el = $('pop');
  el.textContent = text;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}
let toastTimer = 0;
function toast(text, ms = 2200) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function nope(text) { sounds.nope(); toast(text); }

// ---------- the HUD ----------
function refresh() {
  $('hud').classList.toggle('hidden', !atTable);
  $('netChip').classList.toggle('hidden', !(atTable && mode === 'online' && net.status !== 'ready'));
  if (!atTable) return;
  if (!state) {
    table.setPlayable(null, 0); table.setTurn(-1);
    fill($('scores')); fill($('labels'));
    $('suitChip').classList.add('hidden'); $('drawChip').classList.add('hidden'); $('passBtn').classList.add('hidden');
    $('pill').className = 'panel';
    fill($('pill'), '🃏 Shuffling the cards…');
    return;
  }
  const my = me(), n = state.seats.length, view = my >= 0 ? my : 0;
  const playing = state.phase === 'play';
  const myTurn = playing && state.turn === my;
  const free = myTurn && !locked();
  const plays = free ? R.legalPlays(state, my) : [];
  const drawable = free && !state.drew && R.canDraw(state);
  table.setPlayable(free ? new Set(plays) : null, drawable ? (plays.length ? 1 : 2) : 0);
  table.setTurn(playing ? (state.turn - view + n) % n : -1);
  const away = id => mode === 'online' && !!net.players.find(p => p.id === id)?.away;

  // scores
  fill($('scores'), h('h3', {}, `Round ${state.round} · Scores`), state.seats.map((s, i) =>
    h('div', { class: 'row' + (playing && state.turn === i ? ' turn' : '') },
      h('span', { class: 'dot', style: `background:${SEAT_COLORS[i]}` }),
      h('span', {}, isRobot(s) && !s.robot ? '🤖' : s.avatar),
      h('span', { class: 'nm' }, s.name + (i === my && s.name !== 'You' ? ' (you)' : '')),
      h('span', { class: 'cnt' }, h('i', {}), String(state.hands[i].length)),
      h('span', { class: 'pts' }, String(state.scores[i])))));

  // name tags over the other players
  const A = table.anchors();
  fill($('labels'), state.seats.map((s, i) => {
    const rel = (i - view + n) % n;
    if (rel === 0 && my >= 0) return null;
    const cardsLeft = state.hands[i].length;
    const note = s.gone ? '🤖 robot (they left)' : s.out ? '🤖 robot playing' : away(s.id) ? '📡 reconnecting…'
      : playing && state.turn === i ? 'thinking…' : cardsLeft === 1 ? 'last card!' : '';
    const a = A.seats[rel];
    const x = clamp(a.x * innerWidth, a.align === 'above' ? 110 : 8, innerWidth - (a.align === 'above' ? 110 : 8)), y = Math.max(a.y * innerHeight, 62);
    return h('div', { class: `seat ${a.align}` + (playing && state.turn === i ? ' turn' : '') + (away(s.id) ? ' away' : ''),
      style: `left:${x}px;top:${y}px;border-color:${SEAT_COLORS[i]}` },
      h('span', { class: 'av' }, s.gone || s.out ? '🤖' : s.avatar),
      h('div', {}, h('b', {}, s.name), h('small', {}, `${cardsLeft} card${cardsLeft === 1 ? '' : 's'}${note ? ' · ' + note : ''}`)));
  }));

  // under the piles: how many cards are left to draw, and which suit to match
  const top = R.topCard(state), wild = R.isEight(top);
  const chip = $('suitChip');
  chip.classList.remove('hidden');
  const wasSuit = chip.dataset.suit;
  chip.dataset.suit = state.suit + (wild ? '8' : '');
  fill(chip, h('small', {}, wild ? 'Wild 8!' : 'Match'), suitIcon(state.suit, 26),
    h('span', { style: `color:${suitColor(state.suit)}` }, R.SUIT_NAMES[state.suit]));
  chip.style.left = A.suit.x * 100 + '%'; chip.style.top = A.suit.y * 100 + '%';
  if (wasSuit !== chip.dataset.suit) { chip.classList.remove('wild'); void chip.offsetWidth; }
  chip.classList.toggle('wild', wild);
  const dc = $('drawChip');
  dc.classList.remove('hidden');
  fill(dc, drawable ? '👆 Draw' : 'Draw', h('small', {}, state.draw.length ? `${state.draw.length} left` : state.discard.length > 1 ? 'shuffle!' : 'empty'));
  dc.classList.toggle('go', drawable && !plays.length);
  dc.style.left = A.draw.x * 100 + '%'; dc.style.top = A.draw.y * 100 + '%';
  placeOverHand();

  // whose turn
  const pill = $('pill');
  let text;
  if (!playing) text = '🏁 Round over!';
  else if (myTurn && locked()) text = '⭐ Your turn!';
  else if (myTurn) {
    text = state.drew ? '⭐ That card fits! Play it, or press Pass to keep it.'
      : plays.length ? '⭐ Your turn! Tap a glowing card.'
      : R.canDraw(state) ? '⭐ Your turn! Nothing fits, so tap the draw pile.'
      : '⭐ Your turn! Nothing to play or draw. Press Pass.';
  } else {
    const s = state.seats[state.turn];
    text = `${isRobot(s) && !s.robot ? '🤖' : s.avatar} ${s.name}${away(s.id) ? ' is reconnecting…' : ' is thinking…'}`;
  }
  pill.className = 'panel' + (myTurn ? ' mine' : '');
  fill(pill, text, feedText ? h('small', {}, feedText) : null);
  const pass = $('passBtn');
  pass.classList.toggle('hidden', !(free && R.canPass(state, my)));
  fill(pass, 'Pass ➜', h('small', {}, state.drew ? 'keep the card' : 'nothing to draw'));

  if ($('over').dataset.on) showOver();
  checkAlone();
}

function showOver() {
  if (!state || state.phase !== 'over' || !atTable) return;
  const my = me(), res = state.result, w = state.seats[res.winner];
  const box = $('over').firstElementChild;
  const hostName = net.players.find(p => p.id === net.room?.host)?.name || 'the host';
  const buttons = [];
  if (mode === 'solo') {
    buttons.push(h('button', { class: 'btn go', onclick: nextRound }, '▶ Play again'), h('button', { class: 'btn plain', onclick: () => toMenu() }, 'Menu'));
  } else {
    if (isHost()) buttons.push(h('button', { class: 'btn go', onclick: nextRound }, '▶ Next round'));
    buttons.push(h('button', { class: 'btn plain', onclick: () => backToRoom(false) }, '← Back to room'));
  }
  fill(box, 
    h('h2', {}, res.winner === my ? '🎉 You win the round!' : `${isRobot(w) && !w.robot ? '🤖' : w.avatar} ${w.name} wins the round!`),
    res.blocked ? h('p', {}, 'Nobody could move, so the fewest points wins.') : null,
    h('p', {}, `${res.winner === my ? 'You get' : w.name + ' gets'} `, h('b', { style: 'color:#ffd23f' }, `+${res.points} points`), ' for the cards the others still hold.'),
    h('table', {},
      h('tr', {}, h('th', {}, 'Player'), h('th', { class: 'n' }, 'Cards left'), h('th', { class: 'n' }, 'Worth'), h('th', { class: 'n' }, 'Score')),
      state.seats.map((s, i) => h('tr', { class: i === res.winner ? 'win' : '' },
        h('td', {}, `${isRobot(s) && !s.robot ? '🤖' : s.avatar} ${s.name}${i === my && s.name !== 'You' ? ' (you)' : ''}`),
        h('td', { class: 'n' }, String(state.hands[i].length)),
        h('td', { class: 'n' }, String(res.left[i])),
        h('td', { class: 'n' }, String(state.scores[i]) + (i === res.winner ? ' ⭐' : ''))))),
    alone() ? h('p', { style: 'opacity:.85' }, 'Everyone else left, so robots are playing their seats.') : null,
    mode === 'online' && !isHost() ? h('p', { style: 'opacity:.85' }, `Waiting for ${hostName} to deal the next round…`) : null,
    h('div', { class: 'btnrow' }, buttons));
  closeAsk();
  $('over').classList.remove('hidden');
  $('over').dataset.on = '1';
}
function hideOver() {
  clearTimeout(overTimer);
  $('over').classList.add('hidden');
  delete $('over').dataset.on;
}

function ask(title, text, buttons) {
  const box = $('ask').firstElementChild;
  fill(box, h('h2', {}, title), h('p', {}, text),
    h('div', { class: 'btnrow' }, buttons.map(b => h('button', { class: 'btn ' + (b.cls || ''), onclick: () => { closeAsk(); b.fn?.(); } }, b.label))));
  $('ask').classList.remove('hidden');
}
function closeAsk() { $('ask').classList.add('hidden'); }

/** Online, and every other seat is a robot now (the others left or went back to the room)? */
const alone = () => mode === 'online' && !!state && me() >= 0 && state.seats.every((s, i) => i === me() || s.gone || s.out);
function checkAlone() {
  if (!atTable || !alone() || aloneFor === state.gid) return;
  aloneFor = state.gid;
  if (state.phase !== 'play') return;      // the round-over box says it instead
  ask('Everyone else left', 'Robots are playing the other seats now. You can finish the round against them, or go back to the room.',
    [{ label: '← Back to room', fn: () => backToRoom(state?.phase === 'play') }, { label: 'Keep playing', cls: 'go' }]);
}

// ---------- making moves ----------
/** Sends a move: straight into the rules if we are the host, otherwise to the host. */
function submit(action) {
  if (!state) return false;
  if (isHost()) {
    const r = R.applyAction(state, me(), action);
    if (r.ok) commit(r.state);
    return r.ok;
  }
  if (mode !== 'online' || net.status !== 'ready' || !net.room) return false;
  net.send(action, net.room.host);
  pending = performance.now();
  refresh();
  return true;
}
function myTurnCheck() {
  if (!state || state.phase !== 'play' || !atTable) return false;
  if (state.turn !== me()) { nope("It's not your turn yet."); return false; }
  return !locked();
}
function playCard(card, suit) {
  if (!myTurnCheck()) return false;
  if (!R.legalPlays(state, me()).includes(card)) {
    nope(state.drew ? 'You can only play the card you just drew.' : "That card doesn't fit. Match the suit or the number!");
    return false;
  }
  if (R.isEight(card) && !R.SUITS.includes(suit)) { openPicker(card); return false; }
  return submit({ a: 'play', card, suit });
}
function drawCard() {
  if (!myTurnCheck()) return false;
  if (state.drew) { nope('You already drew. Play that card or press Pass.'); return false; }
  if (!R.canDraw(state)) { nope('No cards left to draw. Press Pass.'); return false; }
  return submit({ a: 'draw' });
}
function passTurn() {
  if (!myTurnCheck()) return false;
  if (!R.canPass(state, me())) { nope('Draw a card first.'); return false; }
  return submit({ a: 'pass' });
}

let pickerCard = null;
function openPicker(card) {
  pickerCard = card;
  sounds.click();
  fill($('picker').querySelector('.suits'), R.SUITS.map(s =>
    h('button', { onclick: () => { const c = pickerCard; closePicker(); playCard(c, s); } }, suitIcon(s, 64), R.SUIT_NAMES[s])));
  $('picker').classList.remove('hidden');
}
function closePicker() { pickerCard = null; $('picker').classList.add('hidden'); }

// ---------- being the host ----------
function commit(next) {
  show(next);
  broadcast();
}
function broadcast(to) {
  if (mode === 'online' && net.room && state) net.send({ a: 'state', state }, to);
}
function hostNewGame() {
  const seats = net.players.slice(0, 4).map(p => ({ id: p.id, name: p.name, avatar: p.avatar }));
  if (seats.length < 2) return;
  commit(R.newGame(seats));
}
function nextRound() {
  if (!state || state.phase !== 'over' || !isHost()) return;
  sounds.click();
  commit(R.dealRound(state));
}
function setSeatFlag(seat, flag, value) {
  if (!state || seat < 0 || state.seats[seat][flag] === value) return;
  const seats = state.seats.map((s, i) => (i === seat ? { ...s, [flag]: value } : s));
  commit({ ...state, seats, seq: state.seq + 1, last: { type: 'seat' } });
}
/** A player who is no longer in the room gets a robot in their seat. */
function syncSeats() {
  if (!net.room) return false;
  const here = new Set(net.players.map(p => p.id));
  const i = state.seats.findIndex(s => !s.robot && s.gone !== !here.has(s.id));
  if (i < 0) return false;
  setSeatFlag(i, 'gone', !here.has(state.seats[i].id));
  return true;
}

// The host's heartbeat: robots, players who dropped out, and little clean-ups.
let wasLocked = false;
function tick() {
  const now = performance.now();
  if (pending && now - pending > 2500) { pending = 0; refresh(); }
  const lockedNow = now < waitUntil;
  if (wasLocked && !lockedNow) refresh();
  wasLocked = lockedNow;
  // The lobby can open by itself over the table (a sign-in that ran out). Once we are back in, put it away.
  if (atTable && lobby.isOpen && mode === 'online' && net.status === 'ready' && net.room) lobby.close();
  if (!state || !isHost()) return;
  if (mode === 'online' && syncSeats()) return;
  if (state.phase !== 'play' || lockedNow) return;
  const seat = state.seats[state.turn];
  let auto = isRobot(seat), wait = botWait, since = turnStamp;
  if (!auto && mode === 'online' && seat.id !== myId) {
    const p = net.players.find(q => q.id === seat.id);
    if (p?.away) {      // dropped out: give them a moment to come back, then play for them
      const key = state.gid + ':' + state.round + ':' + state.turnNo;
      auto = true;
      if (awayAuto !== key) { wait = AWAY_MS / speed; since = Math.max(turnStamp, awaySince.get(seat.id) || 0); }
      if (now - since >= wait) awayAuto = key;
    }
  }
  if (!auto || now - since < wait) return;
  const r = R.applyAction(state, state.turn, R.botMove(state, state.turn));
  if (r.ok) commit(r.state);
}
setInterval(tick, 150);

// ---------- messages from the other players ----------
net.on('msg', (d, from) => {
  if (mode !== 'online' || !d || typeof d !== 'object' || !net.me) return;
  myId = net.me.id;
  if (d.a === 'state') {
    const s = d.state;
    if (!s || from !== net.room?.host || net.isHost) return;
    if (state && s.gid === state.gid && s.seq <= state.seq) {      // old news
      if (s.seq === state.seq && pending) { pending = 0; refresh(); }
      return;
    }
    show(s);
    // Dealt in while waiting in the room? Come and sit down.
    if (lobby.isOpen && !satOut && s.phase === 'play' && me() >= 0) enterTable();
    return;
  }
  if (!isHost() || !state) return;
  const seat = state.seats.findIndex(s => s.id === from);
  if (d.a === 'hello') return broadcast(from);
  if (seat < 0) return;
  if (d.a === 'sit') return setSeatFlag(seat, 'out', !!d.out);
  if (d.a === 'play' || d.a === 'draw' || d.a === 'pass') {
    if (state.seats[seat].out) setSeatFlag(seat, 'out', false);      // they are clearly back
    const r = R.applyAction(state, seat, { a: d.a, card: d.card, suit: d.suit });
    if (r.ok) commit(r.state); else broadcast(from);      // a wrong move: remind them what the table looks like
  }
});

net.on('room', (room, why, who) => {
  if (mode !== 'online') return;
  if (net.me) myId = net.me.id;
  if (!room) {
    wasHost = false;
    const kicked = why === 'lost' && ['replaced', 'blocked', 'auth'].includes(net.lastError?.code);
    if (atTable) return toMenu(why === 'leave' ? '' : kicked ? net.lastError.msg : 'The room closed, so the game ended.');
    state = null; satOut = false; hideOver(); closeAsk(); table.attract();
    return;
  }
  const now = performance.now();
  if (why === 'away') awaySince.set(who, now); else if (why === 'back') awaySince.delete(who);
  const hostNow = net.isHost && net.status === 'ready';
  if (hostNow && state && (!wasHost || why === 'back')) {
    // Just became the host (carry on from the last state we saw), or someone
    // came back and needs catching up: send everyone the whole state again.
    if (!wasHost) turnStamp = now;
    broadcast();
  } else if (hostNow && !wasHost && !state && atTable) hostNewGame();
  if (atTable && state && who !== myId) {
    const name = state.seats.find(s => s.id === who)?.name;
    if (name && why === 'away') toast(`📡 ${name} lost the connection…`);
    if (name && why === 'back') toast(`👋 ${name} is back!`);
    if (name && (why === 'gone' || why === 'leave')) toast(`${name} left. A robot takes over.`, 3200);
    if (hostNow && !wasHost) toast('👑 You are the host now.');
  }
  wasHost = hostNow;
  refresh();
});

net.on('status', s => {
  if (mode !== 'online') return;
  if (s === 'offline' && atTable) return toMenu(net.lastError?.msg || 'Lost the game server.');
  if (s !== 'ready') wasHost = false;
  else setTimeout(hello, 600);
  refresh();
});
/** Ask the host for the latest state (after a reconnect, or if the deal never arrived). */
function hello() {
  if (mode === 'online' && net.status === 'ready' && net.room && !net.isHost && (atTable || !state)) net.send({ a: 'hello' }, net.room.host);
}

// ---------- getting around ----------
function enterTable() {
  atTable = true;
  lobby.close();
  $('menu').classList.add('hidden');
  closeAsk();
  if (state) table.sync(state, me(), 'snap');
  refresh();
  if (state?.phase === 'over') showOver();
}
function onLobbyStart() {
  mode = 'online';
  myId = net.me.id;
  satOut = false;
  state = null;
  feedText = '';
  hideOver();
  table.attract();
  enterTable();
  if (net.isHost) hostNewGame(); else setTimeout(() => { if (!state) hello(); }, 2000);
}
function startSolo() {
  mode = 'solo';
  myId = 'me';
  state = null;
  feedText = '';
  const bots = [['Bolt', '🤖'], ['Pixel', '👾'], ['Rex', '🦖']].slice(0, robots);
  enterTable();
  commit(R.newGame([{ id: 'me', name: 'You', avatar: '😎' }, ...bots.map(([name, avatar], i) => ({ id: 'bot' + i, name, avatar, robot: true }))]));
}
/** Online: back to the waiting room. In the middle of a round a robot takes your seat. */
function backToRoom(midRound) {
  sounds.click();
  if (midRound && state && me() >= 0) {
    satOut = true;
    if (isHost()) setSeatFlag(me(), 'out', true); else if (net.room) net.send({ a: 'sit', out: true }, net.room.host);
  }
  atTable = false;
  hideOver(); closePicker(); closeAsk();
  refresh();
  // In the middle of a round the room stays locked and the lobby shows "Back to the game".
  lobby.open({ playing: !!midRound });
}
/** "Back to the game" in the lobby: sit down again and take your cards back from the robot. */
function rejoin() {
  if (!net.room) return;
  if (satOut && state && me() >= 0) {
    if (isHost()) setSeatFlag(me(), 'out', false); else net.send({ a: 'sit', out: false }, net.room.host);
  }
  satOut = false;
  enterTable();
}
function toMenu(note = '') {
  mode = 'menu';
  atTable = false;
  state = null;
  satOut = false;
  wasHost = false;
  pending = 0;
  hideOver(); closePicker(); closeAsk();
  lobby.close();
  table.attract();
  $('menu').classList.remove('hidden');
  $('menuNote').textContent = note;
  refresh();
}
function escape() {
  if (!$('howto').classList.contains('hidden')) return $('howto').classList.add('hidden');
  if (!$('picker').classList.contains('hidden')) return closePicker();
  if (!$('ask').classList.contains('hidden')) return closeAsk();
  if (!atTable) return;
  if (mode === 'solo') { sounds.click(); return toMenu(); }
  if (state && state.phase === 'play' && me() >= 0) {
    return ask('Leave the table?', 'A robot will play your cards while you are away.',
      [{ label: '← Back to room', fn: () => backToRoom(true) }, { label: 'Keep playing', cls: 'go' }]);
  }
  backToRoom(false);
}

// ---------- buttons, keys, mouse and touch ----------
$('playOnline').onclick = () => { sounds.click(); mode = 'online'; $('menu').classList.add('hidden'); $('menuNote').textContent = ''; lobby.open(); };
$('playRobots').onclick = () => { sounds.click(); startSolo(); };
$('showHow').onclick = () => { sounds.click(); $('howto').classList.remove('hidden'); };
$('howClose').onclick = () => { sounds.click(); $('howto').classList.add('hidden'); };
$('menuBtn').onclick = escape;
$('passBtn').onclick = passTurn;
$('drawChip').onclick = () => { if (atTable && state) drawCard(); };   // the D key, as a button
$('pickCancel').onclick = closePicker;
function paintRobots() { for (const b of $('robots').querySelectorAll('button')) b.classList.toggle('on', Number(b.dataset.n) === robots); }
for (const b of $('robots').querySelectorAll('button')) b.onclick = () => { robots = Number(b.dataset.n); store.set('crazyeights.robots', robots); sounds.click(); paintRobots(); };
paintRobots();
sound.on = store.get('crazyeights.sound') !== 'off';
function paintSound() { $('soundBtn').textContent = sound.on ? '🔊' : '🔇'; }
$('soundBtn').onclick = () => { sound.on = !sound.on; store.set('crazyeights.sound', sound.on ? 'on' : 'off'); paintSound(); sounds.click(); };
paintSound();

addEventListener('keydown', e => {
  if (lobby.isOpen || e.repeat) return;
  if (e.key === 'Escape') return escape();
  if (!atTable) return;
  if (e.code === 'Space') { e.preventDefault(); if (!$('passBtn').classList.contains('hidden')) passTurn(); }
  if (e.code === 'KeyD') drawCard();
  if (e.key === 'Enter' && $('over').dataset.on && isHost()) nextRound();
});

canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || !atTable || !state) return;
  const p = table.pick(e.clientX, e.clientY, canvas.getBoundingClientRect());
  const my = me(), free = state.phase === 'play' && state.turn === my && !locked();
  const can = free && p && (p.type === 'card' ? R.legalPlays(state, my).includes(p.card) : !state.drew && R.canDraw(state));
  table.setHover(can && p.type === 'card' ? p.card : null);
  canvas.style.cursor = can ? 'pointer' : '';
});
canvas.addEventListener('click', e => {
  if (!atTable || !state || performance.now() - touchUp < 800) return;   // a finger already did this one
  const p = table.pick(e.clientX, e.clientY, canvas.getBoundingClientRect());
  if (!p) return;
  if (p.type === 'card') playCard(p.card); else drawCard();
});
// Fingers: the card under the finger pops up while you press, so you can see which one you are on.
// Slide along the hand to choose another, and let go to play it. A quick tap plays the card straight away.
let touchId = null, touchUp = 0;
const fingerPick = e => (atTable && state ? table.pick(e.clientX, e.clientY, canvas.getBoundingClientRect()) : null);
function fingerHover(e) {
  const p = fingerPick(e);
  table.setHover(p?.type === 'card' ? p.card : null, 0.3);
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' || touchId !== null) return;
  touchId = e.pointerId;
  fingerHover(e);
});
canvas.addEventListener('pointermove', e => { if (e.pointerId === touchId) fingerHover(e); });
canvas.addEventListener('pointerup', e => {
  if (e.pointerId !== touchId) return;
  touchId = null;
  touchUp = performance.now();
  table.setHover(null);
  const p = fingerPick(e);
  if (!p) return;
  if (p.type === 'card') playCard(p.card); else drawCard();
});
canvas.addEventListener('pointercancel', e => { if (e.pointerId === touchId) { touchId = null; table.setHover(null); } });

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  table.resize(innerWidth, innerHeight);
  refresh();
}
/** The turn pill and the Pass button sit just above your hand, which grows a second row when it gets big. */
function placeOverHand() {
  const hud = $('hud').getBoundingClientRect();
  const handTop = innerHeight * (1 - table.handTop());
  $('hud').style.setProperty('--hand', Math.max(0, Math.round(hud.bottom - handTop)) + 'px');
}
addEventListener('resize', resize);
resize();
table.attract();

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  table.update(dt, now);
  renderer.render(table.scene, table.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// For testing from the browser console (and the headless tests).
window.__cards = {
  get state() { return state; },
  get me() { return me(); },
  get mode() { return mode; },
  get atTable() { return atTable; },
  get isHost() { return isHost(); },
  get speed() { return speed; },
  set speed(v) { speed = Math.max(0.1, Number(v) || 1); },
  play: (card, suit) => playCard(card, suit),
  draw: () => drawCard(),
  pass: () => passTurn(),
  /** Makes the move a robot would make for you. */
  auto() {
    if (!state || state.phase !== 'play' || state.turn !== me() || locked()) return null;
    const a = R.botMove(state, me());
    return submit(a) ? a : null;
  },
  nextRound, startSolo, toMenu, net, lobby, table, rules: R,
};
