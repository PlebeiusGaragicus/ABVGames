// The rules and physics of a Car Soccer match, with no drawing and no sound.
// The solo game steps it once a frame. Online, only the host steps it (on a
// fixed timestep) and everyone else draws the snapshots the host sends.
import { THREE, clamp, wrapAngle, rand } from './common.js';

export const FX = 40, FZ = 25;          // field half-size
export const GW = 8, GH = 6, GD = 5;    // goal half-width, height, depth
export const CEIL = 15, BR = 2.2;       // ceiling height, ball radius (as big as a car!)
export const MATCH_SECONDS = 180;
export const STEP = 1 / 60;             // the online timestep
export const PAD_SPOTS = [[-28, -18], [-28, 18], [28, -18], [28, 18], [0, -20], [0, 20]];
export const PHASES = ['countdown', 'play', 'goal', 'over'];
export const NO_INPUT = { throttle: 0, steer: 0, boost: false, jump: false };
const SPOTS = [[-18, -5], [-30, 7], [18, 5], [30, -7]];

/** Everything there is to know about a match at one moment. Cars 0 and 1 are Blue, 2 and 3 are Orange. */
export function createWorld() {
  return {
    cars: [0, 0, 1, 1].map((team, i) => ({ i, team, human: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0,
      onGround: true, jumps: 0, boost: 34, seed: rand(0, 10), lean: 0, boosting: false })),
    ball: { pos: new THREE.Vector3(), vel: new THREE.Vector3() },
    pads: PAD_SPOTS.map(([x, z]) => ({ x, z, cool: 0 })),
    score: [0, 0], clock: MATCH_SECONDS, state: 'countdown', stateT: 3, time: 0, tick: 0,
  };
}

export function copyWorld(dst, src) {
  src.cars.forEach((c, i) => {
    const d = dst.cars[i];
    d.pos.copy(c.pos); d.vel.copy(c.vel);
    d.human = c.human; d.yaw = c.yaw; d.onGround = c.onGround; d.jumps = c.jumps; d.boost = c.boost; d.lean = c.lean; d.boosting = c.boosting;
  });
  dst.ball.pos.copy(src.ball.pos); dst.ball.vel.copy(src.ball.vel);
  src.pads.forEach((p, i) => { dst.pads[i].cool = p.cool; });
  dst.score[0] = src.score[0]; dst.score[1] = src.score[1];
  dst.clock = src.clock; dst.state = src.state; dst.stateT = src.stateT; dst.time = src.time; dst.tick = src.tick;
  return dst;
}

/**
 * dst = the world a fraction t of the way from a to b (two moments close together).
 * Things that cannot be blended (who is on the ground, the score, the phase) come from a.
 */
export function lerpWorld(dst, a, b, t) {
  // A kickoff puts everything somewhere new: show the old moment until the new one is due, never a blur between them.
  if (t <= 0 || (a.state !== b.state && b.state === 'countdown')) return copyWorld(dst, a);
  if (t >= 1) return copyWorld(dst, b);
  copyWorld(dst, a);
  dst.cars.forEach((d, i) => {
    const q = b.cars[i];
    d.pos.lerp(q.pos, t); d.vel.lerp(q.vel, t);
    d.yaw += wrapAngle(q.yaw - d.yaw) * t;
    d.boost += (q.boost - d.boost) * t; d.lean += (q.lean - d.lean) * t;
  });
  dst.ball.pos.lerp(b.ball.pos, t); dst.ball.vel.lerp(b.ball.vel, t);
  dst.clock += (b.clock - a.clock) * t;
  if (a.state === b.state) dst.stateT += (b.stateT - a.stateT) * t;
  dst.time += (b.time - a.time) * t;
  return dst;
}

// ---------- snapshots: a world as a small pile of rounded numbers ----------
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const num = (v, lo, hi) => (Number.isFinite(v) ? clamp(v, lo, hi) : 0);

export function packWorld(w) {
  return {
    k: w.tick, p: PHASES.indexOf(w.state), pt: r2(w.stateT), c: r2(w.clock), s: [w.score[0], w.score[1]],
    b: [r2(w.ball.pos.x), r2(w.ball.pos.y), r2(w.ball.pos.z), r2(w.ball.vel.x), r2(w.ball.vel.y), r2(w.ball.vel.z)],
    cs: w.cars.map(c => [r2(c.pos.x), r2(c.pos.y), r2(c.pos.z), r2(c.vel.x), r2(c.vel.y), r2(c.vel.z), r3(wrapAngle(c.yaw)), r1(c.boost),
      (c.onGround ? 1 : 0) | (c.boosting ? 2 : 0) | (c.jumps << 2) | (c.human ? 16 : 0), r2(c.lean)]),
    pd: w.pads.map(p => r1(Math.max(0, p.cool))),
  };
}

/** True when s looks like something packWorld made. Snapshots come over the network, so check before trusting. */
export function looksLikeSnap(s) {
  const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
  return !!s && Number.isFinite(s.k) && PHASES[s.p] !== undefined && Number.isFinite(s.pt) && Number.isFinite(s.c) &&
    nums(s.s, 2) && nums(s.b, 6) && nums(s.pd, PAD_SPOTS.length) && Array.isArray(s.cs) && s.cs.length === 4 && s.cs.every(c => nums(c, 10));
}

export function unpackWorld(w, s) {
  w.tick = s.k; w.time = s.k * STEP; w.state = PHASES[s.p]; w.stateT = num(s.pt, 0, 10); w.clock = num(s.c, 0, 3600);
  w.score[0] = num(s.s[0], 0, 999); w.score[1] = num(s.s[1], 0, 999);
  w.ball.pos.set(num(s.b[0], -60, 60), num(s.b[1], 0, 30), num(s.b[2], -40, 40)); w.ball.vel.set(num(s.b[3], -80, 80), num(s.b[4], -80, 80), num(s.b[5], -80, 80));
  s.cs.forEach((a, i) => {
    const c = w.cars[i];
    c.pos.set(num(a[0], -60, 60), num(a[1], 0, 30), num(a[2], -40, 40)); c.vel.set(num(a[3], -80, 80), num(a[4], -80, 80), num(a[5], -80, 80));
    c.yaw = num(a[6], -7, 7); c.boost = num(a[7], 0, 100);
    c.onGround = !!(a[8] & 1); c.boosting = !!(a[8] & 2); c.jumps = (a[8] >> 2) & 3; c.human = !!(a[8] & 16); c.lean = num(a[9], -1, 1);
  });
  s.pd.forEach((v, i) => { w.pads[i].cool = num(v, 0, 10); });
  return w;
}

// ---------- the simulation ----------
export function createSim() {
  const w = createWorld();
  const { cars, ball, pads } = w;
  const events = [];   // one-shot things for sound and sparkle: ['g', team, x, y, z] goal, ['h', speed] ball hit,
                       // ['c'] car crash, ['j', car, 1 or 2] jump, ['p', car] boost pad

  function kickoff() {
    cars.forEach((c, i) => {
      c.pos.set(SPOTS[i][0], 0, SPOTS[i][1]); c.vel.set(0, 0, 0);
      c.yaw = c.team === 0 ? Math.PI / 2 : -Math.PI / 2;
      c.onGround = true; c.jumps = 0; c.boost = Math.max(c.boost, 34);
    });
    ball.pos.set(0, BR + 4, 0); ball.vel.set(0, 0, 0);
    w.state = 'countdown'; w.stateT = 3;
  }

  /** Start a whole new match. */
  function reset(seconds = MATCH_SECONDS) {
    for (const c of cars) { c.boost = 34; c.lean = 0; c.boosting = false; c.human = false; }
    for (const p of pads) p.cool = 0;
    w.score[0] = w.score[1] = 0; w.clock = seconds;
    events.length = 0;
    kickoff();
  }

  // ----- AI -----
  function aiInput(car) {
    const dir = car.team === 0 ? 1 : -1;
    const mate = cars.find(c => c.team === car.team && c !== car);
    const dMe = car.pos.distanceTo(ball.pos), dMate = mate.pos.distanceTo(ball.pos);
    const ownX = -dir * FX;
    const danger = Math.abs(ball.pos.x - ownX) < 20;
    const attacker = dMe <= dMate || danger;
    const lead = Math.min(dMe / 35, 0.7);
    const px = clamp(ball.pos.x + ball.vel.x * lead, -FX + 2, FX - 2), pz = clamp(ball.pos.z + ball.vel.z * lead, -FZ + 2, FZ - 2);
    let tx, tz, stopNear = false;
    if (attacker) {
      let gx = dir * FX - px, gz = -pz; const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl;
      const bx = px - car.pos.x, bz = pz - car.pos.z, bl = Math.hypot(bx, bz) || 1;
      const align = (bx * gx + bz * gz) / bl;
      if (align > 0.5) { tx = px - gx * 1.2; tz = pz - gz * 1.2; }
      else {
        // wrong side of the ball: loop around behind it
        const sx = -gz, sz = gx;
        const side = ((car.pos.x - px) * sx + (car.pos.z - pz) * sz) >= 0 ? 1 : -1;
        tx = px - gx * 8 + sx * side * 5; tz = pz - gz * 8 + sz * side * 5;
      }
    } else {
      tx = ownX + (ball.pos.x - ownX) * 0.35; tz = ball.pos.z * 0.4; stopNear = true;
    }
    tx = clamp(tx, -FX + 2, FX - 2); tz = clamp(tz, -FZ + 2, FZ - 2);
    const dx = tx - car.pos.x, dz = tz - car.pos.z, dist = Math.hypot(dx, dz);
    const diff = wrapAngle(Math.atan2(dx, dz) - car.yaw) + Math.sin(w.time * 1.3 + car.seed) * 0.1;
    let steer = clamp(diff * 2.5, -1, 1), throttle = 1;
    if (Math.abs(diff) > 2.2 && dist < 12) { throttle = -1; steer = -steer; }
    if (stopNear && dist < 4) { throttle = 0; steer = 0; }
    const hb = Math.hypot(ball.pos.x - car.pos.x, ball.pos.z - car.pos.z);
    return {
      throttle, steer,
      boost: attacker && Math.abs(diff) < 0.25 && dist > 12,
      jump: car.onGround && hb < 6 && ball.pos.y > 3.4 && ball.pos.y < 7.5 && Math.random() < 0.2,
    };
  }

  // ----- physics -----
  function stepCar(c, inp, dt) {
    const maxBase = c.human ? 27 : 23.5;
    let fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    c.boosting = inp.boost && c.boost > 0;
    if (c.boosting) c.boost = Math.max(0, c.boost - 28 * dt);
    else c.boost = Math.min(100, c.boost + 4 * dt);

    if (c.onGround) {
      let fs = c.vel.x * fx + c.vel.z * fz;
      let ls = c.vel.x * fz - c.vel.z * fx;
      if (inp.throttle) fs += inp.throttle * (Math.sign(fs) === -Math.sign(inp.throttle) ? 60 : 32) * dt;
      else fs *= Math.exp(-1.3 * dt);
      if (c.boosting) fs += 45 * dt;
      const max = c.boosting ? 44 : maxBase;
      if (fs > max) fs = Math.max(max, fs - 35 * dt);
      if (fs < -15) fs = -15;
      ls *= Math.exp(-7 * dt);
      c.yaw += inp.steer * 2.7 * clamp(fs / 9, -1, 1) * dt;
      fx = Math.sin(c.yaw); fz = Math.cos(c.yaw);
      c.vel.x = fx * fs + fz * ls; c.vel.z = fz * fs - fx * ls;
      if (inp.jump) { c.vel.y = 12.5; c.onGround = false; c.jumps = 1; events.push(['j', c.i, 1]); }
    } else {
      c.vel.y -= 32 * dt;
      c.yaw += inp.steer * 2.2 * dt;
      if (c.boosting) {
        c.vel.x += fx * 28 * dt; c.vel.z += fz * 28 * dt; c.vel.y += 9 * dt;
        const h = Math.hypot(c.vel.x, c.vel.z); if (h > 46) { c.vel.x *= 46 / h; c.vel.z *= 46 / h; }
      }
      if (inp.jump && c.jumps < 2) {
        c.jumps = 2; c.vel.y = 10.5; c.vel.x += fx * 7 * inp.throttle; c.vel.z += fz * 7 * inp.throttle;
        events.push(['j', c.i, 2]);
      }
    }
    c.pos.addScaledVector(c.vel, dt);
    if (c.pos.y <= 0) { c.pos.y = 0; c.vel.y = 0; c.onGround = true; c.jumps = 0; }
    if (c.pos.y > CEIL - 2) { c.pos.y = CEIL - 2; c.vel.y = Math.min(0, c.vel.y); }
    const R = 1.4;
    const inMouth = Math.abs(c.pos.z) < GW - R;
    const xLim = inMouth ? FX + GD - R : FX - R;
    if (Math.abs(c.pos.x) > xLim) { c.pos.x = Math.sign(c.pos.x) * xLim; c.vel.x *= -0.4; }
    const zLim = Math.abs(c.pos.x) > FX - R ? GW - R : FZ - R;
    if (Math.abs(c.pos.z) > zLim) { c.pos.z = Math.sign(c.pos.z) * zLim; c.vel.z *= -0.4; }

    for (const p of pads) {
      if (p.cool <= 0 && c.boost < 100 && c.pos.y < 1 && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 2.6) {
        c.boost = 100; p.cool = 6; events.push(['p', c.i]);
      }
    }
  }

  const n = new THREE.Vector3(), rel = new THREE.Vector3();
  function carBall(c) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
    const dx = ball.pos.x - c.pos.x, dy = ball.pos.y - (c.pos.y + 0.8), dz = ball.pos.z - c.pos.z;
    const lx = dx * fz - dz * fx, lz = dx * fx + dz * fz;
    const qx = lx - clamp(lx, -1.15, 1.15), qy = dy - clamp(dy, -0.8, 0.8), qz = lz - clamp(lz, -2.05, 2.05);
    let d = Math.hypot(qx, qy, qz);
    if (d >= BR) return;
    if (d < 0.001) { n.set(dx, dy + 0.5, dz).normalize(); d = 0; }
    else n.set((qx * fz + qz * fx) / d, qy / d, (-qx * fx + qz * fz) / d);
    ball.pos.addScaledVector(n, BR - d);
    rel.subVectors(ball.vel, c.vel);
    const vn = rel.dot(n);
    if (vn < 0) {
      ball.vel.addScaledVector(n, -1.75 * vn);
      ball.vel.y += 1.5;
      c.vel.multiplyScalar(0.96);
      if (vn < -6) events.push(['h', r1(-vn)]);
    }
  }

  function carCar(a, b) {
    n.subVectors(b.pos, a.pos);
    const d = n.length();
    if (d >= 3.2 || d < 0.001) return;
    n.multiplyScalar(1 / d);
    const push = (3.2 - d) / 2;
    a.pos.addScaledVector(n, -push); b.pos.addScaledVector(n, push);
    a.pos.y = Math.max(0, a.pos.y); b.pos.y = Math.max(0, b.pos.y);
    const vn = rel.subVectors(b.vel, a.vel).dot(n);
    if (vn < 0) { a.vel.addScaledVector(n, vn * 0.75); b.vel.addScaledVector(n, -vn * 0.75); if (vn < -10) events.push(['c']); }
  }

  function stepBall(dt) {
    const b = ball;
    b.vel.y -= 22 * dt;
    b.vel.multiplyScalar(Math.exp(-0.12 * dt));
    b.pos.addScaledVector(b.vel, dt);
    if (b.pos.y < BR) {
      b.pos.y = BR;
      if (b.vel.y < 0) b.vel.y = b.vel.y > -2 ? 0 : -b.vel.y * 0.68;
      const f = Math.exp(-0.5 * dt); b.vel.x *= f; b.vel.z *= f;
    }
    if (b.pos.y > CEIL - BR) { b.pos.y = CEIL - BR; b.vel.y = -Math.abs(b.vel.y) * 0.7; }
    const inMouth = Math.abs(b.pos.z) < GW - BR * 0.5 && b.pos.y < GH - BR * 0.5;
    if (Math.abs(b.pos.x) > FX - BR) {
      if (inMouth) {
        if (Math.abs(b.pos.x) > FX + BR * 0.5) return b.pos.x > 0 ? 0 : 1;   // scoring team
      } else { b.pos.x = Math.sign(b.pos.x) * (FX - BR); b.vel.x *= -0.75; }
    }
    const zLim = Math.abs(b.pos.x) > FX - BR * 0.5 ? GW - BR * 0.6 : FZ - BR;
    if (Math.abs(b.pos.z) > zLim) { b.pos.z = Math.sign(b.pos.z) * zLim; b.vel.z *= -0.75; }
    const sp = b.vel.length(); if (sp > 62) b.vel.multiplyScalar(62 / sp);
    return -1;
  }

  /**
   * Move the match on by dt seconds. inputs has one entry per car: what a
   * human driver is pressing ({ throttle, steer, boost, jump }), or null for
   * a car a robot should drive.
   */
  function step(dt, inputs) {
    w.time += dt; w.tick++;
    if (w.state === 'countdown') {
      w.stateT -= dt;
      if (w.stateT <= 0) w.state = 'play';
    } else if (w.state === 'play') {
      w.clock -= dt;
      if (w.clock <= 0) { w.clock = 0; w.state = 'over'; }
    } else if (w.state === 'goal') {
      w.stateT -= dt;
      if (w.stateT <= 0) kickoff();
    }

    // cars
    const live = w.state === 'play' || w.state === 'goal';
    cars.forEach((c, i) => {
      c.human = !!inputs[i];
      const inp = !live ? NO_INPUT : inputs[i] || aiInput(c);
      stepCar(c, inp, dt);
      c.lean += (inp.steer * clamp(c.vel.length() / 25, 0, 1) - c.lean) * Math.min(1, 8 * dt);
    });
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) carCar(cars[i], cars[j]);

    // ball (it waits in the air for kickoff, and is gone while a goal is celebrated)
    if (w.state === 'countdown') { ball.pos.set(0, BR + 4 + Math.sin(w.time * 3) * 0.3, 0); ball.vel.set(0, 0, 0); }
    else if (w.state !== 'goal') {
      const scorer = stepBall(dt);
      for (const c of cars) carBall(c);
      if (scorer >= 0 && w.state === 'play') {
        w.score[scorer]++;
        w.state = 'goal'; w.stateT = 3;
        events.push(['g', scorer, r1(ball.pos.x), r1(ball.pos.y), r1(ball.pos.z)]);
      }
    }
    for (const p of pads) if (p.cool > 0) p.cool -= dt;
  }

  reset();
  return { w, events, step, reset };
}
