// Levels you make yourself in the Level Maker.
//
// A level is just a list of clouds. The first cloud is where you start.
// Each cloud is { x, y, z, r, k, i, c }:
//   x, z  where it is        y  how high        r  how big
//   k     what kind: n = normal, mx = slides side to side, mz = slides
//         forward and back, my = goes up and down, f = flag, g = the nest
//   i     what sits on it: '' = nothing, p = pigeon pistol, b = bread crumb
//   c     how many crows live there

export const LIMITS = { clouds: 80, crows: 12, crowsPerCloud: 3, rMin: 2, rMax: 6, yMin: -6, yMax: 24, far: 400 };
export const KIND_NAMES = { n: 'normal', mx: 'moving', mz: 'moving', my: 'moving', f: 'checkpoint', g: 'goal' };
export const SLIDE = 2.2, LIFT = 1.4;   // how far moving clouds travel each way

const clampN = (v, a, b, d) => Number.isFinite(+v) ? Math.max(a, Math.min(b, +v)) : d;
const round1 = v => Math.round(v * 10) / 10;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// A fresh level: the start, one stepping cloud, and the nest.
export function newLevel(name = 'My level') {
  return {
    id: uid(), name, won: false,
    clouds: [
      { x: 0, y: 0, z: 0, r: 5, k: 'n', i: '', c: 0 },
      { x: 0, y: 0, z: 12, r: 3.2, k: 'n', i: '', c: 0 },
      { x: 0, y: 0, z: 25, r: 5, k: 'g', i: '', c: 0 },
    ],
  };
}

// Tidy up level data from anywhere (a save, a code a friend sent) so it can
// never break the game. Gives null if it is not a level at all.
export function cleanLevel(raw) {
  if (!raw || !Array.isArray(raw.clouds) || !raw.clouds.length) return null;
  let crows = 0, nest = false;
  const clouds = raw.clouds.slice(0, LIMITS.clouds).map((c, n) => {
    let k = KIND_NAMES[c.k] ? c.k : 'n', i = c.i === 'p' || c.i === 'b' ? c.i : '';
    if (n === 0 || (k === 'g' && nest)) k = 'n';   // the start is a plain cloud, and there is one nest
    if (k === 'g') { nest = true; i = ''; }
    const want = n === 0 ? 0 : clampN(c.c, 0, LIMITS.crowsPerCloud, 0) | 0;
    const count = Math.min(want, LIMITS.crows - crows);
    crows += count;
    return {
      x: round1(clampN(c.x, -LIMITS.far, LIMITS.far, 0)), y: round1(clampN(c.y, LIMITS.yMin, LIMITS.yMax, 0)),
      z: round1(clampN(c.z, -LIMITS.far, LIMITS.far, 0)), r: round1(clampN(c.r, LIMITS.rMin, LIMITS.rMax, 3)),
      k, i, c: count,
    };
  });
  return { id: typeof raw.id === 'string' ? raw.id : uid(), name: String(raw.name ?? 'A level').slice(0, 30) || 'A level', won: !!raw.won, clouds };
}

// ---------- level codes, for sharing ----------
// A level code is the level squashed into one line of letters, so it can be
// copied, sent to a friend, and pasted into their game.
const TAG = 'PIGEON1.';
export function encodeLevel(level) {
  const data = [level.name, level.clouds.map(c => [c.x, c.y, c.z, c.r, c.k, c.i, c.c])];
  return TAG + btoa(unescape(encodeURIComponent(JSON.stringify(data))));
}
export function decodeLevel(text) {
  try {
    const t = String(text).replace(/\s+/g, '');
    const at = t.indexOf(TAG);
    if (at < 0) return null;
    const [name, rows] = JSON.parse(decodeURIComponent(escape(atob(t.slice(at + TAG.length)))));
    return cleanLevel({ name, clouds: rows.map(([x, y, z, r, k, i, c]) => ({ x, y, z, r, k, i, c })) });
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

// Can the pigeon get from cloud a to cloud b? 'jump' = with a plain jump,
// 'fly' = only with the Wings upgrade, null = no way.
export function hop(a, b) {
  const slide = (a.k === 'mx' || a.k === 'mz' ? SLIDE : 0) + (b.k === 'mx' || b.k === 'mz' ? SLIDE : 0);
  const lift = (a.k === 'my' ? LIFT : 0) + (b.k === 'my' ? LIFT : 0);
  const gap = Math.hypot(b.x - a.x, b.z - a.z) - a.r - b.r - 0.4 - slide;   // edge to edge, at the best moment
  const up = b.y - a.y - lift;
  if (up <= 2.2) {
    const air = (JUMP_V + Math.sqrt(JUMP_V * JUMP_V - 2 * GRAVITY * Math.max(up, -30))) / GRAVITY;
    if (gap <= RUN * air * 0.8) return 'jump';   // 0.8 keeps it a comfy jump, not a pixel-perfect one
  }
  return gap <= 32 && up <= 20 ? 'fly' : null;
}

// For every cloud: 'jump' if you can reach it from the start with plain
// jumps, 'fly' if you need wings somewhere on the way, null if you can't.
export function reach(clouds) {
  const out = clouds.map(() => null);
  for (const mode of ['fly', 'jump']) {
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
