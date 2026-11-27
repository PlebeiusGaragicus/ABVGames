// The robot. It looks two half-moves ahead (its move, then your best answer)
// and counts pieces. It likes captures, checks and the middle of the board,
// and it is not hard to beat.
import { legalMoves, applyMove, inCheck, colorOf } from './chess.js';

const VALUE = { p: 1, n: 3, b: 3.2, r: 5, q: 9, k: 0 };

function material(board, me) {
  let sum = 0;
  for (const p of board) if (p) sum += colorOf(p) === me ? VALUE[p.toLowerCase()] : -VALUE[p.toLowerCase()];
  return sum;
}
const centre = sq => 3.5 - Math.max(Math.abs((sq & 7) - 3.5), Math.abs((sq >> 3) - 3.5));   // 0 at the edge, 3 in the middle

export function botMove(pos, rng = Math.random) {
  const me = pos.turn;
  let best = null, bestScore = -Infinity;
  for (const m of legalMoves(pos)) {
    const after = applyMove(pos, m);
    const replies = legalMoves(after);
    let score;
    if (!replies.length) score = inCheck(after) ? 1000 : -0.5;   // checkmate is great, stalemate is a bit sad
    else {
      score = Infinity;
      for (const r of replies) {
        const then = applyMove(after, r);
        let s = material(then.board, me);
        if (inCheck(then) && !legalMoves(then).length) s = -1000;   // do not walk into checkmate
        if (s < score) score = s;
      }
      if (inCheck(after)) score += 0.3;
    }
    const type = m.piece.toLowerCase();
    if (type !== 'k' && type !== 'q') score += 0.06 * (centre(m.to) - centre(m.from));
    if (m.castle) score += 0.4;
    if (m.promo === 'q') score += 0.2;
    score += rng() * 0.25;
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return best;
}
