// Walk to a spot you clicked (right mouse button) or tapped (touch screens).
// The land is cut into little squares. A square is blocked if you would bump into a wall, a fence, a tree
// trunk or the canal standing on it. The way there goes from square to square round everything, through
// doors, and is then straightened out so you walk in long smooth lines. If the spot cannot be reached
// (inside a wall, across the canal with no bridge near, behind a locked gate), you walk to the nearest
// spot you can reach instead.
import { WORLD } from './kit.js';

const CELL = 0.25;                 // how big one square is, in metres
const R = 0.36;                    // how fat you are, plus a hair to spare
const NX = Math.ceil((WORLD.x2 - WORLD.x1) / CELL), NZ = Math.ceil((WORLD.z2 - WORLD.z1) / CELL), N = NX * NZ;
const cx = i => WORLD.x1 + (i + 0.5) * CELL, cz = j => WORLD.z1 + (j + 0.5) * CELL;
const ci = x => Math.max(0, Math.min(NX - 1, Math.floor((x - WORLD.x1) / CELL)));
const cj = z => Math.max(0, Math.min(NZ - 1, Math.floor((z - WORLD.z1) / CELL)));

// avoid: { 0: [[x, z, r], …], 1: […] } places on each floor the way must not cross (the stairs).
export function makeWalker(W, avoid = {}) {
  const grids = {};
  function grid(level) {
    if (grids[level]) return grids[level];
    const block = new Uint8Array(N);
    const fillBox = (x1, z1, x2, z2) => {
      for (let j = cj(z1 - R); j <= cj(z2 + R); j++) for (let i = ci(x1 - R); i <= ci(x2 + R); i++) {
        const x = cx(i), z = cz(j), dx = x - Math.max(x1, Math.min(x, x2)), dz = z - Math.max(z1, Math.min(z, z2));
        if (dx * dx + dz * dz < R * R) block[j * NX + i] = 1;
      }
    };
    const fillRound = (x0, z0, r) => {
      const m = r + R;
      for (let j = cj(z0 - m); j <= cj(z0 + m); j++) for (let i = ci(x0 - m); i <= ci(x0 + m); i++) if ((cx(i) - x0) ** 2 + (cz(j) - z0) ** 2 < m * m) block[j * NX + i] = 1;
    };
    for (const [x1, z1, x2, z2, lv] of W.colliders) if (lv === undefined || lv === level) fillBox(x1, z1, x2, z2);
    if (!level) for (const [x, z, r] of W.rounds) fillRound(x, z, r);
    for (const [x, z, r] of avoid[level] ?? []) fillRound(x, z, r);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) if (cx(i) < WORLD.x1 + 0.5 + R || cx(i) > WORLD.x2 - 0.5 - R || cz(j) < WORLD.z1 + 0.5 + R || cz(j) > WORLD.z2 - 0.5 - R) block[j * NX + i] = 1;
    // Which squares join up with which: every patch of land you can walk around in gets its own number.
    const part = new Int32Array(N), stack = new Int32Array(N);
    let n = 0;
    for (let s = 0; s < N; s++) {
      if (block[s] || part[s]) continue;
      n++; let top = 0; stack[top++] = s; part[s] = n;
      while (top) {
        const c = stack[--top], i = c % NX;
        for (const d of [i > 0 ? c - 1 : -1, i < NX - 1 ? c + 1 : -1, c - NX, c + NX]) if (d >= 0 && d < N && !block[d] && !part[d]) { part[d] = n; stack[top++] = d; }
      }
    }
    return (grids[level] = { block, part });
  }
  // the nearest open square that belongs to patch `want` (or to any patch, if want is 0)
  function nearest(G, i0, j0, want, maxR = 400) {
    let best = -1, bd = Infinity;
    for (let r = 0; r <= maxR; r++) {
      if (best >= 0 && r * r > bd * 2.1) break;
      for (let j = j0 - r; j <= j0 + r; j++) {
        if (j < 0 || j >= NZ) continue;
        const edge = j === j0 - r || j === j0 + r;
        for (let i = i0 - r; i <= i0 + r; i += edge ? 1 : 2 * r || 1) {
          if (i < 0 || i >= NX) continue;
          const c = j * NX + i;
          if (G.block[c] || (want && G.part[c] !== want)) continue;
          const d = (i - i0) ** 2 + (j - j0) ** 2;
          if (d < bd) { bd = d; best = c; }
        }
      }
    }
    return best;
  }
  // can you walk in a straight line from a to b without touching anything?
  function clear(G, ax, az, bx, bz) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.4));
    for (let k = 0; k <= n; k++) { const t = k / (n || 1); if (G.block[cj(az + (bz - az) * t) * NX + ci(ax + (bx - ax) * t)]) return false; }
    return true;
  }
  // the search itself: A*, from square to square, eight ways round, never cutting a corner
  const g = new Float32Array(N), from = new Int32Array(N), seen = new Uint32Array(N), shut = new Uint32Array(N);
  let stamp = 0;
  function search(G, s, t) {
    stamp++;
    const ti = t % NX, tj = (t / NX) | 0, h = c => { const dx = Math.abs(c % NX - ti), dz = Math.abs(((c / NX) | 0) - tj); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
    const heap = [], push = (c, f) => { heap.push([f, c]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top[1]; };
    g[s] = 0; seen[s] = stamp; from[s] = -1; push(s, h(s));
    while (heap.length) {
      const c = pop();
      if (shut[c] === stamp) continue;
      shut[c] = stamp;
      if (c === t) break;
      const i = c % NX;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        if ((di < 0 && i === 0) || (di > 0 && i === NX - 1)) continue;
        const d = c + dj * NX + di;
        if (d < 0 || d >= N || G.block[d]) continue;
        if (di && dj && (G.block[c + di] || G.block[c + dj * NX])) continue;
        const ng = g[c] + (di && dj ? 1.4142 : 1);
        if (seen[d] === stamp && ng >= g[d]) continue;
        seen[d] = stamp; g[d] = ng; from[d] = c; push(d, ng + h(d));
      }
    }
    if (shut[t] !== stamp) return null;
    const cells = []; for (let c = t; c !== -1; c = from[c]) cells.push(c);
    return cells.reverse();
  }
  return {
    // Returns the way from where you stand to (tx, tz), as a list of [x, z] points to walk to one after the
    // other, ending at the spot itself or the nearest one you can reach. null if you are already there.
    plan(level, sx, sz, tx, tz) {
      const G = grid(level);
      let s = cj(sz) * NX + ci(sx);
      if (G.block[s]) s = nearest(G, ci(sx), cj(sz), 0, 8);      // pressed right up against a wall
      if (s < 0) return null;
      let t = cj(tz) * NX + ci(tx), exact = true;
      if (G.block[t] || G.part[t] !== G.part[s]) { t = nearest(G, ci(tx), cj(tz), G.part[s]); exact = false; }
      if (t < 0) return null;
      const end = exact ? [tx, tz] : [cx(t % NX), cz((t / NX) | 0)];
      if (Math.hypot(end[0] - sx, end[1] - sz) < 0.3) return null;
      const cells = search(G, s, t); if (!cells) return null;
      const pts = cells.map(c => [cx(c % NX), cz((c / NX) | 0)]); pts[pts.length - 1] = end;
      // pull the string tight: skip every point you can see past
      const out = []; let at = [sx, sz], m = 0;
      while (m < pts.length - 1) {
        let far = m + 1;
        while (far < pts.length - 1 && clear(G, at[0], at[1], pts[far + 1][0], pts[far + 1][1])) far++;
        out.push(pts[far]); at = pts[far]; m = far;
      }
      if (!out.length) out.push(end);
      return { pts: out, end, exact };
    },
    grid,
  };
}
