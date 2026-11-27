// Pocket Chess: the menu, the three ways to play, the on-screen cards and
// the online part. The rules are in chess.js and the 3D picture is in view.js.
import { clamp, sound, sounds } from './common.js';
import { newGame, play, forfeit, resign, findMove, movesFrom, legalMoves, looksLikeState, sqIndex, sqName, colorOf, other, toFen } from './chess.js';
import { botMove } from './bot.js';
import { createView } from './view.js';
import { AbvNet } from '../vendor/abv-net.js';
import { AbvLobby } from '../vendor/abv-lobby.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ui = { hud: $('hud'), menu: $('menu'), top: $('cardTop'), bot: $('cardBot'), status: $('status'), notice: $('notice'), over: $('over'),
  promo: $('promo'), resume: $('resume'), toast: $('toast'), back: $('btnBack'), again: $('again'), resign: $('btnResign') };
const view = createView($('c'));

let mode = null;        // null (menu) | 'robot' | 'local' | 'online'
let S = null;           // the game on the screen
let online = null;      // the newest state of the online room (kept between games for the rematch)
let wantStart = false;  // Start was pressed and the first state of the new game has not arrived yet
let selected = -1, selMoves = [];
let flipped = false, promoAsk = null, botTimer = 0, toastTimer = 0;

// ---------- online ----------
const net = new AbvNet({ game: 'pocketchess' });
// The lobby cannot leave a room while the server is unreachable (its Back button waits for an answer that never
// comes), so in that one case we hang up ourselves. This listener must be added before the lobby adds its own.
function hangUp(e) {
  if (!lobby.isOpen || !net.room || net.status === 'ready') return false;
  e.stopImmediatePropagation();
  e.preventDefault();
  net.close();
  lobby.close();
  online = null; wantStart = false;
  toMenu('You left the game.');
  return true;
}
addEventListener('keydown', e => { if (e.key === 'Escape') hangUp(e); }, true);
const lobby = new AbvLobby(net, { title: 'Pocket Chess', min: 2, max: 2, onStart: onlineStart, onBack: () => toMenu() });
lobby.el.addEventListener('click', e => { if (e.target.closest?.('button')?.textContent.startsWith('←')) hangUp(e); }, true);
const myId = () => net.me?.id || null;
const inGame = state => !!state && !!myId() && (state.white === myId() || state.black === myId());

function broadcast() { if (online && net.room) net.send({ a: 'state', state: online }); }

// Everyone gets this when the host presses Start in the lobby.
function onlineStart() {
  enter('online');
  wantStart = true;
  if (net.isHost) hostNewGame();
  else { S = online; if (S) view.setState(S); refresh(); }   // the host's first state is on its way
}

// Host only: set up a fresh board. Colors are random the first time and swap on every rematch.
function hostNewGame() {
  const room = net.room;
  if (!room || room.players.length < 2) return;
  const [a, b] = room.players.map(p => p.id), prev = online;
  const rematch = !!prev && [a, b].includes(prev.white) && [a, b].includes(prev.black);
  const white = rematch ? prev.black : Math.random() < 0.5 ? a : b;
  const names = {};
  for (const p of room.players) names[p.id] = { name: p.name, avatar: p.avatar };
  wantStart = false;
  // Sequence numbers only ever go up. With nothing to count on from, start from the clock, so a board made by a
  // host that lost its memory still beats any older board another player may be holding.
  const seq = Math.max(prev?.seq || 0, Math.floor(Date.now() / 1000)) + 1;
  show(newGame({ white, black: white === a ? b : a, names, tally: rematch ? { ...prev.tally } : {}, draws: rematch ? prev.draws : 0,
    game: (prev?.game || 0) + 1, seq }));
  broadcast();
}

// A newer state arrived (or the host made one). Put it on the screen, or just remember it while the lobby is up.
function acceptOnline(state) {
  if (!inGame(state)) return;
  wantStart = false;
  if (lobby.isOpen && state.result) { online = state; if (mode === 'online') { S = state; view.setState(S); refresh(); } return; }
  if (lobby.isOpen) lobby.close();          // a game is on: jump (back) into it
  if (mode !== 'online') enter('online');
  show(state);
}

net.on('msg', (d, from) => {
  if (!d || typeof d !== 'object' || !net.room || net.room.game !== net.game) return;
  if (d.a === 'move') {                      // a player asks the host to move
    if (!net.isHost || !online) return;
    const color = online.white === from ? 'w' : online.black === from ? 'b' : null;
    const next = color && color === online.turn ? play(online, d.from, d.to, d.promo) : null;
    if (!next) return void net.send({ a: 'state', state: online }, from);   // not allowed: show them the real board again
    acceptOnline(next);
    broadcast();
  } else if (d.a === 'resign') {             // a player asks the host to end the game: they give up
    const color = online && (online.white === from ? 'w' : online.black === from ? 'b' : null);
    if (!net.isHost || !color || online.result) return;
    acceptOnline(resign(online, color));
    broadcast();
  } else if (d.a === 'state' && looksLikeState(d.state)) {
    if (online && d.state.seq <= online.seq) return;   // old news
    acceptOnline(d.state);
    if (net.isHost) broadcast();             // a returning player knew more than the new host: tell everyone
  }
});

net.on('room', room => {
  // A player key keeps its seat for a little while after a game window closes, and the server hands that seat
  // back whichever ABV game connects next. A room that belongs to another game is of no use here: leave it.
  if (room && room.game !== net.game) return void net.leave();
  if (!room) {                               // we left, were removed, or the room closed
    const was = mode === 'online';
    online = null; wantStart = false;
    if (was && lobby.isOpen) { mode = null; S = null; showMenuScreen(); }
    else if (was) toMenu('The room closed.');
    refresh();
    return;
  }
  if (online) {
    const opp = online.white === myId() ? online.black : online.white;
    if (inGame(online) && !online.result && net.isHost && !room.players.some(p => p.id === opp)) {   // gone for good
      const next = forfeit(online, online.white === opp ? 'w' : 'b');
      if (mode === 'online' && !lobby.isOpen) show(next); else { online = next; if (mode === 'online') S = next; }
    }
    // Whoever is host now carries on from the newest state. Everyone else tells the host what they have.
    if (net.isHost) broadcast(); else net.send({ a: 'state', state: online }, room.host);
  }
  if (wantStart && mode === 'online' && room.players.length < 2) { wantStart = false; lobby.open(); }   // nobody left to play with
  else if (wantStart && net.isHost && mode === 'online' && (!online || online.result)) hostNewGame();   // the host vanished right at Start
  refresh();
});

net.on('status', status => {
  if (mode === 'online' && status === 'offline' && !net.room) {   // signed in somewhere else, or blocked
    online = null;
    lobby.close();
    toMenu(net.lastError?.msg || 'Lost the game server.');
  }
  refresh();
});
net.on('me', () => refresh());

// ---------- who is who ----------
function myColor() {
  if (!S) return null;
  if (mode === 'online') return S.white === myId() ? 'w' : S.black === myId() ? 'b' : null;
  if (mode === 'robot') return S.white === 'you' ? 'w' : 'b';
  return S.turn;
}
function bottomColor() {
  if (!S) return 'w';
  const base = mode === 'local' ? (S.white === 'p1' ? 'w' : 'b') : myColor() || 'w';
  return flipped ? other(base) : base;
}
function playerInfo(id) {
  const live = mode === 'online' ? net.players.find(p => p.id === id) : null;
  const saved = S?.names?.[id] || {};
  return { id, name: live?.name || saved.name || 'Player', avatar: live?.avatar || saved.avatar || '🙂',
    away: mode === 'online' && !!live?.away, gone: mode === 'online' && !!net.room && !live };
}
function canMove() {
  if (!S || S.result || !mode || promoAsk) return false;
  if (mode === 'online') return net.status === 'ready' && !!net.room && !wantStart && myColor() === S.turn;
  return mode === 'local' || myColor() === S.turn;
}

// ---------- playing ----------
function select(sq) {
  selected = sq;
  selMoves = sq >= 0 && S ? movesFrom(S, sq) : [];
  view.setSelection(sq, selMoves);
}

/** Puts a state on the screen: slides the last move, plays the sounds and redraws the cards. */
function show(next) {
  const prev = S;
  S = next;
  if (mode === 'online') online = next;
  const sameGame = !!prev && prev.game === next.game;
  const moved = sameGame && next.seq === prev.seq + 1 && !!next.last && next.board.some((p, i) => p !== prev.board[i]);
  closePromo();
  select(-1);
  view.setOrientation(bottomColor());
  view.setState(next, moved);
  if (!sameGame) view.calm();
  if (!sameGame && !next.result) sounds.start();
  if (moved) { if (next.last.captured) sounds.capture(); else sounds.move(); }
  if (next.result && !(sameGame && prev.result)) {
    const mine = myColor(), won = next.result.winner && (mode === 'local' || next.result.winner === mine);
    setTimeout(() => (won ? sounds.win() : next.result.winner ? sounds.lose() : sounds.draw()), 350);
    if (won) view.confetti();
  } else if (moved && next.check) setTimeout(sounds.check, 200);
  refresh();
  scheduleBot();
}

/** Tries a move for the player at this screen. Returns true when it was played (or sent to the host). */
function tryMove(from, to, promo) {
  from = sqIndex(from); to = sqIndex(to);
  if (!canMove() || !findMove(S, from, to, promo)) return false;
  if (mode === 'online' && !net.isHost) {    // ask the host; the board moves when the host answers
    select(-1);
    return net.send({ a: 'move', from, to, promo: promo || null }, net.room.host);
  }
  const next = play(S, from, to, promo);
  if (!next) return false;
  show(next);
  if (mode === 'online') broadcast();
  return true;
}

// `sq` is what was tapped. `floor` is the square behind a tapped piece: a tall piece in front can cover the
// square you mean, so when the piece makes no sense as a target the square behind it is tried too.
// A tap right on a move dot also counts when a tall piece of your own stands in front of it (often the very
// piece you picked up, when it moves one square straight back from the screen).
function clickSquare(sq, floor = sq, middle = false) {
  if (promoAsk) return closePromo();
  if (!canMove()) return select(-1);
  if (selected >= 0) {
    const m = selMoves.find(x => x.to === sq) || ((colorOf(S.board[sq]) !== S.turn || middle) && selMoves.find(x => x.to === floor));
    if (m && m.promo) return askPromo(selected, m.to);
    if (m) return void tryMove(selected, m.to);
  }
  if (sq < 0) return select(-1);
  const p = S.board[sq];
  if (p && colorOf(p) === S.turn && sq !== selected) { select(sq); sounds.select(); }
  else { if (selected >= 0 && sq !== selected) sounds.nope(); select(-1); }
}

// Giving up takes two presses, so a slip of the finger does not lose the game.
let resignUntil = 0;
function giveUp(sure = false) {
  if (!S || S.result || !mode) return false;
  const color = mode === 'local' ? S.turn : myColor();   // on one screen, whoever's turn it is gives up
  if (!color || (mode === 'online' && (net.status !== 'ready' || !net.room || wantStart))) return false;
  if (!sure && Date.now() > resignUntil) {
    resignUntil = Date.now() + 4000;
    sounds.select();
    setTimeout(refresh, 4100);
    refresh();
    return false;
  }
  resignUntil = 0;
  if (mode === 'online' && !net.isHost) return net.send({ a: 'resign' }, net.room.host);   // the host ends it for everyone
  show(resign(S, color));
  if (mode === 'online') broadcast();
  return true;
}

function askPromo(from, to) {
  promoAsk = { from, to };
  for (const b of ui.promo.querySelectorAll('button[data-p]')) b.replaceChildren(pieceIcon(S.turn === 'w' ? b.dataset.p.toUpperCase() : b.dataset.p));
  ui.promo.classList.remove('hidden');
}
function closePromo() { promoAsk = null; ui.promo.classList.add('hidden'); }
for (const b of ui.promo.querySelectorAll('button[data-p]')) {
  b.addEventListener('click', () => { const ask = promoAsk; closePromo(); if (ask) tryMove(ask.from, ask.to, b.dataset.p); });
}
$('promoNo').addEventListener('click', () => { sounds.click(); closePromo(); select(-1); });   // the Esc of the picker

function scheduleBot() {
  clearTimeout(botTimer);
  if (mode !== 'robot' || !S || S.result || S.turn === myColor()) return;
  const { game, seq } = S;
  botTimer = setTimeout(() => {
    if (mode !== 'robot' || !S || S.game !== game || S.seq !== seq) return;
    const m = botMove(S);
    if (m) show(play(S, m.from, m.to, m.promo));
  }, 600 + Math.random() * 500);
}

// ---------- starting and leaving ----------
function enter(kind) {
  mode = kind;
  flipped = false;
  ui.menu.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  view.setMenu(false);
  layout();
}
function startLocal(kind, prev) {
  const ids = kind === 'robot' ? ['you', 'robot'] : ['p1', 'p2'];
  const names = kind === 'robot' ? { you: { name: 'You', avatar: '🙂' }, robot: { name: 'Robot', avatar: '🤖' } }
    : { p1: { name: 'Player 1', avatar: '🦊' }, p2: { name: 'Player 2', avatar: '🐼' } };
  const swap = !!prev && prev.white === ids[0];   // take turns being white
  if (mode !== kind) { S = null; enter(kind); }
  show(newGame({ white: ids[swap ? 1 : 0], black: ids[swap ? 0 : 1], names, tally: { ...prev?.tally }, draws: prev?.draws || 0,
    game: (prev?.game || 0) + 1, seq: (prev?.seq || 0) + 1 }));
}
function showMenuScreen() {
  clearTimeout(botTimer);
  closePromo();
  selected = -1; selMoves = [];
  view.setSelection(-1);
  view.setState(newGame());
  view.setMenu(true);
  ui.hud.classList.add('hidden');
  ui.menu.classList.remove('hidden');
  layout();
}
function toMenu(message) {
  mode = null; S = null;
  showMenuScreen();
  refresh();
  if (message) toast(message);
}
function openLobby() { lobby.open(); refresh(); }
function goBack() { sounds.click(); if (mode === 'online') openLobby(); else toMenu(); }
function playAgain() {
  sounds.click();
  if (mode === 'online') openLobby();        // the host presses Start there for the rematch
  else if (mode) startLocal(mode, S);
}
function toast(text) {
  ui.toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { ui.toast.textContent = ''; }, 4500);
}

// ---------- the cards and banners ----------
// Little piece pictures, drawn here so they look the same on every device (chess letters are missing from many fonts).
const ICON = {
  p: '<circle cx="12" cy="7.5" r="4"/><path d="M9.6 11h4.8l1.8 8.5H7.8z"/>',
  n: '<path d="M7.5 19.5c0-6 2-7.500 2-10l-3 1-1.300-2.200L10 3.200h1.800V1.500l2.400 2c3 2 4 6 3.500 16z"/>',
  b: '<circle cx="12" cy="2.600" r="1.400"/><ellipse cx="12" cy="8.500" rx="3.700" ry="5"/><path d="M9.300 13h5.400l1.500 6.500H7.800z"/>',
  r: '<path d="M6.500 3h2.600v2h1.700V3h2.400v2h1.700V3h2.600v5l-1.800 2v9.500H8.300V10L6.500 8z"/>',
  q: '<path d="M3.800 6.500l3.700 4.500L9 4l3 6 3-6 1.500 7 3.700-4.500L17.500 19.500h-11z"/>',
};
function pieceIcon(code) {
  const span = el('span', 'pc ' + colorOf(code));
  span.innerHTML = `<svg viewBox="0 0 24 24">${ICON[code.toLowerCase()] || ''}<rect x="5.500" y="19" width="13" height="3.500" rx="1.200"/></svg>`;
  return span;
}
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function drawCard(card, color) {
  const info = playerInfo(color === 'w' ? S.white : S.black);
  const turn = !S.result && S.turn === color;
  card.className = 'pcard' + (turn ? ' active' : '') + (info.away || info.gone ? ' away' : '');
  const who = el('div', 'who'), sub = el('div', 'sub'), taken = el('div', 'taken');
  sub.append(el('span', 'chip ' + color), color === 'w' ? 'White' : 'Black');
  if (mode === 'online' && info.id === myId()) sub.append(el('span', 'you', 'you'));
  sub.append(el('span', 'wins', '🏆 ' + (S.tally[info.id] || 0)));
  for (const p of [...S.captured[color]].sort((x, y) => VALUE[y.toLowerCase()] - VALUE[x.toLowerCase()])) {
    taken.append(pieceIcon(p));
  }
  let lead = 0;
  for (const p of S.board) if (p) lead += (colorOf(p) === color ? 1 : -1) * VALUE[p.toLowerCase()];
  if (lead > 0) taken.append(el('span', 'plus', '+' + lead));
  who.append(el('div', 'name', info.name), sub, taken);
  card.replaceChildren(el('div', 'face', info.avatar), who);
}
function overText() {
  const r = S.result, mine = myColor();
  const why = { checkmate: 'Checkmate!', stalemate: 'Stalemate: no moves left.', material: 'Not enough pieces left to win.',
    fifty: '50 moves and nothing was captured.', repeat: 'The same position came up 3 times.', left: '' }[r.kind] || '';
  if (r.kind === 'resign') {
    if (mode === 'local') return { cls: 'win', title: `${r.winner === 'w' ? 'White' : 'Black'} wins! 🎉`, sub: `${r.winner === 'w' ? 'Black' : 'White'} gave up.` };
    return r.winner === mine ? { cls: 'win', title: 'You win! 🎉', sub: mode === 'robot' ? 'The robot gave up.' : 'Your opponent gave up.' }
      : { cls: 'lose', title: 'You gave up', sub: 'Good game! Try again?' };
  }
  if (r.kind === 'left') return { cls: 'win', title: 'Your opponent left. You win!', sub: '', button: 'Back to the lobby' };
  if (!r.winner) return { cls: 'draw', title: "It's a draw!", sub: why };
  if (mode === 'local') return { cls: 'win', title: `${r.winner === 'w' ? 'White' : 'Black'} wins! 🎉`, sub: why };
  return r.winner === mine ? { cls: 'win', title: 'You win! 🎉', sub: why } : { cls: 'lose', title: 'You lose', sub: why + ' Good game!' };
}
function refresh() {
  const lobbyUp = lobby.isOpen;
  // Over the lobby: a way back to a game that is still going (not while the lobby is asking the player to sign in).
  const signingIn = net.status === 'signin' || net.status === 'pending';
  ui.resume.classList.toggle('hidden', !(lobbyUp && mode === 'online' && inGame(online) && !online.result && !!net.room && !signingIn));
  if (!mode || !S) {
    if (mode) {   // online, waiting for the first board
      ui.top.replaceChildren(); ui.bot.replaceChildren();
      ui.top.className = ui.bot.className = 'pcard hidden';
      ui.status.textContent = ''; ui.over.classList.add('hidden');
      ui.notice.textContent = net.status === 'ready' ? 'Setting up the board…' : '📡 Reconnecting…';
      layout();
    }
    return;
  }
  const bottom = bottomColor(), mine = myColor();
  drawCard(ui.bot, bottom);
  drawCard(ui.top, other(bottom));
  ui.back.firstChild.textContent = mode === 'online' ? '☰ Lobby ' : '☰ Menu ';
  const armed = Date.now() < resignUntil;
  ui.resign.classList.toggle('hidden', !!S.result || (mode === 'online' && (!mine || wantStart)));
  ui.resign.classList.toggle('armed', armed);
  ui.resign.textContent = armed ? 'Really give up?' : '🏳️ Give up';

  const opp = mode === 'online' && mine ? playerInfo(mine === 'w' ? S.black : S.white) : null;
  let status = '';
  if (!S.result && !(mode === 'online' && wantStart)) {
    if (mode === 'local') status = `${playerInfo(S.turn === 'w' ? S.white : S.black).name}'s turn (${S.turn === 'w' ? 'White' : 'Black'})`;
    else if (S.turn === mine) status = 'Your turn';
    else if (mode === 'robot') status = 'The robot is thinking…';
    else status = `${opp ? opp.name : 'Other player'}'s turn`;
    if (S.check) status = 'Check! ' + status;
  }
  ui.status.textContent = status;
  ui.status.classList.toggle('check', !!S.check && !S.result);

  let notice = '';
  if (mode === 'online') {
    if (net.status !== 'ready') notice = '📡 Reconnecting…';
    else if (wantStart) notice = 'Setting up the board…';
    else if (!S.result && opp && opp.away) notice = `⏳ ${opp.name} is reconnecting…`;
  }
  ui.notice.textContent = notice;

  const showOver = !!S.result && !(mode === 'online' && wantStart);
  ui.over.classList.toggle('hidden', !showOver);
  if (showOver) {
    const t = overText(), a = playerInfo(S.white), b = playerInfo(S.black);
    ui.over.className = t.cls + (t.title.length > 18 ? ' long' : '');
    ui.over.querySelector('h2').textContent = t.title;
    const score = `🏆 ${a.name} ${S.tally[a.id] || 0} – ${S.tally[b.id] || 0} ${b.name}` + (S.draws ? ` · draws ${S.draws}` : '');
    ui.over.querySelector('p').textContent = (t.sub ? t.sub + ' ' : '') + score;
    ui.again.textContent = t.button || 'Play again';
  }
  layout();
}

// ---------- screen layout ----------
const NARROW = '(max-width: 600px), (max-aspect-ratio: 1/1)';   // must match the CSS
/**
 * Stacks the top of the screen on phones held upright: the buttons, then the turn (on its own row when the
 * buttons leave too little room beside them), then the other player's card, then the game-over banner.
 * In landscape it keeps the turn text from running under the buttons.
 */
function placeHud(narrow, hud) {
  for (const e of [ui.status, ui.top, ui.over]) e.style.top = '';
  ui.status.style.maxWidth = '';
  const tools = $('tools').getBoundingClientRect();
  if (!narrow) {
    if (innerWidth <= 1240) ui.status.style.maxWidth = Math.max(80, tools.left - ui.status.getBoundingClientRect().left - 10) + 'px';
    ui.status.classList.remove('below');
    return;
  }
  const below = hud.width - tools.width - 24 < 250;
  ui.status.classList.toggle('below', below);
  let y = tools.bottom - hud.top + 6;
  if (below) { ui.status.style.top = y + 'px'; y += 44; }
  else ui.status.style.maxWidth = Math.max(80, tools.left - hud.left - 18) + 'px';
  ui.top.style.top = y + 'px';
  ui.over.style.top = y + (ui.top.offsetHeight || 0) + 6 + 'px';
}
let lastLayout = '';
function layout() {
  const W = innerWidth, H = innerHeight;
  let safe = { x: 0, y: 0, w: W, h: H };
  if (mode) {
    const narrow = matchMedia(NARROW).matches, hud = ui.hud.getBoundingClientRect();
    placeHud(narrow, hud);
    const overBox = ui.over.classList.contains('hidden') ? null : ui.over.getBoundingClientRect();
    const topBox = ui.top.getBoundingClientRect(), botBox = ui.bot.getBoundingClientRect();
    if (narrow) {
      const y0 = Math.max(topBox.bottom || 100, overBox ? overBox.bottom : 0) + 6, y1 = (botBox.top || hud.bottom - 90) - 6;
      safe = { x: hud.left + 4, y: y0, w: hud.width - 8, h: y1 - y0 };
    } else {
      const tools = $('tools').getBoundingClientRect(), noticeBox = ui.notice.textContent ? ui.notice.getBoundingClientRect() : null;
      const x0 = Math.max(topBox.right || hud.left + 248, botBox.right || 0) + 12;
      const y0 = Math.max(tools.bottom, overBox ? overBox.bottom : 0, noticeBox ? noticeBox.bottom : 0) + 6;
      safe = { x: x0, y: y0, w: hud.right - x0 - 14, h: hud.bottom - y0 - 10 };
    }
    ui.hud.style.setProperty('--cx', narrow ? '50%' : `${safe.x + safe.w / 2 - hud.left}px`);
  }
  const key = [W, H, safe.x, safe.y, safe.w, safe.h].map(Math.round).join();
  if (key === lastLayout) return;
  lastLayout = key;
  view.resize(W, H, safe);
}
addEventListener('resize', layout);

// ---------- input ----------
const canvas = $('c');
canvas.addEventListener('pointerdown', e => {
  if (!mode || e.isPrimary === false || e.button > 0) return;
  const hit = view.pick(e.clientX, e.clientY);
  clickSquare(hit.sq, hit.floor, hit.middle);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || !mode) return;
  const hit = canMove() ? view.pick(e.clientX, e.clientY) : { sq: -1, floor: -1 };
  const hot = hit.sq >= 0 && (selMoves.some(m => m.to === hit.sq || m.to === hit.floor) || colorOf(S.board[hit.sq]) === S.turn);
  canvas.style.cursor = hot ? 'pointer' : '';
});
$('playOnline').addEventListener('click', () => { sounds.click(); openLobby(); });
$('playRobot').addEventListener('click', () => { sounds.click(); startLocal('robot'); });
$('playLocal').addEventListener('click', () => { sounds.click(); startLocal('local'); });
ui.back.addEventListener('click', goBack);
ui.again.addEventListener('click', playAgain);
ui.resign.addEventListener('click', () => giveUp());
ui.resume.addEventListener('click', () => {
  sounds.click();
  lobby.close();
  if (net.isHost) net.lock(true);
  refresh();
});
$('btnFlip').addEventListener('click', () => { flipped = !flipped; sounds.click(); view.setOrientation(bottomColor()); refresh(); });
$('btnSound').addEventListener('click', e => { e.currentTarget.textContent = sound.toggle() ? '🔊' : '🔇'; sounds.click(); });
$('btnSound').textContent = sound.on ? '🔊' : '🔇';
addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (promoAsk) closePromo(); else if (mode) goBack();
  } else if (e.key === 'Enter' && promoAsk) {
    const ask = promoAsk; closePromo(); tryMove(ask.from, ask.to, 'q');
  } else if (e.key === 'Enter' && mode && S?.result && !lobby.isOpen) playAgain();
});

// ---------- go ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 20);
  last = now;
  view.update(dt);
  view.render();
  requestAnimationFrame(frame);
}
showMenuScreen();
requestAnimationFrame(frame);

// For testing from the browser console (and the automated checks).
window.__chess = {
  get state() { return S; },
  get mode() { return mode; },
  get myColor() { return myColor(); },
  get bottom() { return bottomColor(); },
  get selected() { return selected; },
  get online() { return online; },
  net, lobby, view,
  move: (from, to, promo) => tryMove(from, to, promo),
  click: sq => clickSquare(sqIndex(sq)),
  xy: (sq, height = 0) => view.squareXY(sqIndex(sq), height),
  fen: () => (S ? toFen(S) : null),
  legal: () => (S ? legalMoves(S).map(m => sqName(m.from) + sqName(m.to) + (m.promo || '')) : []),
  start: kind => (kind === 'online' ? openLobby() : startLocal(kind)),
  resign: () => giveUp(true),
  menu: () => toMenu(),
  /** Set up any position in a robot or two-player game, e.g. __chess.load('8/P6k/8/8/8/8/8/K7 w - - 0 1'). */
  load: fen => {
    if (!S || mode === 'online' || !mode) return false;
    show(newGame({ white: S.white, black: S.black, names: S.names, tally: S.tally, draws: S.draws, game: S.game + 1, seq: S.seq + 1, fen }));
    return true;
  },
};
