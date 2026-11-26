// Levels you make yourself in the Level Maker.
//
// A level is a list of clouds and a list of crows. The first cloud is where
// you start. Each cloud is { x, y, z, r, k, i }:
//   x, z  where it is        y  how high        r  how big
//   k     what kind: n = normal, mx = slides side to side, mz = slides
//         forward and back, my = goes up and down, v = vanishes when you
//         step on it, t = trampoline that bounces you high, s = speed
//         cloud that makes you zoom, f = flag, g = the nest
//   i     what sits on it: '' = nothing, p = pigeon pistol, b = bread crumb
// Each crow is { x, y, z }: the spot in the sky it flies around.
// A level can also say noFly: true, which switches the pigeon's wings off
// while you play it, for an extra challenge.
//
// A level you described to the Level Robot sits in the list while the robot
// builds it. Until it is ready it has pending: true (or failed: true if the
// robot could not do it) and prompt, the words you typed.

export const LIMITS = { clouds: 80, crows: 12, rMin: 2, rMax: 6, yMin: -6, yMax: 24, crowYMax: 34, far: 400 };
export const KIND_NAMES = { n: 'normal', mx: 'moving', mz: 'moving', my: 'moving', v: 'vanish', t: 'bounce', s: 'speed', f: 'checkpoint', g: 'goal' };
export const SLIDE = 2.2, LIFT = 1.4;   // how far moving clouds travel each way
export const CROW_UP = 4.5;              // how far above a cloud a new crow floats

const clampN = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d;
const round1 = v => Math.round(v * 10) / 10;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// A fresh level: the start, one stepping cloud, and the nest.
export function newLevel(name = 'My level') {
  return {
    id: uid(), name, won: false, noFly: false,
    clouds: [
      { x: 0, y: 0, z: 0, r: 5, k: 'n', i: '' },
      { x: 0, y: 0, z: 12, r: 3.2, k: 'n', i: '' },
      { x: 0, y: 0, z: 25, r: 5, k: 'g', i: '' },
    ],
    crows: [],
  };
}

// Tidy up level data from anywhere (a save, a code a friend sent) so it can
// never break the game. Gives null if it is not a level at all.
export function cleanLevel(raw) {
  if (!raw || !Array.isArray(raw.clouds) || !raw.clouds.length) return null;
  const crows = [];
  const addCrow = (x, y, z) => {
    if (crows.length < LIMITS.crows) crows.push({
      x: round1(clampN(x, -LIMITS.far, LIMITS.far, 0)), y: round1(clampN(y, LIMITS.yMin, LIMITS.crowYMax, CROW_UP)),
      z: round1(clampN(z, -LIMITS.far, LIMITS.far, 0)),
    });
  };
  if (Array.isArray(raw.crows)) for (const k of raw.crows) if (k) addCrow(k.x, k.y, k.z);
  let nest = false;
  const clouds = raw.clouds.slice(0, LIMITS.clouds).map((c, n) => {
    let k = KIND_NAMES[c.k] ? c.k : 'n', i = c.i === 'p' || c.i === 'b' ? c.i : '';
    if (n === 0 || (k === 'g' && nest)) k = 'n';   // the start is a plain cloud, and there is one nest
    if (k === 'g') { nest = true; i = ''; }
    const cloud = {
      x: round1(clampN(c.x, -LIMITS.far, LIMITS.far, 0)), y: round1(clampN(c.y, LIMITS.yMin, LIMITS.yMax, 0)),
      z: round1(clampN(c.z, -LIMITS.far, LIMITS.far, 0)), r: round1(clampN(c.r, LIMITS.rMin, LIMITS.rMax, 3)),
      k, i,
    };
    // Old levels only said how many crows lived on a cloud. Give each one its own spot.
    const old = n === 0 ? 0 : clampN(c.c, 0, 3, 0) | 0;
    for (let j = 0; j < old; j++) addCrow(cloud.x + Math.cos(j * 2.1 + n) * 1.6, cloud.y + 4 + j * 0.5, cloud.z + Math.sin(j * 2.1 + n) * 1.6);
    return cloud;
  });
  const level = { id: typeof raw.id === 'string' ? raw.id : uid(), name: String(raw.name ?? 'A level').slice(0, 30) || 'A level', won: !!raw.won, noFly: !!raw.noFly, clouds, crows };
  if (raw.robot) level.robot = true;                                  // the Level Robot built it
  if (typeof raw.prompt === 'string') level.prompt = raw.prompt.slice(0, 600);
  if (level.prompt && raw.pending) level.pending = true;
  if (level.prompt && raw.failed) level.failed = true;
  return level;
}

// A level that the Level Robot is still building: just a start cloud for now.
export function pendingLevel(prompt, noFly) {
  const words = prompt.trim().replace(/\s+/g, ' ');
  return {
    id: uid(), name: words.length > 30 ? words.slice(0, 29) + '…' : words, won: false, noFly: !!noFly,
    clouds: [{ x: 0, y: 0, z: 0, r: 5, k: 'n', i: '' }], crows: [],
    prompt: words.slice(0, 600), pending: true,
  };
}

// Turn what the Level Robot answered into a level that can really be won.
// The robot is good at ideas but sometimes leaves a gap too wide, so any gap
// on the way to the nest gets a stepping cloud dropped into the middle of it.
export function robotLevel(raw, noFly) {
  const level = cleanLevel({ ...raw, id: undefined, won: false, noFly: !!noFly || !!raw?.noFly, pending: false, failed: false });
  if (!level) return null;
  const cs = level.clouds;
  if (cs.length < 2) return null;
  let nest = cs.findIndex(c => c.k === 'g');
  if (nest < 0) {                       // no nest: the cloud furthest from the start becomes it
    nest = cs.reduce((best, c, i) => Math.hypot(c.x - cs[0].x, c.z - cs[0].z) > Math.hypot(cs[best].x - cs[0].x, cs[best].z - cs[0].z) ? i : best, 1);
    cs[nest].k = 'g'; cs[nest].i = '';
  }
  cs[nest].r = Math.max(cs[nest].r, 4.5);
  const wings = !!raw.wings && !level.noFly;   // a level made for flying may have gaps you can't jump
  const ok = h => h === 'jump' || (wings && h === 'fly');
  while (cs.length < LIMITS.clouds) {
    const how = reach(cs);
    if (ok(how[nest])) break;
    // the smallest gap between a cloud you can get to and one you can't
    let best = null;
    for (let a = 0; a < cs.length; a++) {
      if (!ok(how[a]) || cs[a].k === 'v') continue;
      for (let b = 1; b < cs.length; b++) {
        if (ok(how[b])) continue;
        const d = Math.hypot(cs[b].x - cs[a].x, cs[b].z - cs[a].z) - cs[a].r - cs[b].r + Math.max(0, cs[b].y - cs[a].y) * 2;
        if (!best || d < best.d) best = { a: cs[a], b: cs[b], d };
      }
    }
    if (!best) break;
    const { a, b } = best;
    cs.push({ x: round1((a.x + b.x) / 2), y: round1((a.y + b.y) / 2), z: round1((a.z + b.z) / 2), r: 2.6, k: 'n', i: '' });
  }
  level.robot = true;
  return level;
}

// ---------- level codes, for sharing ----------
// A level code is the level squashed into one line of letters, so it can be
// copied, sent to a friend, and pasted into their game.
const TAG = 'PIGEON1.';
export function encodeLevel(level) {
  const data = [level.name, level.clouds.map(c => [c.x, c.y, c.z, c.r, c.k, c.i]), level.crows.map(k => [k.x, k.y, k.z]), { noFly: level.noFly ? 1 : 0 }];
  return TAG + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
export function decodeLevel(text) {
  try {
    const t = String(text).replace(/\s+/g, '');
    const at = t.indexOf(TAG);
    if (at < 0) return null;
    const [name, rows, birds, extra] = JSON.parse(decodeURIComponent(escape(atob(t.slice(at + TAG.length)))));
    return cleanLevel({
      name, noFly: !!extra?.noFly, clouds: rows.map(([x, y, z, r, k, i, c]) => ({ x, y, z, r, k, i, c })),
      crows: Array.isArray(birds) ? birds.map(([x, y, z]) => ({ x, y, z })) : [],
    });
  } catch { return null; }
}

// ---------- saving ----------
const KEY = 'pigeonparkour.levels';
export function loadLevels() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]').map(cleanLevel).filter(Boolean); } catch { return []; }
}
export function saveLevels(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* fine */ }
}

// ---------- can you get there? ----------
// The same numbers the game uses for jumping (see the top of game.js).
const GRAVITY = 28, JUMP_V = 11.5, RUN = 8;
export const ZOOM_X = 2;      // how many times faster a speed cloud makes you
export const BOUNCE_V = 20;   // how hard a trampoline cloud throws you up (a jump is 11.5)

// Can the pigeon get from cloud a to cloud b? 'jump' = with a plain jump,
// 'fly' = only with the Wings upgrade, null = no way.
export function hop(a, b) {
  const slide = (a.k === 'mx' || a.k === 'mz' ? SLIDE : 0) + (b.k === 'mx' || b.k === 'mz' ? SLIDE : 0);
  const lift = (a.k === 'my' ? LIFT : 0) + (b.k === 'my' ? LIFT : 0);
  const gap = Math.hypot(b.x - a.x, b.z - a.z) - a.r - b.r - 0.4 - slide;   // edge to edge, at the best moment
  const up = b.y - a.y - lift;
  const v = a.k === 't' ? BOUNCE_V : JUMP_V;   // a trampoline throws you higher and further
  // A vanishing cloud drops you the moment you touch it, so you can't jump off it.
  if (a.k !== 'v' && up <= v * v / (2 * GRAVITY) - (a.k === 't' ? 0.6 : 0.16)) {
    const air = (v + Math.sqrt(v * v - 2 * GRAVITY * Math.max(up, -30))) / GRAVITY;
    if (gap <= RUN * (a.k === 's' ? ZOOM_X : 1) * air * 0.8) return 'jump';   // 0.8 keeps it a comfy jump, not a pixel-perfect one
  }
  return gap <= 32 && up <= 20 ? 'fly' : null;
}

// For every cloud: 'jump' if you can reach it from the start with plain
// jumps, 'fly' if you need wings somewhere on the way, null if you can't.
// With noFly (a level with flying switched off) wings are no help at all.
export function reach(clouds, noFly = false) {
  const out = clouds.map(() => null);
  for (const mode of noFly ? ['jump'] : ['fly', 'jump']) {
    const seen = new Set([0]), todo = [0];
    while (todo.length) {
      const a = todo.pop();
      for (let b = 0; b < clouds.length; b++) {
        if (seen.has(b)) continue;
        const h = hop(clouds[a], clouds[b]);
        if (h === 'jump' || (mode === 'fly' && h === 'fly')) { seen.add(b); todo.push(b); }
      }
    }
    for (const i of seen) out[i] = mode;
  }
  return out;
}
