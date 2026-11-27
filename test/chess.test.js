// Run with:  node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { fromFen, toFen, START_FEN, perft, legalMoves, newGame, play, forfeit, resign, findMove, sqIndex, sqName,
  insufficientMaterial, looksLikeState } from '../src/chess.js';
import { botMove } from '../src/bot.js';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
const playAll = (state, moves) => {
  for (const mv of moves.split(' ')) {
    const next = play(state, mv.slice(0, 2), mv.slice(2, 4), mv[4]);
    assert.ok(next, `move ${mv} should be legal`);
    state = next;
  }
  return state;
};

test('perft from the start position', () => {
  const pos = fromFen(START_FEN);
  assert.equal(perft(pos, 1), 20);
  assert.equal(perft(pos, 2), 400);
  assert.equal(perft(pos, 3), 8902);
  assert.equal(perft(pos, 4), 197281);
});

test('perft from Kiwipete (castling, en passant, promotions, pins)', () => {
  const pos = fromFen(KIWIPETE);
  assert.equal(perft(pos, 1), 48);
  assert.equal(perft(pos, 2), 2039);
  assert.equal(perft(pos, 3), 97862);
});

test('more perft positions', () => {
  assert.equal(perft(fromFen('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 4), 43238);                    // en passant pins
  assert.equal(perft(fromFen('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 3), 9467);   // promotions
  assert.equal(perft(fromFen('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 3), 62379);
});

test('FEN round trip', () => {
  assert.equal(toFen(fromFen(START_FEN)), START_FEN);
  assert.equal(toFen(fromFen(KIWIPETE)), KIWIPETE);
  assert.equal(sqName(sqIndex('e4')), 'e4');
});

test("fool's mate ends the game and counts a win for black", () => {
  const s = playAll(newGame({ white: 'alice', black: 'bob' }), 'f2f3 e7e5 g2g4 d8h4');
  assert.deepEqual(s.result, { kind: 'checkmate', winner: 'b' });
  assert.equal(s.check, true);
  assert.deepEqual(s.tally, { bob: 1 });
  assert.equal(s.seq, 5);
  assert.equal(play(s, 'a2', 'a3'), null, 'no moves after the game is over');
  assert.ok(looksLikeState(JSON.parse(JSON.stringify(s))));
});

test('illegal moves are refused and the state is not changed', () => {
  const s = newGame();
  const before = JSON.stringify(s);
  assert.equal(play(s, 'e2', 'e5'), null);
  assert.equal(play(s, 'e7', 'e5'), null, 'black cannot move first');
  assert.equal(play(s, 'e1', 'e2'), null);
  assert.equal(play(s, 'zz', 'e4'), null);
  assert.equal(JSON.stringify(s), before);
});

test('captures, en passant and the captured lists', () => {
  let s = playAll(newGame(), 'e2e4 d7d5 e4d5 d8d5');
  assert.deepEqual(s.captured, { w: ['p'], b: ['P'] });
  s = playAll(newGame(), 'e2e4 a7a6 e4e5 d7d5');
  assert.equal(s.ep, sqIndex('d6'));
  s = play(s, 'e5', 'd6');
  assert.equal(s.board[sqIndex('d5')], null, 'the pawn that was passed is gone');
  assert.equal(s.last.capSq, sqIndex('d5'));
  assert.deepEqual(s.captured.w, ['p']);
});

test('castling moves the rook and is lost after the king moves', () => {
  let s = playAll(newGame(), 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 e1g1');
  assert.equal(s.board[sqIndex('g1')], 'K');
  assert.equal(s.board[sqIndex('f1')], 'R');
  assert.equal(s.last.castle, 'K');
  assert.equal(s.castling, 'kq');
  s = playAll(newGame(), 'e2e4 e7e5 e1e2 a7a6 e2e1 a6a5 g1f3 a5a4 f1c4 a4a3');
  assert.equal(findMove(s, sqIndex('e1'), sqIndex('g1')), null);
});

test('promotion defaults to a queen and can be a knight', () => {
  const s = newGame({ fen: '8/P6k/8/8/8/8/8/K7 w - - 0 1' });
  assert.equal(play(s, 'a7', 'a8').board[sqIndex('a8')], 'Q');
  assert.equal(play(s, 'a7', 'a8', 'n').board[sqIndex('a8')], 'N');
  assert.equal(play(s, 'a7', 'a8', 'x').board[sqIndex('a8')], 'Q');
});

test('stalemate, not enough pieces, 50 moves and repetition are draws', () => {
  let s = play(newGame({ fen: '7k/5Q2/8/8/8/8/8/K7 w - - 0 1' }), 'f7', 'f1');
  assert.equal(s.result, null);
  s = play(newGame({ fen: '7k/8/5Q2/8/8/8/8/K7 w - - 0 1' }), 'f6', 'f7');
  assert.deepEqual(s.result, { kind: 'stalemate', winner: null });
  assert.equal(s.draws, 1);
  s = play(newGame({ fen: '7k/8/8/8/8/8/p7/K7 w - - 0 1' }), 'a1', 'a2');
  assert.deepEqual(s.result, { kind: 'material', winner: null });
  assert.equal(insufficientMaterial(fromFen('7k/8/8/8/8/8/8/KNN5 w - - 0 1').board), false);
  assert.equal(insufficientMaterial(fromFen('7k/8/8/8/8/8/8/KB1B4 w - - 0 1').board), true);
  assert.equal(insufficientMaterial(fromFen('7k/8/8/8/8/8/8/KBB5 w - - 0 1').board), false);
  s = play(newGame({ fen: '7k/8/8/8/8/8/8/KR6 w - - 99 80' }), 'b1', 'b2');
  assert.deepEqual(s.result, { kind: 'fifty', winner: null });
  s = playAll(newGame(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
  assert.equal(s.result, null);
  s = play(s, 'f6', 'g8');
  assert.deepEqual(s.result, { kind: 'repeat', winner: null });
});

test('giving up gives the win to the other player', () => {
  const s = resign(playAll(newGame({ white: 'alice', black: 'bob' }), 'e2e4 e7e5'), 'w');
  assert.deepEqual(s.result, { kind: 'resign', winner: 'b' });
  assert.deepEqual(s.tally, { bob: 1 });
  assert.equal(resign(s, 'b'), s);            // a finished game stays finished
  assert.equal(play(s, 'g1', 'f3'), null);
});

test('forfeit gives the win to the player who stayed', () => {
  const s = forfeit(playAll(newGame({ white: 'alice', black: 'bob' }), 'e2e4'), 'b');
  assert.deepEqual(s.result, { kind: 'left', winner: 'w' });
  assert.deepEqual(s.tally, { alice: 1 });
  assert.equal(s.seq, 3);
});

test('the robot always plays a legal move and takes a free queen', () => {
  let s = newGame();
  for (let i = 0; i < 60 && !s.result; i++) {
    const m = botMove(s);
    assert.ok(legalMoves(s).some(x => x.from === m.from && x.to === m.to));
    s = play(s, m.from, m.to, m.promo);
    assert.ok(s);
  }
  const free = fromFen('k7/8/8/3q4/4P3/8/8/K7 w - - 0 1');
  assert.equal(sqName(botMove(free).to), 'd5');
  const mate = fromFen('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1');
  assert.equal(sqName(botMove(mate).to), 'e8');
});
