// Crazy Eights rules. Pure logic: no DOM, no three.js, no network.
// The same file runs in the browser (the game) and in Node (the tests).
//
// A card is a short string: rank + suit, like "QH", "10S" or "8D".
// The whole game is one plain JSON object (the "state"), so it can be sent
// over the network as it is. Nothing here changes a state in place:
// applyAction() and dealRound() hand back a new one.

export const SUITS = ['H', 'D', 'C', 'S'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUIT_NAMES = { H: 'Hearts', D: 'Diamonds', C: 'Clubs', S: 'Spades' };

export const rankOf = card => card.slice(0, -1);
export const suitOf = card => card.slice(-1);
export const isEight = card => rankOf(card) === '8';

export function newDeck() {
  const deck = [];
  for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
  return deck;
}

export function shuffle(list, rng = Math.random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Points a card left in a loser's hand gives to the winner. */
export function cardPoints(card) {
  const r = rankOf(card);
  if (r === '8') return 50;
  if (r === 'J' || r === 'Q' || r === 'K') return 10;
  if (r === 'A') return 1;
  return Number(r);
}
export const handPoints = hand => hand.reduce((n, c) => n + cardPoints(c), 0);

export const handSize = players => (players === 2 ? 7 : 5);
export const topCard = state => state.discard[state.discard.length - 1];
const clone = state => JSON.parse(JSON.stringify(state));

/**
 * Starts a brand new game (scores at zero) and deals the first round.
 * @param {{id: string, name: string, avatar: string, robot?: boolean}[]} seats  2 to 4 players, in turn order
 */
export function newGame(seats, rng = Math.random) {
  if (!Array.isArray(seats) || seats.length < 2 || seats.length > 4) throw new Error('Crazy Eights needs 2 to 4 players.');
  const base = {
    gid: Math.floor(rng() * 0xffffffff).toString(36) + Date.now().toString(36),
    seq: 0,
    round: 0,
    seats: seats.map(s => ({ id: s.id, name: s.name, avatar: s.avatar, robot: !!s.robot, gone: false, out: false })),
    scores: seats.map(() => 0),
  };
  return dealRound(base, rng);
}

/** Deals a new round. Seats and scores carry over from the state given. */
export function dealRound(prev, rng = Math.random) {
  const n = prev.seats.length;
  const draw = shuffle(newDeck(), rng);
  const hands = prev.seats.map(() => []);
  const first = prev.round % n;                 // a different player starts each round
  for (let c = 0; c < handSize(n); c++) for (let i = 0; i < n; i++) hands[(first + i) % n].push(draw.pop());
  // Flip the starter. An eight gets buried back in the pile.
  let starter = draw.pop();
  while (isEight(starter)) {
    draw.splice(Math.floor(rng() * Math.max(1, draw.length - 1)), 0, starter);
    starter = draw.pop();
  }
  return {
    gid: prev.gid,
    seq: (prev.seq || 0) + 1,
    round: prev.round + 1,
    seats: clone(prev.seats),
    scores: prev.scores.slice(),
    hands,
    draw,                       // the top of a pile is the END of its list
    discard: [starter],
    suit: suitOf(starter),      // the suit to match (an eight can change it)
    turn: first,
    turnNo: 1,
    drew: false,                // has the player whose turn it is drawn already?
    drawn: null,                // ...and which card
    stuck: 0,                   // turns passed in a row with nothing left to draw
    phase: 'play',              // 'play' | 'over'
    result: null,               // { winner, points, blocked, left: [points per seat] } when over
    last: { type: 'deal', seat: first },
  };
}

/** Can this card go on the pile right now? */
export function canPlay(state, card) {
  return isEight(card) || suitOf(card) === state.suit || rankOf(card) === rankOf(topCard(state));
}

/** Is there anything to draw (counting the discard pile that can be shuffled back in)? */
export const canDraw = state => state.draw.length > 0 || state.discard.length > 1;

/** The cards this seat may play right now. After drawing, only the drawn card. */
export function legalPlays(state, seat) {
  if (state.phase !== 'play' || state.turn !== seat) return [];
  const hand = state.drew ? [state.drawn] : state.hands[seat];
  return hand.filter(c => canPlay(state, c));
}

/** May this seat press Pass? Only after drawing, or when there is nothing to draw. */
export function canPass(state, seat) {
  return state.phase === 'play' && state.turn === seat && (state.drew || !canDraw(state));
}

function nextTurn(s) {
  s.turn = (s.turn + 1) % s.seats.length;
  s.turnNo++;
  s.drew = false;
  s.drawn = null;
}
function finish(s, winner, blocked) {
  const left = s.hands.map(handPoints);
  const points = blocked
    ? left.reduce((a, b) => a + b, 0) - left[winner] * s.seats.length   // everyone pays the difference
    : left.reduce((a, b) => a + b, 0);
  s.scores[winner] += Math.max(0, points);
  s.phase = 'over';
  s.drew = false;
  s.drawn = null;
  s.result = { winner, points: Math.max(0, points), blocked: !!blocked, left };
}

/**
 * Tries one move. Actions: { a: 'play', card, suit }, { a: 'draw' }, { a: 'pass' }.
 * Returns { ok: true, state } with the new state, or { ok: false, error }.
 */
export function applyAction(state, seat, action, rng = Math.random) {
  const no = error => ({ ok: false, error });
  if (!state || state.phase !== 'play') return no('The round is over.');
  if (seat !== state.turn) return no('It is not your turn.');
  if (!action || typeof action !== 'object') return no('What move is that?');
  const s = clone(state);
  s.seq++;
  const hand = s.hands[seat];

  if (action.a === 'play') {
    const card = action.card;
    const at = hand.indexOf(card);
    if (typeof card !== 'string' || at < 0) return no('You do not have that card.');
    if (s.drew && card !== s.drawn) return no('After drawing you can only play the card you drew.');
    if (!canPlay(s, card)) return no('That card does not match.');
    const eight = isEight(card);
    if (eight && !SUITS.includes(action.suit)) return no('Pick a suit for your eight.');
    hand.splice(at, 1);
    s.discard.push(card);
    s.suit = eight ? action.suit : suitOf(card);
    s.stuck = 0;
    s.last = { type: 'play', seat, card, suit: s.suit, eight };
    if (hand.length === 0) { finish(s, seat, false); s.last.win = true; } else nextTurn(s);
    return { ok: true, state: s };
  }

  if (action.a === 'draw') {
    if (s.drew) return no('You already drew a card.');
    let reshuffled = false;
    if (s.draw.length === 0 && s.discard.length > 1) {   // shuffle the discard pile back in, except its top card
      const top = s.discard.pop();
      s.draw = shuffle(s.discard, rng);
      s.discard = [top];
      reshuffled = true;
    }
    if (s.draw.length === 0) return no('There is nothing to draw. Pass instead.');
    const card = s.draw.pop();
    hand.push(card);
    s.stuck = 0;
    const fits = canPlay(s, card);
    s.last = { type: 'draw', seat, reshuffled, fits };
    if (fits) { s.drew = true; s.drawn = card; } else nextTurn(s);   // no match: the turn ends
    return { ok: true, state: s };
  }

  if (action.a === 'pass') {
    if (!s.drew && canDraw(s)) return no('Draw a card first.');
    if (!s.drew) s.stuck++;                    // passed with nothing to draw
    s.last = { type: 'pass', seat };
    if (s.stuck >= s.seats.length) {           // nobody can move: fewest points left wins
      const left = s.hands.map(handPoints);
      let winner = 0;
      for (let i = 1; i < left.length; i++) if (left[i] < left[winner]) winner = i;
      finish(s, winner, true);
      s.last.win = true;
    } else nextTurn(s);
    return { ok: true, state: s };
  }
  return no('What move is that?');
}

/**
 * A simple robot player: plays a card that fits (it keeps its eights for
 * last), otherwise draws, otherwise passes. For an eight it picks the suit
 * it holds the most of.
 */
export function botMove(state, seat, rng = Math.random) {
  const plays = legalPlays(state, seat);
  if (plays.length) {
    const plain = plays.filter(c => !isEight(c));
    const pool = plain.length ? plain : plays;
    const card = pool[Math.floor(rng() * pool.length)];
    if (!isEight(card)) return { a: 'play', card };
    const count = { H: 0, D: 0, C: 0, S: 0 };
    for (const c of state.hands[seat]) if (c !== card && !isEight(c)) count[suitOf(c)]++;
    let suit = SUITS[Math.floor(rng() * 4)];
    for (const x of SUITS) if (count[x] > count[suit]) suit = x;
    return { a: 'play', card, suit };
  }
  if (!state.drew && canDraw(state)) return { a: 'draw' };
  return { a: 'pass' };
}
