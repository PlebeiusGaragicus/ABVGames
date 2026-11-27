// Run with: node test/rules.test.js
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  newGame, dealRound, applyAction, botMove, canPlay, canDraw, canPass, legalPlays, cardPoints, handPoints,
  newDeck, isEight, topCard, suitOf, rankOf, SUITS,
} from '../src/rules.js';

// A small seeded random number maker, so a failing game can be replayed.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seats = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Player' + i, avatar: '🦊' }));
const allCards = s => [...s.hands.flat(), ...s.draw, ...s.discard].sort();
const fullDeck = newDeck().sort();

// Builds a little hand-made position to test one rule at a time.
function position({ hands, discard, draw = [], suit, turn = 0 }) {
  const s = newGame(seats(hands.length), seeded(1));
  return { ...s, hands, discard, draw, suit: suit || suitOf(discard[discard.length - 1]), turn, drew: false, drawn: null, stuck: 0 };
}

test('a deck has 52 different cards', () => {
  assert.equal(new Set(newDeck()).size, 52);
});

test('deal sizes: 7 cards each for 2 players, 5 each for 3 or 4', () => {
  for (const [n, size] of [[2, 7], [3, 5], [4, 5]]) {
    const s = newGame(seats(n), seeded(n));
    assert.equal(s.hands.length, n);
    for (const h of s.hands) assert.equal(h.length, size);
    assert.equal(s.discard.length, 1);
    assert.equal(s.draw.length, 52 - n * size - 1);
    assert.deepEqual(allCards(s), fullDeck);
    assert.equal(s.suit, suitOf(topCard(s)));
    assert.equal(s.phase, 'play');
    assert.deepEqual(s.scores, Array(n).fill(0));
  }
  assert.throws(() => newGame(seats(1)));
  assert.throws(() => newGame(seats(5)));
});

test('the starter card is never an eight', () => {
  for (let seed = 1; seed <= 400; seed++) {
    const s = newGame(seats(4), seeded(seed));
    assert.ok(!isEight(topCard(s)), 'seed ' + seed);
    assert.deepEqual(allCards(s), fullDeck);
  }
});

test('legal plays: match the suit or the rank, or play an eight', () => {
  const s = position({ hands: [['5H', '9C', '9S', '8D', 'KD'], ['2C']], discard: ['9H'] });
  assert.ok(canPlay(s, '5H'));      // same suit
  assert.ok(canPlay(s, '9C'));      // same rank
  assert.ok(canPlay(s, '8D'));      // eights are wild
  assert.ok(!canPlay(s, 'KD'));
  assert.deepEqual(legalPlays(s, 0).sort(), ['5H', '8D', '9C', '9S']);
  assert.deepEqual(legalPlays(s, 1), []);          // not their turn
  assert.equal(applyAction(s, 0, { a: 'play', card: 'KD' }).ok, false);
  assert.equal(applyAction(s, 1, { a: 'play', card: '2C' }).ok, false);   // out of turn
  assert.equal(applyAction(s, 0, { a: 'play', card: 'AS' }).ok, false);   // not in the hand
  const r = applyAction(s, 0, { a: 'play', card: '9C' });
  assert.ok(r.ok);
  assert.equal(topCard(r.state), '9C');
  assert.equal(r.state.suit, 'C');
  assert.equal(r.state.turn, 1);
  assert.equal(r.state.seq, s.seq + 1);
  assert.deepEqual(s.hands[0], ['5H', '9C', '9S', '8D', 'KD'], 'the old state is left alone');
});

test('an eight needs a suit, and that suit is the one to match next', () => {
  const s = position({ hands: [['8D', '3C'], ['KS', 'KH', '4D']], discard: ['9H'] });
  assert.equal(applyAction(s, 0, { a: 'play', card: '8D' }).ok, false);
  assert.equal(applyAction(s, 0, { a: 'play', card: '8D', suit: 'X' }).ok, false);
  const r = applyAction(s, 0, { a: 'play', card: '8D', suit: 'S' });
  assert.ok(r.ok);
  assert.equal(r.state.suit, 'S');
  assert.equal(r.state.last.eight, true);
  assert.deepEqual(legalPlays(r.state, 1), ['KS']);   // not the diamond: the suit is spades now
  const r2 = applyAction(r.state, 1, { a: 'play', card: 'KS' });
  assert.equal(r2.state.suit, 'S');
});

test('drawing: a card that fits may be played or kept, one that does not ends the turn', () => {
  // The top of the draw pile is the end of the list.
  const s = position({ hands: [['2C'], ['3C', '4C']], discard: ['9H'], draw: ['KS', '5H'] });
  assert.equal(applyAction(s, 0, { a: 'pass' }).ok, false);          // must draw first
  const r = applyAction(s, 0, { a: 'draw' });
  assert.ok(r.ok);
  assert.deepEqual(r.state.hands[0], ['2C', '5H']);
  assert.equal(r.state.turn, 0);                                     // 5H fits, so still their turn
  assert.equal(r.state.drew, true);
  assert.ok(canPass(r.state, 0));
  assert.deepEqual(legalPlays(r.state, 0), ['5H']);
  assert.equal(applyAction(r.state, 0, { a: 'draw' }).ok, false);    // only one draw a turn
  assert.equal(applyAction(r.state, 0, { a: 'pass' }).state.turn, 1);
  assert.equal(applyAction(r.state, 0, { a: 'play', card: '5H' }).state.turn, 1);
  // The next player draws KS, which does not fit on 9H: their turn ends by itself.
  const p = applyAction(r.state, 0, { a: 'pass' }).state;
  const d = applyAction(p, 1, { a: 'draw' });
  assert.deepEqual(d.state.hands[1], ['3C', '4C', 'KS']);
  assert.equal(d.state.turn, 0);
  assert.equal(d.state.drew, false);
});

test('after drawing, only the drawn card may be played', () => {
  const s = position({ hands: [['2H', '7C'], ['3C']], discard: ['9H'], draw: ['5H'] });
  const r = applyAction(s, 0, { a: 'draw' }).state;
  assert.equal(applyAction(r, 0, { a: 'play', card: '2H' }).ok, false);
  assert.ok(applyAction(r, 0, { a: 'play', card: '5H' }).ok);
});

test('an empty draw pile is refilled from the discard pile, keeping its top card', () => {
  const s = position({ hands: [['2C'], ['3C']], discard: ['4D', '5D', '6D', '9H'], draw: [] });
  assert.ok(canDraw(s));
  const r = applyAction(s, 0, { a: 'draw' }, seeded(7));
  assert.ok(r.ok);
  assert.equal(r.state.last.reshuffled, true);
  assert.deepEqual(r.state.discard, ['9H']);
  assert.equal(r.state.draw.length, 2);
  assert.equal(r.state.hands[0].length, 2);
  assert.deepEqual(allCards(r.state), allCards(s));
});

test('with nothing left to draw the turn passes, and a table that is stuck ends the round', () => {
  const s = position({ hands: [['2C', 'KC'], ['3C'], ['4S', '5S']], discard: ['9H'], draw: [] });
  assert.ok(!canDraw(s));
  assert.equal(applyAction(s, 0, { a: 'draw' }).ok, false);
  assert.ok(canPass(s, 0));
  let r = applyAction(s, 0, { a: 'pass' });
  assert.equal(r.state.turn, 1);
  assert.equal(r.state.phase, 'play');
  r = applyAction(r.state, 1, { a: 'pass' });
  r = applyAction(r.state, 2, { a: 'pass' });
  assert.equal(r.state.phase, 'over');
  assert.equal(r.state.result.blocked, true);
  assert.equal(r.state.result.winner, 1);                 // 3 points is the lowest hand
  assert.equal(r.state.result.points, (12 - 3) + (9 - 3));
  assert.equal(r.state.scores[1], 15);
});

test('scoring: 8 = 50, faces = 10, ace = 1, the rest their number', () => {
  assert.equal(cardPoints('8S'), 50);
  assert.equal(cardPoints('KH'), 10);
  assert.equal(cardPoints('QD'), 10);
  assert.equal(cardPoints('JC'), 10);
  assert.equal(cardPoints('AS'), 1);
  assert.equal(cardPoints('10D'), 10);
  assert.equal(cardPoints('7C'), 7);
  assert.equal(handPoints(['8S', 'KH', 'AS', '7C']), 68);
});

test('emptying your hand wins the round and scores the cards the others hold', () => {
  const s = position({ hands: [['9C'], ['8S', 'KH'], ['AS', '7C']], discard: ['9H'] });
  s.scores = [5, 20, 0];
  const r = applyAction(s, 0, { a: 'play', card: '9C' });
  assert.equal(r.state.phase, 'over');
  assert.deepEqual(r.state.result, { winner: 0, points: 68, blocked: false, left: [0, 60, 8] });
  assert.deepEqual(r.state.scores, [73, 20, 0]);
  assert.equal(applyAction(r.state, 1, { a: 'draw' }).ok, false);   // the round is over
  // The next round keeps the scores, deals fresh hands and a different player starts.
  const next = dealRound(r.state, seeded(3));
  assert.deepEqual(next.scores, [73, 20, 0]);
  assert.equal(next.round, s.round + 1);
  assert.equal(next.turn, s.round % 3);
  assert.equal(next.phase, 'play');
  assert.ok(next.seq > r.state.seq);
  for (const h of next.hands) assert.equal(h.length, 5);
  assert.deepEqual(allCards(next), fullDeck);
});

test('the robot plays a card that fits and keeps its eights for last', () => {
  const s = position({ hands: [['8D', '5H', 'KC'], ['2C']], discard: ['9H'], draw: ['3S'] });
  for (let i = 0; i < 20; i++) assert.deepEqual(botMove(s, 0, seeded(i)), { a: 'play', card: '5H' });
  const only8 = position({ hands: [['8D', 'KC', '2C', '2S'], ['2C']], discard: ['9H'], draw: ['3S'] });
  assert.deepEqual(botMove(only8, 0, seeded(1)), { a: 'play', card: '8D', suit: 'C' });   // it holds the most clubs
  const none = position({ hands: [['KC'], ['2C']], discard: ['9H'], draw: ['3S'] });
  assert.deepEqual(botMove(none, 0), { a: 'draw' });
  const empty = position({ hands: [['KC'], ['2C']], discard: ['9H'], draw: [] });
  assert.deepEqual(botMove(empty, 0), { a: 'pass' });
});

test('robots play whole games to the end without breaking a rule', () => {
  let rounds = 0, blocked = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const rng = seeded(seed * 7919);
    const n = 2 + (seed % 3);
    let s = newGame(seats(n), rng);
    for (let round = 0; round < 3; round++) {
      let moves = 0;
      while (s.phase === 'play') {
        const seat = s.turn;
        const r = applyAction(s, seat, botMove(s, seat, rng), rng);
        assert.ok(r.ok, `seed ${seed}: ${r.error}`);
        assert.equal(r.state.seq, s.seq + 1);
        s = r.state;
        assert.deepEqual(allCards(s), fullDeck, `seed ${seed}: a card went missing`);
        assert.ok(SUITS.includes(s.suit));
        if (!isEight(topCard(s))) assert.equal(s.suit, suitOf(topCard(s)));
        assert.ok(++moves < 5000, `seed ${seed}: the round never ends`);
      }
      const { winner, points, blocked: wasBlocked, left } = s.result;
      if (wasBlocked) blocked++; else assert.equal(s.hands[winner].length, 0);
      assert.equal(points, wasBlocked ? left.reduce((a, b) => a + b, 0) - left[winner] * n : left.reduce((a, b) => a + b, 0));
      assert.ok(rankOf(topCard(s)));
      rounds++;
      const before = s.scores.slice();
      s = dealRound(s, rng);
      assert.deepEqual(s.scores, before);
    }
    assert.equal(s.scores.reduce((a, b) => a + b, 0) >= 0, true);
  }
  assert.equal(rounds, 900);
  assert.ok(blocked < rounds / 10, 'stuck rounds should be rare');
});
