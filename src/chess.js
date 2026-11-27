// Pocket Chess rules. Pure logic with no DOM, so it runs in the browser and
// in node (see test/chess.test.js).
//
// A position is plain JSON:
//   board     64 entries, a1 = 0, h1 = 7, a8 = 56. 'P' is a white pawn, 'p' a black one, null is empty.
//   turn      'w' or 'b'
//   castling  some of 'KQkq'
//   ep        the square a pawn can capture onto en passant, or -1
//   half      moves since the last capture or pawn move (for the 50-move rule)
//   full      move number
// A game state (newGame / play) is a position plus the last move, the result,
// captured pieces, who plays which color, the win tally and a sequence number.

export const FILES = 'abcdefgh';
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const sqName = i => FILES[i & 7] + ((i >> 3) + 1);
/** 'e2' -> 12. Numbers pass through. Anything that is not a square gives -1. */
export function sqIndex(s) {
  if (typeof s === 'number') return Number.isInteger(s) && s >= 0 && s < 64 ? s : -1;
  if (typeof s !== 'string' || !/^[a-h][1-8]$/.test(s)) return -1;
  return FILES.indexOf(s[0]) + (Number(s[1]) - 1) * 8;
}
export const colorOf = p => (p ? (p < 'a' ? 'w' : 'b') : null);
export const other = c => (c === 'w' ? 'b' : 'w');

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const inside = (x, y) => x >= 0 && x < 8 && y >= 0 && y < 8;

export function fromFen(fen) {
  const [rows, turn = 'w', castling = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
  const board = new Array(64).fill(null);
  rows.split('/').forEach((row, r) => {
    let f = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') f += Number(ch);
      else board[(7 - r) * 8 + f++] = ch;
    }
  });
  return { board, turn, castling: castling === '-' ? '' : castling, ep: ep === '-' ? -1 : sqIndex(ep),
    half: Number(half) || 0, full: Number(full) || 1 };
}

export function toFen(pos) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '', gap = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.board[r * 8 + f];
      if (!p) { gap++; continue; }
      if (gap) { row += gap; gap = 0; }
      row += p;
    }
    rows.push(row + (gap || ''));
  }
  return `${rows.join('/')} ${pos.turn} ${pos.castling || '-'} ${pos.ep >= 0 ? sqName(pos.ep) : '-'} ${pos.half} ${pos.full}`;
}

/** Is this square attacked by any piece of the color `by`? */
export function isAttacked(board, sq, by) {
  const f = sq & 7, r = sq >> 3, white = by === 'w';
  const pr = white ? r - 1 : r + 1, pawn = white ? 'P' : 'p';
  if (pr >= 0 && pr < 8) {
    if (f > 0 && board[pr * 8 + f - 1] === pawn) return true;
    if (f < 7 && board[pr * 8 + f + 1] === pawn) return true;
  }
  const knight = white ? 'N' : 'n', king = white ? 'K' : 'k';
  for (const [dx, dy] of KNIGHT) if (inside(f + dx, r + dy) && board[(r + dy) * 8 + f + dx] === knight) return true;
  for (const [dx, dy] of KING) if (inside(f + dx, r + dy) && board[(r + dy) * 8 + f + dx] === king) return true;
  const queen = white ? 'Q' : 'q';
  for (const [dirs, slider] of [[ROOK, white ? 'R' : 'r'], [BISHOP, white ? 'B' : 'b']]) {
    for (const [dx, dy] of dirs) {
      let x = f + dx, y = r + dy;
      while (inside(x, y)) {
        const p = board[y * 8 + x];
        if (p) { if (p === slider || p === queen) return true; break; }
        x += dx; y += dy;
      }
    }
  }
  return false;
}

export function kingSquare(board, color) { return board.indexOf(color === 'w' ? 'K' : 'k'); }
export function inCheck(pos, color = pos.turn) {
  const k = kingSquare(pos.board, color);
  return k >= 0 && isAttacked(pos.board, k, other(color));
}

// Every move the pieces could make, before checking that the king stays safe.
function pseudoMoves(pos) {
  const { board, turn } = pos, opp = other(turn), moves = [];
  const add = (from, to, extra) => moves.push({ from, to, piece: board[from], captured: board[to] || null, capSq: board[to] ? to : -1, ...extra });
  for (let from = 0; from < 64; from++) {
    const p = board[from];
    if (!p || colorOf(p) !== turn) continue;
    const f = from & 7, r = from >> 3, type = p.toLowerCase();
    if (type === 'p') {
      const dir = turn === 'w' ? 8 : -8, startRank = turn === 'w' ? 1 : 6, lastRank = turn === 'w' ? 7 : 0;
      const step = to => {
        if ((to >> 3) === lastRank) for (const promo of 'qrbn') add(from, to, { promo });
        else add(from, to);
      };
      const one = from + dir;
      if (!board[one]) {
        step(one);
        if (r === startRank && !board[one + dir]) add(from, one + dir, { double: true });
      }
      for (const dx of [-1, 1]) {
        if (f + dx < 0 || f + dx > 7) continue;
        const to = one + dx;
        if (board[to]) { if (colorOf(board[to]) === opp) step(to); }
        else if (to === pos.ep) add(from, to, { captured: turn === 'w' ? 'p' : 'P', capSq: to - dir, ep: true });
      }
    } else if (type === 'n' || type === 'k') {
      for (const [dx, dy] of type === 'n' ? KNIGHT : KING) {
        const x = f + dx, y = r + dy;
        if (inside(x, y) && colorOf(board[y * 8 + x]) !== turn) add(from, y * 8 + x);
      }
      if (type === 'k') {
        const home = turn === 'w' ? 4 : 60, rook = turn === 'w' ? 'R' : 'r';
        if (from === home && pos.castling && !isAttacked(board, home, opp)) {
          if (pos.castling.includes(turn === 'w' ? 'K' : 'k') && board[home + 3] === rook && !board[home + 1] && !board[home + 2] &&
            !isAttacked(board, home + 1, opp)) add(home, home + 2, { castle: 'K' });
          if (pos.castling.includes(turn === 'w' ? 'Q' : 'q') && board[home - 4] === rook && !board[home - 1] && !board[home - 2] &&
            !board[home - 3] && !isAttacked(board, home - 1, opp)) add(home, home - 2, { castle: 'Q' });
        }
      }
    } else {
      const dirs = type === 'r' ? ROOK : type === 'b' ? BISHOP : KING;   // the queen slides in all 8 king directions
      for (const [dx, dy] of dirs) {
        let x = f + dx, y = r + dy;
        while (inside(x, y)) {
          const to = y * 8 + x;
          if (!board[to]) add(from, to);
          else { if (colorOf(board[to]) === opp) add(from, to); break; }
          x += dx; y += dy;
        }
      }
    }
  }
  return moves;
}

/** Returns the position after a move from legalMoves(). Does not change `pos`. */
export function applyMove(pos, m) {
  const board = pos.board.slice();
  const piece = board[m.from], color = pos.turn;
  board[m.from] = null;
  if (m.ep) board[m.capSq] = null;
  board[m.to] = m.promo ? (color === 'w' ? m.promo.toUpperCase() : m.promo) : piece;
  if (m.castle) {
    const rookFrom = m.castle === 'K' ? m.from + 3 : m.from - 4, rookTo = m.castle === 'K' ? m.from + 1 : m.from - 1;
    board[rookTo] = board[rookFrom];
    board[rookFrom] = null;
  }
  let castling = pos.castling;
  if (castling) {
    const drop = ch => { castling = castling.replace(ch, ''); };
    if (piece === 'K') { drop('K'); drop('Q'); }
    if (piece === 'k') { drop('k'); drop('q'); }
    for (const sq of [m.from, m.to]) {
      if (sq === 0) drop('Q'); else if (sq === 7) drop('K'); else if (sq === 56) drop('q'); else if (sq === 63) drop('k');
    }
  }
  let ep = -1;
  if (m.double) {   // only remember the en passant square when a pawn is there to use it
    const f = m.to & 7, enemy = color === 'w' ? 'p' : 'P';
    if ((f > 0 && board[m.to - 1] === enemy) || (f < 7 && board[m.to + 1] === enemy)) ep = (m.from + m.to) / 2;
  }
  return { board, turn: other(color), castling, ep, half: piece.toLowerCase() === 'p' || m.captured ? 0 : pos.half + 1,
    full: pos.full + (color === 'b' ? 1 : 0) };
}

/** All legal moves: [{ from, to, piece, captured, capSq, promo?, castle?, ep?, double? }] */
export function legalMoves(pos) {
  const out = [];
  for (const m of pseudoMoves(pos)) {
    const next = applyMove(pos, m);
    if (!isAttacked(next.board, kingSquare(next.board, pos.turn), next.turn)) out.push(m);
  }
  return out;
}

export function movesFrom(pos, from) { return legalMoves(pos).filter(m => m.from === from); }

/** The legal move from one square to another, or null. A promotion becomes a queen unless told otherwise. */
export function findMove(pos, from, to, promo) {
  const list = legalMoves(pos).filter(m => m.from === from && m.to === to);
  if (!list.length) return null;
  if (!list[0].promo) return list[0];
  return list.find(m => m.promo === promo) || list.find(m => m.promo === 'q');
}

export function perft(pos, depth) {
  if (depth === 0) return 1;
  const moves = legalMoves(pos);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(applyMove(pos, m), depth - 1);
  return n;
}

/** True when neither side could ever give checkmate (bare kings, or one knight, or bishops all on one color). */
export function insufficientMaterial(board) {
  let knights = 0;
  const bishops = [];
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (!p) continue;
    const t = p.toLowerCase();
    if (t === 'k') continue;
    if (t === 'n') knights++;
    else if (t === 'b') bishops.push(((i & 7) + (i >> 3)) & 1);
    else return false;
  }
  if (knights + bishops.length <= 1) return true;
  return knights === 0 && bishops.every(c => c === bishops[0]);
}

export const posKey = pos => pos.board.map(p => p || '.').join('') + pos.turn + pos.castling + pos.ep;

/** null while the game goes on, else { kind, winner } where winner is 'w', 'b' or null for a draw. */
export function outcome(pos, keys = []) {
  if (!legalMoves(pos).length) return inCheck(pos) ? { kind: 'checkmate', winner: other(pos.turn) } : { kind: 'stalemate', winner: null };
  if (insufficientMaterial(pos.board)) return { kind: 'material', winner: null };
  if (pos.half >= 100) return { kind: 'fifty', winner: null };
  const key = posKey(pos);
  if (keys.filter(k => k === key).length >= 3) return { kind: 'repeat', winner: null };
  return null;
}

// ---------- a whole game ----------

/**
 * A fresh game. `extra` carries what the rules do not care about:
 * { white, black, names, tally, draws, game, seq }.
 */
export function newGame(extra = {}) {
  const pos = fromFen(extra.fen || START_FEN);
  const state = { v: 1, seq: 1, game: 1, white: 'white', black: 'black', names: {}, tally: {}, draws: 0, ...extra,
    ...pos, last: null, check: inCheck(pos), result: null, captured: { w: [], b: [] }, keys: [posKey(pos)] };
  delete state.fen;
  state.result = outcome(state, state.keys);
  return state;
}

function withResult(state, result) {
  const next = { ...state, result, tally: { ...state.tally } };
  if (result.winner) {
    const id = result.winner === 'w' ? state.white : state.black;
    next.tally[id] = (next.tally[id] || 0) + 1;
  } else next.draws = (state.draws || 0) + 1;
  return next;
}

/** Plays a move and returns the new state, or null when the move is not allowed. Does not change `state`. */
export function play(state, from, to, promo) {
  if (!state || state.result) return null;
  from = sqIndex(from); to = sqIndex(to);
  if (from < 0 || to < 0) return null;
  const m = findMove(state, from, to, promo);
  if (!m) return null;
  const pos = applyMove(state, m);
  const captured = { w: state.captured.w.slice(), b: state.captured.b.slice() };
  if (m.captured) captured[state.turn].push(m.captured);
  const keys = (pos.half === 0 ? [] : state.keys).concat(posKey(pos));
  const next = { ...state, ...pos, seq: state.seq + 1, captured, keys,
    last: { from, to, piece: m.piece, captured: m.captured, capSq: m.capSq, promo: m.promo || null, castle: m.castle || null },
    check: inCheck(pos) };
  const result = outcome(next, keys);
  return result ? withResult(next, result) : next;
}

/** Ends the game because one color walked away ('left') or gave up ('resign'): the other color wins. */
export function forfeit(state, loser, kind = 'left') {
  if (!state || state.result) return state;
  return withResult({ ...state, seq: state.seq + 1 }, { kind, winner: other(loser) });
}
export const resign = (state, loser) => forfeit(state, loser, 'resign');

/** A quick sanity check for a state that arrived over the network. */
export function looksLikeState(s) {
  return !!s && typeof s === 'object' && Array.isArray(s.board) && s.board.length === 64 && (s.turn === 'w' || s.turn === 'b') &&
    Number.isInteger(s.seq) && typeof s.white === 'string' && typeof s.black === 'string' && typeof s.castling === 'string' &&
    !!s.captured && Array.isArray(s.captured.w) && Array.isArray(s.captured.b) && Array.isArray(s.keys) && !!s.tally;
}
