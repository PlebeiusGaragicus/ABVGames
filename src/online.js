// Playing a match with friends through the ABV server.
//
// One player's computer, the HOST, runs the real match (sim.js) 60 times a
// second. Everyone else is a GUEST: a guest only tells the host which keys
// are down, and draws the snapshots of the whole match that the host sends
// out 30 times a second. A guest draws the match a tenth of a second late,
// gliding between the two snapshots around that moment, so cars and ball
// move smoothly even when a snapshot arrives late.
//
// Every snapshot holds the whole match (positions, speeds, score, clock,
// who drives which car), so if the host leaves, whoever the server makes
// the new host carries on from the last snapshot it saw.
import { keys, wasPressed, axisX, axisY, clamp } from './common.js';
import { createSim, createWorld, copyWorld, lerpWorld, packWorld, unpackWorld, looksLikeSnap, STEP, MATCH_SECONDS } from './sim.js';

const SNAP_MS = 34;        // the host sends at most one snapshot every 34 ms (just under 30 a second)
const INPUT_MS = 34;       // a guest sends its keys at most that often too...
const HEARTBEAT_MS = 250;  // ...and at least this often while a match is on
const DELAY = 0.1;         // how far in the past a guest draws the match, in seconds
const MODES = ['versus', 'teamup'];
// Which car each player gets, in the order they sit in the room. Cars 0 and 1 are Blue, 2 and 3 are Orange.
const SEAT_ORDER = { versus: [0, 2, 1, 3], teamup: [0, 1, 2, 3] };

// A steady beat that keeps going when the window is hidden. (Browsers slow the normal timers and stop
// drawing in a hidden window, and the host must keep the match running for everyone else.)
function startTicker(fn) {
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 8);'], { type: 'text/javascript' }));
    const worker = new Worker(url);
    worker.onmessage = fn;
    return () => { worker.terminate(); URL.revokeObjectURL(url); };
  } catch {
    const id = setInterval(fn, 8);
    return () => clearInterval(id);
  }
}

/**
 * One online match, from Start to the end screen. It is the "driver" that soccer.js draws.
 * @param {import('../vendor/abv-net.js').AbvNet} net
 * @param {object} opts
 * @param {string} opts.mode             'versus' or 'teamup', used when the room does not say
 * @param {() => boolean} opts.blocked   true while a menu covers the game, so the keys are not for driving
 * @param {() => void} opts.again        "Play again" on the end screen
 * @param {object} opts.test             the test hook's knobs: { matchSeconds, record }
 */
export function createMatch(net, opts) {
  const sim = createSim(), w = sim.w;
  const prev = createWorld();           // host: the match one step ago, to draw between steps
  const view = copyWorld(createWorld(), w);   // what is on the screen
  const stats = { snapSent: 0, snapRecv: 0, inSent: 0, inRecv: 0, since: performance.now() };
  let disposed = false;
  let host = false;                     // am I running the match?
  let matchId = null, mode = null, seats = [null, null, null, null];
  let events = [];                      // waiting to be heard and seen here
  let override = null, jumpPresses = 0; // test hook input; Space presses not yet used

  // host
  let acc = 0, lastPump = performance.now(), nextSnap = 0, lastSig = '', lastSnapAt = 0, outEvents = [];
  const remote = new Map();             // player id -> the keys they last sent
  const history = [];                   // test hook: where everything was on recent ticks

  // guest
  let buf = [], offset = null, lastSnap = null, lastFrom = null, shownT = -Infinity, firedK = -1, firedM = null;
  let lastInSig = '', lastInAt = 0, lastInHost = null, jumpCount = 0, leanLocal = 0;

  const myId = () => net.me?.id || null;
  const mySeat = () => (myId() ? seats.indexOf(myId()) : -1);
  const playerOf = id => (id && net.room ? net.room.players.find(p => p.id === id) : null);

  function localKeys() {
    if (opts.blocked()) return { throttle: 0, steer: 0, boost: false };
    if (override) return { throttle: override.throttle, steer: override.steer, boost: override.boost };
    return { throttle: axisY(), steer: -axisX(), boost: keys.has('ShiftLeft') || keys.has('ShiftRight') };
  }

  // ---------- host ----------
  function newMatch() {
    const room = net.room;
    mode = MODES.includes(room?.mode) ? room.mode : MODES.includes(opts.mode) ? opts.mode : 'versus';
    seats = [null, null, null, null];
    (room?.players || []).slice(0, 4).forEach((p, i) => { seats[SEAT_ORDER[mode][i]] = p.id; });
    let id; do { id = Math.floor(Math.random() * 1e9) + 1; } while (id === matchId);
    matchId = id;
    sim.reset(opts.test.matchSeconds || MATCH_SECONDS);
    copyWorld(prev, w);
    remote.clear(); outEvents = []; events = []; jumpPresses = 0;
  }

  function becomeHost() {
    host = true;
    if (lastSnap) {                     // the old host left: carry on from the last thing it told us
      unpackWorld(w, lastSnap);
      matchId = lastSnap.m; mode = lastSnap.md; seats = lastSnap.seats.slice();
      sim.events.length = 0;
      copyWorld(prev, w);
    } else newMatch();                  // Start was just pressed (or the host vanished right then)
    remote.clear(); outEvents = [];
    acc = 0; nextSnap = 0; lastSig = '';
  }

  function becomeGuest() {              // someone else is the host now (we dropped out for a moment)
    host = false;
    buf = []; offset = null; lastSnap = null; lastFrom = null; shownT = -Infinity; firedK = -1;
    lastInHost = null;
  }

  function hostStep() {
    const me = myId();
    const inputs = seats.map(id => {
      if (!id) return null;
      if (id === me) {
        const k = localKeys(), jump = jumpPresses > 0;
        if (jump) jumpPresses--;
        return { ...k, jump };
      }
      const p = playerOf(id);
      if (!p || p.away) return null;    // gone or reconnecting: a robot drives until they are back
      const r = remote.get(id);
      if (!r) return { throttle: 0, steer: 0, boost: false, jump: false };
      const jump = r.done < r.jumps;
      if (jump) r.done++;
      return { throttle: r.throttle, steer: r.steer, boost: r.boost, jump };
    });
    copyWorld(prev, w);
    sim.step(STEP, inputs);
    if (sim.events.length) {
      const fresh = sim.events.splice(0);
      events.push(...fresh);
      if (outEvents.length < 24) outEvents.push(...fresh);
    }
    if (opts.test.record) {
      history.push({ k: w.tick, b: w.ball.pos.toArray(), cs: w.cars.map(c => c.pos.toArray()) });
      if (history.length > 600) history.shift();
    }
  }

  function sendSnap(now) {
    const s = packWorld(w);
    // Nothing moved since the last one (everyone is on the end screen)? Then one a second is plenty.
    const sig = JSON.stringify([s.p, s.s, s.b, s.cs, s.pd, seats]);
    if (sig === lastSig && !outEvents.length && now - lastSnapAt < 1000) return;
    lastSig = sig; lastSnapAt = now;
    s.t = 's'; s.m = matchId; s.md = mode; s.seats = seats;
    if (outEvents.length) s.e = outEvents.splice(0);
    if (net.send(s)) stats.snapSent++;
  }

  function onInput(d, from) {
    if (!host || !seats.includes(from)) return;
    stats.inRecv++;
    let r = remote.get(from);
    if (!r) remote.set(from, r = { throttle: 0, steer: 0, boost: false, jumps: 0, done: null });
    r.throttle = clamp(Number(d.a) || 0, -1, 1); r.steer = clamp(Number(d.d) || 0, -1, 1); r.boost = !!d.b;
    r.jumps = Math.max(0, Math.floor(Number(d.j)) || 0);
    // The first count we hear from a player (or a count that went backwards) is where we start counting their jumps.
    if (r.done == null || r.jumps < r.done) r.done = r.jumps;
    if (r.jumps - r.done > 2) r.done = r.jumps - 2;
  }

  // ---------- guest ----------
  function onSnap(d, from) {
    if (host || !net.room || from !== net.room.host || !looksLikeSnap(d)) return;
    if (!Array.isArray(d.seats) || d.seats.length !== 4) return;
    stats.snapRecv++;
    const T = d.k * STEP, now = performance.now() / 1000, sample = now - T;
    const last = buf[buf.length - 1];
    if (last && T <= last.T) {          // time went backwards: a different host started over
      if (from === lastFrom && d.m === matchId) return;
      buf = []; offset = null; shownT = -Infinity; firedK = -1;
    }
    // offset is how far this computer's clock is from the host's match time. It follows the arrivals slowly, so one
    // late snapshot does not shake the picture. A new host, or a long stall, starts it afresh.
    if (offset == null || from !== lastFrom || Math.abs(sample - offset) > 0.5) offset = sample;
    else offset += (sample - offset) * 0.05;
    lastSnap = d; lastFrom = from;
    matchId = d.m; mode = d.md; seats = d.seats.map(id => (typeof id === 'string' ? id : null));
    const world = unpackWorld(createWorld(), d);
    world.T = T; world.m = d.m; world.e = Array.isArray(d.e) ? d.e.slice(0, 32).filter(Array.isArray) : null;
    buf.push(world);
    if (buf.length > 90) buf.shift();
  }

  // The host came back, or changed. It may be a window that was only just opened and knows nothing
  // about this match, so tell it the newest thing we know. A host that is already running the match ignores this.
  function tellHost() {
    const room = net.room;
    if (host || !lastSnap || !room || room.host === myId() || net.status !== 'ready') return;
    net.send({ t: 'h', s: lastSnap }, room.host);
  }
  /** For a host that has just opened this match and knows nothing yet: carry on from a guest's last snapshot. */
  function adopt(snap) {
    if (host || lastSnap || !looksLikeSnap(snap) || !Array.isArray(snap.seats) || snap.seats.length !== 4) return false;
    lastSnap = { ...snap, seats: snap.seats.map(id => (typeof id === 'string' ? id : null)), md: MODES.includes(snap.md) ? snap.md : 'versus' };
    return true;
  }

  /** The match as it was at host time T, drawn into dst. */
  function sampleAt(T, dst) {
    if (!buf.length) return null;
    let i = buf.length - 1;
    while (i > 0 && buf[i].T > T) i--;
    const a = buf[i], b = buf[i + 1];
    if (!b || T <= a.T || a.m !== b.m) return copyWorld(dst, a);   // (a new match never blends with the old one)
    // After a long gap (a hiccup, or the quiet end screen), stay on the old moment and only glide in at the end.
    const span = Math.min(b.T - a.T, 0.1);
    return lerpWorld(dst, a, b, clamp((T - (b.T - span)) / span, 0, 1));
  }

  function sendInput(now) {
    const me = mySeat(), room = net.room;
    if (me < 0 || !room || net.status !== 'ready' || room.host === myId()) return;
    const k = localKeys();
    const sig = `${k.throttle},${k.steer},${k.boost ? 1 : 0},${jumpCount}`;
    const changed = sig !== lastInSig || room.host !== lastInHost;
    const beat = view.state === 'over' ? 2000 : HEARTBEAT_MS;
    if (!(changed && now - lastInAt >= INPUT_MS) && now - lastInAt < beat) return;
    if (!net.send({ t: 'i', a: k.throttle, d: k.steer, b: k.boost ? 1 : 0, j: jumpCount }, room.host)) return;
    stats.inSent++;
    lastInSig = sig; lastInAt = now; lastInHost = room.host;
  }

  // ---------- both ----------
  // Runs on the ticker (so it works in a hidden window) and before every drawn frame.
  function pump() {
    if (disposed) return;
    const now = performance.now(), dt = (now - lastPump) / 1000;
    lastPump = now;
    const isHost = net.isHost;
    if (isHost && !host) becomeHost(); else if (!isHost && host && net.room) becomeGuest();
    if (host) {
      acc = Math.min(acc + dt, 0.25);   // after a long freeze, do not try to replay it all
      while (acc >= STEP) { hostStep(); acc -= STEP; }
      const others = net.room && net.room.players.length > 1;
      if (others && net.status === 'ready' && now >= nextSnap) { sendSnap(now); nextSnap = Math.max(nextSnap + SNAP_MS, now + 20); }
    } else sendInput(now);
  }
  const stopTicker = startTicker(pump);

  /** Called once per drawn frame: returns the world to draw. */
  function frame(dt) {
    const me = mySeat();
    const blocked = opts.blocked();
    const live = view.state === 'play' || view.state === 'goal';
    if (!blocked && view.state === 'over' && (wasPressed('Enter') || wasPressed('KeyR'))) { opts.again(); return view; }
    if (!blocked && !override && wasPressed('Space')) pressJump(live, me);
    pump();
    if (host) {
      lerpWorld(view, prev, w, clamp(acc / STEP, 0, 1));
      return view;
    }
    if (buf.length) {
      const T = performance.now() / 1000 - offset - DELAY;
      shownT = Math.max(shownT, Math.min(T, buf[buf.length - 1].T));   // time only goes forward, and never past what we know
      for (const s of buf) {            // sounds and confetti from snapshots we have now reached
        if (s.T > shownT) break;
        if (s.tick <= firedK && s.m === firedM) continue;
        firedK = s.tick; firedM = s.m;
        if (s.e) for (const e of s.e) if (!(e[0] === 'j' && e[1] === me)) events.push(e);   // our own jump already beeped
      }
      sampleAt(shownT, view);
      while (buf.length > 2 && buf[1].T < shownT) buf.shift();
    }
    // Our own car answers the keys right away where that cannot disagree with the host: flame and lean.
    if (me >= 0 && live && !blocked) {
      const c = view.cars[me], k = localKeys();
      c.boosting = k.boost && c.boost > 0.5;
      leanLocal += (k.steer * clamp(c.vel.length() / 25, 0, 1) - leanLocal) * Math.min(1, 8 * dt);
      c.lean = leanLocal;
    }
    return view;
  }
  function pressJump(live, me) {
    if (host) { jumpPresses = Math.min(jumpPresses + 1, 2); return; }
    jumpCount++;
    const c = view.cars[me];
    if (live && c && (c.onGround || c.jumps < 2)) events.push(['j', me, c.onGround ? 1 : 2]);   // beep now, not a moment later
  }

  /** Who drives each car right now, for the name tags. */
  function drivers() {
    const me = myId();
    return seats.map(id => {
      const p = playerOf(id);
      if (!p) return { label: '🤖 Robot', robot: true, you: false };
      if (p.away) return { label: `🤖 for ${p.name}`, robot: true, you: false };
      return { label: `${p.avatar} ${p.name}`, robot: false, you: id === me };
    });
  }

  const pos = v => [v.x, v.y, v.z].map(n => Math.round(n * 100) / 100);
  return {
    online: true,
    get me() { return mySeat(); },
    get matchId() { return matchId; },
    get isHost() { return host; },
    get over() { return view.state === 'over'; },
    frame, drivers, onSnap, onInput, pump, tellHost, adopt,
    takeEvents: () => events.splice(0),
    again: () => opts.again(),
    dispose() { disposed = true; stopTicker(); },

    // ----- for the test hook -----
    stats, history, sim,
    /** Drive this player's car from a test: { throttle, steer, boost, jump }, or null to give the keyboard back. */
    setInput(inp) {
      if (!inp) { override = null; return; }
      override = { throttle: clamp(Number(inp.throttle) || 0, -1, 1), steer: clamp(Number(inp.steer) || 0, -1, 1), boost: !!inp.boost };
      if (inp.jump) pressJump(view.state === 'play' || view.state === 'goal', mySeat());
    },
    setClock(seconds) { if (host) w.clock = seconds; return host; },
    /** What this player sees right now (a guest sees the match a moment late). tick says which moment of the host's match that is. */
    state() {
      let s = view, tick = w.tick;
      if (!host) {
        s = createWorld();
        const T = buf.length ? Math.min(performance.now() / 1000 - offset - DELAY, buf[buf.length - 1].T) : 0;
        if (!sampleAt(T, s)) copyWorld(s, view);
        tick = T / STEP;
      } else s = w;
      return { role: host ? 'host' : 'guest', mode, matchId, seats: seats.slice(), me: mySeat(), tick, newest: host ? w.tick : buf.length ? buf[buf.length - 1].tick : null,
        phase: s.state, phaseT: s.stateT, clock: s.clock, score: s.score.slice(), ball: pos(s.ball.pos),
        cars: s.cars.map(c => ({ pos: pos(c.pos), yaw: c.yaw, boost: c.boost, human: c.human, boosting: c.boosting, onGround: c.onGround })),
        drivers: drivers().map(d => d.label + (d.you ? ' (you)' : '')) };
    },
  };
}
