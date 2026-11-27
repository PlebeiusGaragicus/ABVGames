// The hands-on part of every job. Each little game looks and plays like the real task,
// and every one of them can go wrong: spilled water, cracked eggs, bent nails...
import { keys, wasPressed, clamp, rand, sfx, noise } from './common.js';

const CW = 560, CH = 300, TAU = Math.PI * 2;
let cv, g, active = null, mouseDown = false, clicked = false, mdx = 0;
const cur = { x: CW / 2, y: CH / 2 };

export function initMini(canvas) {
  cv = canvas; cv.width = CW * 2; cv.height = CH * 2; g = cv.getContext('2d'); g.scale(2, 2);
  // The mouse, or a finger: the first finger on the screen moves your hand, and any tap is a hit.
  const lastX = new Map();
  const aim = e => {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * CW, y = (e.clientY - r.top) / r.height * CH;
    if (x > -60 && x < CW + 60 && y > -60 && y < CH + 60) { cur.x = clamp(x, 0, CW); cur.y = clamp(y, 0, CH); }
  };
  addEventListener('pointermove', e => {
    if (!active) return;
    const lx = lastX.get(e.pointerId); lastX.set(e.pointerId, e.clientX);
    mdx += e.pointerType === 'mouse' ? Math.abs(e.movementX || 0) : lx === undefined ? 0 : Math.abs(e.clientX - lx);
    if (e.isPrimary) aim(e);
  });
  addEventListener('pointerdown', e => {
    lastX.set(e.pointerId, e.clientX);
    if (!active) return;
    if (e.pointerType !== 'mouse' && e.isPrimary) aim(e);      // a finger jumps straight to where it lands
    mouseDown = true; clicked = true;
  });
  const up = e => { lastX.delete(e.pointerId); if (e.isPrimary || e.pointerType === 'mouse') mouseDown = false; };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);
}
export const miniActive = () => !!active;
export function stopMini() { active = null; }
export function autoResult(type, cfg) { return GAMES[type].auto(cfg); }
// fx(kind) is called on every hit so the 3D cobbler can swing along.
export function startMini(type, cfg, fx) {
  const def = GAMES[type];
  active = { def, cfg, t: 0, end: null, endT: 0, pops: [], fx: fx ?? (() => {}) };
  cur.x = def.start?.[0] ?? CW / 2; cur.y = def.start?.[1] ?? CH / 2; mouseDown = clicked = false; mdx = 0;
  active.st = def.init(cfg);
}
// Runs one frame. Returns the result once the game is over, otherwise null.
export function updateMini(dt) {
  const a = active; if (!a) return null;
  a.t += dt;
  const kx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
  const ky = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  cur.x = clamp(cur.x + kx * 250 * dt, 0, CW); cur.y = clamp(cur.y + ky * 250 * dt, 0, CH);
  const inp = { x: cur.x, y: cur.y, hit: clicked || wasPressed('Space', 'KeyE', 'Enter'), hold: mouseDown || keys.has('Space'), mdx, dt, t: a.t };
  clicked = false; mdx = 0;
  if (!a.end) { const r = a.def.update(a.st, inp, a); if (r) { a.end = r; a.endT = 1.3; } }
  else if ((a.endT -= dt) <= 0) { active = null; return a.end; }
  g.clearRect(0, 0, CW, CH);
  g.save(); a.def.draw(a.st, inp, a); g.restore();
  for (const p of a.pops) { p.life -= dt; p.y -= 26 * dt; text(p.text, p.x, p.y, 20, p.color, Math.min(1, p.life * 2)); }
  a.pops = a.pops.filter(p => p.life > 0);
  if (a.end) { g.fillStyle = '#f3e3bfdd'; rr(60, 112, CW - 120, 76, 14); g.fill(); g.strokeStyle = '#7a5230'; g.lineWidth = 3; g.stroke(); text(a.end.msg, CW / 2, 150, a.end.msg.length > 34 ? 19 : 24, a.end.q >= 0.5 ? '#2f6b33' : '#a0322a'); }
  return null;
}

// ---------- drawing helpers ----------
const GOOD = '#2f7d3a', BAD = '#c0392b', GOLD = '#b8860b';
function text(s, x, y, size, color, alpha = 1) {
  g.save(); g.globalAlpha = alpha; g.font = `900 ${size}px "Baloo 2", "Nunito", system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 4; g.strokeStyle = '#fff8e6'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y); g.restore();
}
function rr(x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const oval = (x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); g.fill(); };
const line = (x1, y1, x2, y2, c, w = 2) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
function wood(c1 = '#b88a52', c2 = '#a87a45') { rect(0, 0, CW, CH, c1); g.fillStyle = c2; for (let y = 0; y < CH; y += 50) g.fillRect(0, y, CW, 3); for (let i = 0; i < 9; i++) g.fillRect((i * 137) % CW, (i * 50) % CH, 3, 50); }
function emoji(s, x, y, size = 30, rot = 0) { g.save(); g.translate(x, y); g.rotate(rot); g.font = `${size}px serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore(); }
function hand(x, y, s = 1) {
  g.save(); g.translate(x, y); g.scale(s, s);
  oval(0, 26, 11, 22, '#4f7a4a'); oval(0, 0, 15, 17, '#ffcf9e');
  for (let i = -1.5; i <= 1.5; i++) oval(i * 7.5, -15, 3.6, 8, '#ffcf9e'); oval(-17, 2, 4, 8, '#ffcf9e', 0.8);
  g.restore();
}
// A vertical gauge on the right. v is 0..1; bands are [lo, hi, color].
function gauge(v, bands, label, x = 508) {
  const y0 = 262, h = 216;
  rect(x - 3, y0 - h - 3, 36, h + 6, '#3b2716'); rect(x, y0 - h, 30, h, '#8a6a45');
  for (const [lo, hi, c] of bands) rect(x, y0 - hi * h, 30, (hi - lo) * h, c);
  rect(x - 6, y0 - clamp(v, 0, 1) * h - 3, 42, 6, '#fff'); g.strokeStyle = '#3b2716'; g.lineWidth = 2; g.strokeRect(x - 6, y0 - clamp(v, 0, 1) * h - 3, 42, 6);
  text(label, x + 15, 280, 13, '#3b2716');
}
const pop = (a, s, color, x = CW / 2, y = 60) => a.pops.push({ text: s, color, x: clamp(x, 90, CW - 90), y: clamp(y, 30, CH - 20), life: 1.1 });
// Your hands are never quite steady, and they shake more when you are tired or hungry.
const wob = (t, amp, seed = 0) => [amp * (Math.sin(t * 2.3 + seed) * 0.6 + Math.sin(t * 3.9 + seed * 2) * 0.4), amp * (Math.cos(t * 1.9 + seed) * 0.6 + Math.sin(t * 4.3 + seed) * 0.4)];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (A, B, t) => A.map((v, i) => Math.round(v + (B[i] - v) * clamp(t, 0, 1)));
const avg = arr => arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);

const GAMES = {
  // ---- aim and strike: hammering nails, or splitting logs with the axe ----
  strike: {
    init(c) {
      const log = c.art === 'log';
      const spots = log ? null : Array.from({ length: c.n }, (_, k) => {
        if (c.art === 'iron') return { x: 140 + k * 220 / Math.max(1, c.n - 1), y: 150 + (k % 2 ? 13 : -13), r: 15 };
        if (c.art === 'hoof') { const a = Math.PI * (0.95 + 1.1 * k / Math.max(1, c.n - 1)); return { x: 250 + Math.cos(a) * 96, y: 172 + Math.sin(a) * 84, r: 14 }; }
        const a = k / c.n * TAU + 0.4; return { x: 250 + Math.cos(a) * 128, y: 150 + Math.sin(a) * 50, r: 14 };
      });
      return { log, i: 0, spots, tg: log ? newLog() : spots[0], p: 0, dir: 1, res: [], lock: 0.5, flash: 0, bent: 0, ouch: 0, marks: [] };
    },
    auto: c => ({ q: 0.8, scores: Array(c.n).fill(0.8), bent: 0, ouch: 0, msg: '' }),
    update(s, i, a) {
      const c = a.cfg;
      s.p += s.dir * c.speed * i.dt; if (s.p > 1) { s.p = 1; s.dir = -1; } if (s.p < 0) { s.p = 0; s.dir = 1; }
      const [wx, wy] = wob(i.t, c.wob * c.clumsy); s.ax = i.x + wx; s.ay = i.y + wy;
      s.lock -= i.dt; s.flash -= i.dt;
      if (s.i >= c.n) return s.lock <= 0 ? { q: avg(s.res), scores: s.res, bent: s.bent, ouch: s.ouch, msg: s.log ? (avg(s.res) > 0.7 ? 'A fine stack of firewood!' : avg(s.res) > 0.2 ? 'Some of it is firewood…' : 'Not one log split!') : (s.bent ? (c.art === 'iron' ? `${s.bent} ugly dent${s.bent > 1 ? 's' : ''}!` : `${s.bent} bent nail${s.bent > 1 ? 's' : ''}!`) : END[c.art][avg(s.res) > 0.8 ? 0 : avg(s.res) > 0.45 ? 1 : 2]) } : null;
      if (!i.hit || s.lock > 0) return null;
      const t = s.tg, d = Math.hypot(s.ax - t.x, s.ay - t.y), [lo, hi] = c.band, sweet = s.p >= c.sweet[0] && s.p <= c.sweet[1];
      let sc = 0, msg, good = false;
      if (s.log) {
        if (d <= t.r) { if (s.p >= lo) { sc = sweet ? 1 : 0.75; msg = sweet ? 'CRACK! Split clean!' : 'Split!'; good = true; t.split = true; } else { sc = 0.3; msg = 'Too soft. The axe is stuck!'; } }
        else if (d <= t.R) { sc = s.p >= lo ? 0.4 : 0.15; msg = 'A glancing blow. Just a chip!'; }
        else { msg = 'You hit the block!'; }
        noise(0.12, 0.14, good ? 700 : 400); sfx(good ? 150 : 90, 0.12, 'triangle', 0.1, -60);
      } else {
        if (d <= t.r) {
          if (s.p > hi) { msg = c.art === 'iron' ? 'Too hard! You dented it!' : 'Too hard! The nail bent!'; s.bent++; t.state = 'bent'; }
          else if (s.p < lo) { sc = 0.35; msg = c.art === 'iron' ? 'Too soft. Hit harder!' : 'Too soft. It is loose.'; t.state = 'loose'; }
          else { sc = sweet ? 1 : 0.7; msg = sweet ? 'Perfect!' : 'Good!'; good = true; t.state = 'in'; }
        } else if (d < t.r * 3.2) { msg = 'OUCH! Your thumb!'; s.ouch++; t.state = 'miss'; }
        else { msg = c.art === 'iron' ? 'CLANG! You hit the anvil.' : c.art === 'hoof' ? 'Missed! The horse snorts.' : 'Missed! A dent in the sole.'; t.state = 'miss'; s.marks.push([s.ax, s.ay]); }
        sfx(good ? 240 : 120, 0.09, 'square', 0.09, -80); noise(0.06, 0.1, 3000);
      }
      pop(a, msg, good ? (sc === 1 ? GOLD : GOOD) : BAD, s.ax, s.ay - 30); a.fx(good);
      s.res.push(sc); s.flash = 0.18; s.i++; s.lock = s.i >= c.n ? 0.7 : 0.4;
      if (s.i < c.n) s.tg = s.log ? newLog() : s.spots[s.i];
      return null;
    },
    draw(s, i, a) {
      const c = a.cfg;
      if (s.log) {
        rect(0, 0, CW, CH, '#7d9a55'); disc(250, 150, 132, '#6b5236'); disc(250, 150, 124, '#8a6a45');
        for (let r = 100; r > 10; r -= 22) { g.strokeStyle = '#7a5c3a'; g.lineWidth = 2; g.beginPath(); g.arc(250, 150, r, 0, TAU); g.stroke(); }
        const t = s.tg;
        if (s.i < c.n || s.lock > 0.2) {
          disc(t.x + 4, t.y + 5, t.R, '#0003'); disc(t.x, t.y, t.R, '#6b4426'); disc(t.x, t.y, t.R - 6, '#d9b77c');
          for (let r = t.R - 14; r > 6; r -= 9) { g.strokeStyle = '#b08a52'; g.lineWidth = 1.5; g.beginPath(); g.arc(t.x, t.y, r, 0, TAU); g.stroke(); }
          g.strokeStyle = '#fff8'; g.lineWidth = 3; g.setLineDash([5, 5]); g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.stroke(); g.setLineDash([]);
          if (t.split) line(t.x - t.R, t.y - 8, t.x + t.R, t.y + 8, '#3b2716', 7);
        }
        text(`Log ${Math.min(s.i + 1, c.n)} of ${c.n}`, 70, 24, 16, '#3b2716');
        g.save(); g.translate(s.ax, s.ay); g.rotate(0.15);    // the axe
        rect(-4, 0, 8, 150, '#8a5a33'); g.fillStyle = s.flash > 0 ? '#fff' : '#cfd3d8'; g.beginPath(); g.moveTo(-26, -5); g.lineTo(26, -5); g.lineTo(18, 14); g.lineTo(-18, 14); g.closePath(); g.fill(); rect(-26, -7, 52, 4, '#8a8f96');
        g.restore();
        gauge(s.p, [[c.band[0], 1, '#63c15a'], [c.sweet[0], c.sweet[1], '#f2e04e']], 'POWER');
      } else {
        if (c.art === 'iron') {           // a glowing bar on the anvil
          rect(0, 0, CW, CH, '#3a332e'); g.fillStyle = '#55585e'; rr(70, 84, 380, 150, 18); g.fill(); g.fillStyle = '#6a6e76'; rr(80, 92, 360, 120, 14); g.fill();
          g.fillStyle = '#ff7a1a55'; rr(96, 112, 310, 76, 30); g.fill(); g.fillStyle = '#ff9a3a'; rr(108, 124, 286, 52, 22); g.fill(); g.fillStyle = '#ffd27a'; rr(124, 136, 254, 28, 14); g.fill();
        } else if (c.art === 'hoof') {    // a hoof, held up, with the new shoe on it
          rect(0, 0, CW, CH, '#b89a5a'); g.fillStyle = '#a88a4c'; for (let k = 0; k < 40; k++) g.fillRect((k * 97) % CW, (k * 53) % CH, 20, 2);
          oval(250, 160, 136, 122, '#3a2a1c'); oval(250, 164, 122, 108, '#6b5a48'); oval(250, 190, 44, 60, '#57483a');
          g.strokeStyle = '#8a8f96'; g.lineWidth = 30; g.lineCap = 'butt'; g.beginPath(); g.ellipse(250, 172, 96, 84, 0, Math.PI * 0.88, Math.PI * 2.12); g.stroke();
          g.strokeStyle = '#b8bcc2'; g.lineWidth = 4; g.beginPath(); g.ellipse(250, 172, 108, 96, 0, Math.PI * 0.88, Math.PI * 2.12); g.stroke();
        } else {
          wood();
          g.fillStyle = '#3b271633'; g.beginPath(); g.ellipse(256, 158, 166, 76, 0, 0, TAU); g.fill();
          g.fillStyle = '#5e3d22'; g.beginPath(); g.ellipse(250, 150, 166, 76, 0, 0, TAU); g.fill();
          g.fillStyle = '#8a5a2b'; g.beginPath(); g.ellipse(250, 150, 154, 66, 0, 0, TAU); g.fill();
          g.fillStyle = '#7a4e26'; g.beginPath(); g.ellipse(160, 150, 46, 50, 0, 0, TAU); g.fill();   // the heel
        }
        for (const [x, y] of s.marks) { disc(x, y, 9, '#3b271655'); }
        s.spots.forEach((t, k) => {
          if (c.art === 'iron') disc(t.x, t.y, t.state === 'in' ? 12 : 8, t.state === 'in' ? '#fff3c8' : t.state === 'bent' ? '#7a2a1a' : t.state ? '#b0602a' : '#ff8a2a');
          else if (t.state === 'in') { disc(t.x, t.y, 6, '#cfd3d8'); disc(t.x - 1, t.y - 1, 3, '#f4f4f4'); }
          else if (t.state === 'loose') { disc(t.x, t.y, 7, '#8a8f96'); disc(t.x + 2, t.y + 2, 3, '#55585e'); }
          else if (t.state === 'bent') { line(t.x - 8, t.y + 6, t.x + 2, t.y - 2, '#8a8f96', 4); line(t.x + 2, t.y - 2, t.x + 9, t.y + 3, BAD, 4); }
          else if (t.state === 'miss') disc(t.x, t.y, 3, '#3b2716');
          else { disc(t.x, t.y, 4, '#3b2716'); disc(t.x, t.y, 2.4, '#cfd3d8'); }
          if (k === s.i) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.arc(t.x, t.y, t.r + 3 + Math.sin(i.t * 8) * 2, 0, TAU); g.stroke(); }
        });
        g.save(); g.translate(s.ax, s.ay);                   // the hammer
        g.rotate(0.6); rect(-5, 0, 10, 130, '#8a5a33'); g.rotate(-0.6);
        disc(0, 0, 17, s.flash > 0 ? '#ffffff' : '#55585eee'); disc(0, 0, 11, '#8a8f96'); line(-5, 0, 5, 0, '#fff', 1.5); line(0, -5, 0, 5, '#fff', 1.5);
        g.restore();
        gauge(s.p, [[c.band[1], 1, '#d0342c'], [c.band[0], c.band[1], '#63c15a'], [c.sweet[0], c.sweet[1], '#f2e04e']], 'POWER');
      }
    },
  },

  // ---- winding the bucket up the well ----
  crank: {
    init: () => ({ y: 0, th: 0.06, om: 0, water: 4, cr: 0, shake: 0, drops: [] }),
    auto: () => ({ q: 1, water: 4, msg: '' }),
    update(s, i, a) {
      const L = 232 - s.y * 190, w = 4 * Math.sqrt(120 / L);
      if (i.hold) { s.y += 0.2 * i.dt; s.cr += i.dt * 8; s.om += Math.sign(s.om || 1) * 0.85 * a.cfg.clumsy * i.dt; if (((s.cr / 2) | 0) !== (((s.cr - i.dt * 8) / 2) | 0)) sfx(rand(300, 340), 0.1, 'sawtooth', 0.02, 60); }
      else { s.y = Math.max(0, s.y - 0.025 * i.dt); s.om -= s.om * 2.6 * i.dt; }
      s.om -= w * w * s.th * i.dt; s.th += s.om * i.dt; s.shake -= i.dt;
      const off = Math.sin(s.th) * L;
      if (Math.abs(off) > 78) {
        s.th = Math.asin(Math.sign(off) * 76 / L); s.om *= -0.45; s.water--; s.shake = 0.3;
        noise(0.3, 0.12, 900); sfx(140, 0.1, 'triangle', 0.08, -40); pop(a, 'SPLASH! It hit the wall!', BAD, 280, 60); a.fx(false);
        for (let k = 0; k < 8; k++) s.drops.push({ x: 280 + off, y: 36 + L, vx: rand(-80, 80), vy: rand(-140, -20), life: 0.7 });
      }
      for (const d of s.drops) { d.life -= i.dt; d.vy += 500 * i.dt; d.x += d.vx * i.dt; d.y += d.vy * i.dt; }
      s.drops = s.drops.filter(d => d.life > 0);
      if (s.water <= 0) return { q: 0, water: 0, msg: 'You spilled every drop!' };
      if (s.y >= 1) return { q: s.water / 4, water: s.water, msg: s.water === 4 ? 'A full bucket!' : `You spilled some. ${s.water} of 4 left.` };
      return null;
    },
    draw(s, i) {
      const L = 232 - s.y * 190, sx = s.shake > 0 ? rand(-3, 3) : 0;
      rect(0, 0, CW, CH, '#9ed0f0'); rect(0, 30, CW, CH, '#6a9a4a'); rect(170, 30, 220, 270, '#1c2a33');
      for (const x of [140, 380]) { rect(x, 30, 40, 270, '#a8523a'); g.fillStyle = '#cfc2ab'; for (let y = 30; y < 300; y += 18) { g.fillRect(x, y, 40, 2); g.fillRect(x + ((y / 18) % 2 ? 12 : 28), y, 2, 18); } }
      rect(180, 274, 200, 26, '#2a5f8a'); g.fillStyle = '#4a86b0'; for (let k = 0; k < 5; k++) g.fillRect(190 + k * 40 + Math.sin(i.t * 2 + k) * 6, 280 + (k % 2) * 8, 22, 2);
      rect(120, 12, 20, 60, '#5e3d22'); rect(420, 12, 20, 60, '#5e3d22'); rect(130, 26, 300, 14, '#8a5a33');   // the windlass
      const ca = s.cr; line(440, 33, 462, 33, '#55585e', 5); line(462, 33, 462 + Math.cos(ca) * 4, 33 + Math.sin(ca) * 22, '#55585e', 5); disc(462 + Math.cos(ca) * 4, 33 + Math.sin(ca) * 22, 6, '#3b2716');
      const bx = 280 + Math.sin(s.th) * L + sx, by = 36 + Math.cos(s.th) * L;
      line(280, 36, bx, by - 20, '#d9c9a0', 3);
      g.save(); g.translate(bx, by); g.rotate(-s.th * 0.8);
      g.fillStyle = '#8a5a33'; g.beginPath(); g.moveTo(-20, -16); g.lineTo(20, -16); g.lineTo(16, 18); g.lineTo(-16, 18); g.closePath(); g.fill();
      const wl = s.water / 4; if (wl > 0) { g.fillStyle = '#4aa3d9'; g.beginPath(); g.moveTo(-19 + (1 - wl) * 3, -14 + (1 - wl) * 28); g.lineTo(19 - (1 - wl) * 3, -14 + (1 - wl) * 28); g.lineTo(15, 16); g.lineTo(-15, 16); g.closePath(); g.fill(); }
      rect(-20, -6, 40, 4, '#55585e'); rect(-18, 8, 36, 4, '#55585e'); g.strokeStyle = '#55585e'; g.lineWidth = 3; g.beginPath(); g.arc(0, -16, 16, Math.PI, 0); g.stroke();
      g.restore();
      for (const d of s.drops) disc(d.x, d.y, 3, '#7ac0e8');
      const danger = Math.abs(Math.sin(s.th) * L) / 78;
      rect(20, 262, 104, 20, '#3b2716'); rect(22, 264, 100 * clamp(danger, 0, 1), 16, danger > 0.7 ? '#d0342c' : danger > 0.4 ? '#e0a92e' : '#63c15a'); text('SWING', 72, 250, 13, '#fff8e6');
      text('💧'.repeat(Math.max(0, s.water)), 72, 226, 18, '#fff');
    },
  },

  // ---- taking the eggs from under a cross old hen ----
  nest: {
    start: [70, 200],
    init(c) {
      const eggs = Array.from({ length: c.n }, (_, k) => ({ x: 250 + k * 62 + rand(-10, 10), y: 170 + (k % 2 ? 34 : -6) + rand(-8, 8), on: true }));
      return { eggs, hen: 'away', ht: rand(1.6, 2.4), hold: -1, got: 0, cracked: 0, pecks: 0, ph: 0, time: 45, hx: 0 };
    },
    auto: c => ({ q: 1, eggs: c.n, cracked: 0, pecks: 0, msg: '' }),
    update(s, i, a) {
      s.ph += i.dt * 3.4; s.time -= i.dt; s.ht -= i.dt;
      if (s.ht <= 0) {
        if (s.hen === 'away') { s.hen = 'warn'; s.ht = 0.55; sfx(700, 0.06, 'square', 0.03); }
        else if (s.hen === 'warn') { s.hen = 'watch'; s.ht = rand(1.0, 1.7); }
        else { s.hen = 'away'; s.ht = rand(1.5, 2.8); }
      }
      const inNest = ((i.x - 310) / 150) ** 2 + ((i.y - 172) / 96) ** 2 < 1;
      if (s.hen === 'watch' && inNest) {
        s.pecks++; s.hen = 'away'; s.ht = 1.4; cur.x = 70; cur.y = 215; a.fx(false);
        sfx(900, 0.08, 'square', 0.08, -500); noise(0.08, 0.1, 2000);
        if (s.hold >= 0) { s.eggs[s.hold].on = false; s.hold = -1; s.cracked++; pop(a, 'PECK! You dropped the egg!', BAD, 300, 110); }
        else pop(a, 'PECK! Ouch!', BAD, 300, 110);
      }
      const ring = 0.5 + 0.5 * Math.sin(s.ph); s.ring = ring;
      s.over = s.hold < 0 ? s.eggs.findIndex(e => e.on && Math.hypot(e.x - i.x, e.y - i.y) < 24) : -1;
      if (i.hit && s.over >= 0) {
        const e = s.eggs[s.over];
        if (ring < 0.28) { e.on = false; s.cracked++; pop(a, 'CRACK! You squeezed too hard!', BAD, e.x, e.y - 30); noise(0.1, 0.12, 2600); a.fx(false); }
        else if (ring < 0.66) { s.hold = s.over; pop(a, 'Gently does it…', GOOD, e.x, e.y - 30); sfx(660, 0.08, 'triangle', 0.06); }
        else pop(a, 'It slipped! Grip tighter.', '#7a5230', e.x, e.y - 30);
      }
      if (s.hold >= 0) {
        const e = s.eggs[s.hold]; e.x = i.x; e.y = i.y - 4;
        if (Math.hypot(i.x - 70, i.y - 232) < 46) { e.on = false; s.hold = -1; s.got++; sfx(880, 0.1, 'triangle', 0.07); pop(a, 'In the basket!', GOOD, 90, 180); a.fx(true); }
      }
      if (s.time <= 0 || !s.eggs.some(e => e.on)) return { q: s.got / a.cfg.n, eggs: s.got, cracked: s.cracked, pecks: s.pecks, ouch: s.pecks, msg: s.got === a.cfg.n ? 'Every egg safe in the basket!' : s.got ? `${s.got} egg${s.got > 1 ? 's' : ''} saved, ${a.cfg.n - s.got} broken.` : 'Oh dear. Scrambled eggs everywhere!' };
      return null;
    },
    draw(s, i, a) {
      rect(0, 0, CW, CH, '#a8824e'); g.fillStyle = '#9a7442'; for (let k = 0; k < 40; k++) g.fillRect((k * 97) % CW, (k * 53) % CH, 18, 2);
      oval(310, 172, 156, 102, '#7a5c2e'); oval(310, 172, 144, 90, '#d9b55a');
      g.strokeStyle = '#b8923f'; g.lineWidth = 2; for (let k = 0; k < 26; k++) { const q = k * 2.4; g.beginPath(); g.moveTo(310 + Math.cos(q) * 140, 172 + Math.sin(q) * 86); g.lineTo(310 + Math.cos(q + 0.5) * 90, 172 + Math.sin(q + 0.5) * 50); g.stroke(); }
      // the hen sits at the top of the nest
      const hx = 330, hy = 64, look = s.hen === 'watch' ? 1 : s.hen === 'warn' ? 0.4 : -0.6;
      oval(hx, hy, 62, 46, '#faf6ea'); oval(hx + 40, hy - 10, 30, 20, '#ece4d0', 0.5); oval(hx - 58, hy - 10, 16, 26, '#ece4d0', -0.5);
      const hdx = hx - 20 + look * 14, hdy = hy + 20 + look * 26; oval(hdx, hdy, 22, 22, '#faf6ea');
      g.fillStyle = '#d0342c'; g.beginPath(); g.arc(hdx - 4, hdy - 20, 8, 0, TAU); g.arc(hdx + 6, hdy - 21, 7, 0, TAU); g.fill();
      g.fillStyle = '#f2a93b'; g.beginPath(); g.moveTo(hdx - 6, hdy + 8 + look * 8); g.lineTo(hdx + 6, hdy + 8 + look * 8); g.lineTo(hdx - look * 6, hdy + 24 + look * 10); g.closePath(); g.fill();
      for (const sx of [-8, 8]) { disc(hdx + sx, hdy - 2 + look * 3, 4.2, s.hen === 'watch' ? '#d0342c' : '#222'); disc(hdx + sx + 1, hdy - 3 + look * 3, 1.4, '#fff'); }
      if (s.hen === 'warn') text('?', hx + 60, hy + 30, 34, '#e0a92e'); if (s.hen === 'watch') text('!!', hx + 62, hy + 30, 34, BAD);
      text(s.hen === 'watch' ? 'She is watching! Hands out!' : s.hen === 'warn' ? 'She is turning round…' : 'She is looking away. Go!', 300, 286, 15, s.hen === 'watch' ? BAD : s.hen === 'warn' ? '#8a5a00' : GOOD);
      // basket
      oval(70, 236, 50, 40, '#6b4a2b'); oval(70, 232, 42, 32, '#c9a56a'); g.strokeStyle = '#8a6a45'; g.lineWidth = 2; for (let k = -30; k <= 30; k += 12) { g.beginPath(); g.moveTo(70 + k, 206); g.lineTo(70 + k, 258); g.stroke(); }
      for (let k = 0; k < s.got; k++) oval(52 + k * 18, 230 + (k % 2) * 6, 9, 12, '#fff6e0');
      text('BASKET', 70, 282, 13, '#3b2716');
      s.eggs.forEach((e, k) => {
        if (!e.on) return;
        oval(e.x + 2, e.y + 3, 11, 14, '#0002'); oval(e.x, e.y, 11, 14, k % 2 ? '#f6e7c8' : '#fff6e0'); oval(e.x - 3, e.y - 5, 3, 4, '#fff');
        if (k === s.over) {
          g.lineWidth = 3; g.strokeStyle = '#d0342c88'; g.beginPath(); g.arc(e.x, e.y, 16 + 0.28 * 24, 0, TAU); g.stroke(); g.strokeStyle = '#63c15a88'; g.beginPath(); g.arc(e.x, e.y, 16 + 0.66 * 24, 0, TAU); g.stroke();
          g.lineWidth = 4; g.strokeStyle = s.ring < 0.28 ? BAD : s.ring < 0.66 ? GOOD : '#fff'; g.beginPath(); g.arc(e.x, e.y, 16 + s.ring * 24, 0, TAU); g.stroke();
        }
      });
      hand(i.x, i.y + 10);
    },
  },

  // ---- dropping food into the pot that swings over the fire ----
  pot: {
    start: [280, 50],
    init: c => ({ items: c.items ?? ['🥚', '🧅', '🌿'], stew: !!c.items, i: 0, drop: null, hits: [], wait: 0.4, bits: [] }),
    auto: () => ({ q: 1, egg: 1, hits: 3, msg: '' }),
    update(s, i, a) {
      s.px = 280 + Math.sin(i.t * a.cfg.speed) * 104; s.wait -= i.dt;
      for (const b of s.bits) { b.life -= i.dt; b.vy += 500 * i.dt; b.x += b.vx * i.dt; b.y += b.vy * i.dt; }
      s.bits = s.bits.filter(b => b.life > 0);
      if (s.drop) {
        const d = s.drop; d.vy += 760 * i.dt; d.y += d.vy * i.dt; d.rot += i.dt * 5;
        if (d.y >= 196) {
          const inPot = Math.abs(d.x - s.px) < 32, egg = s.i === 0 && !s.stew;
          s.hits.push(inPot ? 1 : 0); s.drop = null; s.i++; s.wait = 0.45; a.fx(inPot);
          if (inPot) { noise(0.25, 0.1, 900); sfx(300, 0.1, 'sine', 0.06, 200); pop(a, 'Plop!', GOOD, d.x, 150); for (let k = 0; k < 6; k++) s.bits.push({ x: d.x, y: 196, vx: rand(-70, 70), vy: rand(-160, -60), life: 0.5, c: '#c9b27a' }); }
          else { noise(0.5, 0.12, 3200); pop(a, egg ? 'SPLAT! The egg fell in the fire!' : 'Sizzle! Into the fire!', BAD, d.x, 170); for (let k = 0; k < 8; k++) s.bits.push({ x: d.x, y: 250, vx: rand(-90, 90), vy: rand(-220, -80), life: 0.5, c: '#ffc23a' }); }
        }
      } else if (s.i >= 3) {
        if (s.wait <= 0) { const n = avg(s.hits) * 3; return { q: n / 3, egg: s.hits[0], hits: n, msg: n === 3 ? (s.stew ? 'A rich, tasty stew!' : 'A lovely hot meal!') : s.hits[0] || (s.stew && n) ? 'A plain meal, but it will do.' : n ? 'No egg! Just thin broth.' : 'It all fell in the fire!' }; }
      } else if (i.hit && s.wait <= 0) { const [wx] = wob(i.t, 7 * a.cfg.clumsy); s.drop = { x: i.x + wx, y: 62, vy: 0, rot: 0 }; sfx(520, 0.05, 'triangle', 0.04); }
      return null;
    },
    draw(s, i) {
      rect(0, 0, CW, CH, '#3a2a22'); g.fillStyle = '#5a3a2e'; for (let y = 0; y < CH; y += 22) for (let x = (y / 22) % 2 ? -24 : 0; x < CW; x += 48) g.fillRect(x + 2, y + 2, 44, 18);
      rect(0, 268, CW, 32, '#2a1c16'); rect(0, 0, CW, 26, '#4a2f1b');
      for (let k = 0; k < 9; k++) { const x = 130 + k * 38, h = 34 + Math.sin(i.t * 9 + k * 1.7) * 14; g.fillStyle = k % 2 ? '#ff7a1a' : '#ffc23a'; g.beginPath(); g.moveTo(x - 20, 270); g.lineTo(x, 270 - h); g.lineTo(x + 20, 270); g.closePath(); g.fill(); }
      rect(110, 262, 340, 10, '#4a2f1b');
      line(280, 20, s.px, 190, '#8a8f96', 3);
      g.fillStyle = '#1c1c20'; g.beginPath(); g.arc(s.px, 200, 46, 0, Math.PI); g.closePath(); g.fill(); rect(s.px - 50, 194, 100, 9, '#34343a'); oval(s.px, 199, 40, 5, '#b89a5a');
      s.hits.forEach((h, k) => { if (h) emoji(s.items[k], s.px - 18 + k * 18, 198, 15); });
      for (const b of s.bits) disc(b.x, b.y, 3, b.c);
      if (s.drop) emoji(s.items[s.i], s.drop.x, s.drop.y, 30, s.drop.rot);
      else if (s.i < 3) { hand(i.x, 34); emoji(s.items[s.i], i.x, 62, 30); g.setLineDash([4, 8]); line(i.x, 84, i.x, 186, '#fff5', 2); g.setLineDash([]); }
      s.items.forEach((it, k) => { g.globalAlpha = k < s.i ? 0.3 : 1; emoji(it, 30 + k * 34, 286, 22); g.globalAlpha = 1; });
    },
  },

  // ---- cutting leather: steer the knife along the chalk line ----
  steer: {
    init: c => ({ s: 0, sum: 0, n: 0, trail: [], seed: rand(0, 10), kx: 280, snip: 0, dev: 0 }),
    auto: () => ({ q: 0.8, ruined: false, msg: '' }),
    line: (s, v) => 280 + 118 * Math.sin(v * 0.0105 + s.seed) + 46 * Math.sin(v * 0.027 + s.seed * 2),
    update(s, i, a) {
      const c = a.cfg; s.s += c.speed * i.dt;
      s.kx = i.x + wob(i.t, 5 * c.clumsy, 3)[0]; s.dev = Math.abs(s.kx - this.line(s, s.s));
      if (s.s > 70) { s.sum += (s.dev < 9 ? 1 : s.dev < 21 ? 0.6 : s.dev < 38 ? 0.2 : 0) * i.dt; s.n += i.dt; }
      s.trail.push([s.s, s.kx]); if (s.trail.length > 400) s.trail.shift();
      if ((s.snip -= i.dt) <= 0) { s.snip = 0.22; noise(0.08, 0.05, s.dev < 21 ? 2600 : 900); if (s.dev < 21) a.fx(true); }
      if (s.s >= c.len) { const q = s.sum / Math.max(0.01, s.n); return { q, ruined: q < 0.35, msg: q > 0.85 ? (c.what === 'edge' ? 'Sharp as a razor!' : 'A perfect cut!') : q > 0.6 ? (c.what === 'edge' ? 'A good keen edge.' : 'A good clean cut.') : q >= 0.35 ? (c.what === 'edge' ? 'A wobbly edge…' : 'A wobbly cut…') : c.what === 'edge' ? 'Oh no! The edge is all jagged!' : c.what === 'bread' ? 'Oh no! Just a heap of crumbs!' : `Oh no! The ${c.what ?? 'leather'} is ruined!` }; }
      return null;
    },
    draw(s, i, a) {
      rect(0, 0, CW, CH, a.cfg.bg ?? '#9a6a3a'); g.fillStyle = '#00000014'; for (let k = 0; k < 30; k++) { const y = ((k * 71 + s.s) % (CH + 20)) - 10; g.fillRect((k * 113) % CW, y, 14, 3); }
      const Y = 214, sy = v => Y - (v - s.s);
      g.strokeStyle = '#fff8e6'; g.lineWidth = 4; g.setLineDash([9, 8]); g.lineDashOffset = -s.s; g.beginPath();
      for (let v = s.s - 90; v <= Math.min(s.s + 230, a.cfg.len); v += 6) { const x = this.line(s, v); v === s.s - 90 ? g.moveTo(x, sy(v)) : g.lineTo(x, sy(v)); }
      g.stroke(); g.setLineDash([]);
      g.strokeStyle = '#2a1c12'; g.lineWidth = 5; g.lineJoin = 'round'; g.beginPath(); s.trail.forEach(([v, x], k) => k ? g.lineTo(x, sy(v)) : g.moveTo(x, sy(v))); g.stroke();
      if (a.cfg.len - s.s < 230) { const ey = sy(a.cfg.len); rect(0, ey - 3, CW, 6, '#f2e04e'); text('END', 40, ey - 16, 14, '#3b2716'); }
      const col = s.dev < 9 ? '#63c15a' : s.dev < 21 ? '#f2e04e' : '#d0342c';
      disc(s.kx, Y, 16, col + '66');
      g.save(); g.translate(s.kx, Y); g.fillStyle = '#cfd3d8'; g.beginPath(); g.arc(0, 4, 26, Math.PI, 0); g.closePath(); g.fill(); g.strokeStyle = '#8a8f96'; g.lineWidth = 2; g.stroke(); rect(-5, 4, 10, 46, '#5e3d22'); g.restore();
      rect(20, 12, 200, 14, '#3b2716'); rect(22, 14, 196 * clamp(s.s / a.cfg.len, 0, 1), 10, '#e0a92e');
      text(s.dev < 9 ? 'On the line!' : s.dev < 21 ? 'Close…' : 'Off the line!', 470, 20, 16, s.dev < 9 ? GOOD : s.dev < 21 ? '#8a5a00' : BAD);
    },
  },

  // ---- stitching: keep the needle on the seam and push it through every hole ----
  seam: {
    start: [280, 150],
    init(c) {
      const seed = rand(0, 10), sy = x => 150 + 52 * Math.sin(x * 0.013 + seed) + 16 * Math.sin(x * 0.041 + seed);
      const holes = Array.from({ length: c.n }, (_, k) => { const x = 80 + (k + 0.5) * 400 / c.n + rand(-8, 8); return { x, y: sy(x), sc: null }; });
      return { sy, holes, nx: 16, ny: 150, ouch: 0, stray: 0 };
    },
    auto: () => ({ q: 0.8, tangles: 0, ouch: 0, msg: '' }),
    update(s, i, a) {
      const c = a.cfg; s.nx += c.speed * i.dt; s.ny = i.y + wob(i.t, 4 * c.clumsy, 5)[1];
      for (const h of s.holes) if (h.sc === null && h.x < s.nx - 24) { h.sc = 0; h.py = h.y; h.miss = true; pop(a, 'Missed a hole!', BAD, h.x, h.y - 30); }
      if (i.hit) {
        const h = s.holes.find(h => h.sc === null && Math.abs(h.x - s.nx) < 24);
        if (!h) { s.stray++; pop(a, 'Too early!', '#7a5230', s.nx, s.ny - 26); }
        else {
          const dx = Math.abs(h.x - s.nx), dy = Math.abs(h.y - s.ny);
          h.sc = dx < 8 && dy < 9 ? 1 : dx < 17 && dy < 19 ? 0.65 : 0; h.py = s.ny; h.px = s.nx;
          if (dy > 44) { s.ouch++; pop(a, 'OUCH! You pricked your finger!', BAD, s.nx, s.ny - 26); sfx(200, 0.15, 'sawtooth', 0.05, -80); }
          else pop(a, h.sc === 1 ? 'Perfect!' : h.sc ? 'Good!' : 'Crooked!', h.sc === 1 ? GOLD : h.sc ? GOOD : BAD, s.nx, s.ny - 26);
          noise(0.08, 0.06, h.sc ? 2600 : 900); if (h.sc) sfx(h.sc === 1 ? 880 : 620, 0.06, 'triangle', 0.05); a.fx(!!h.sc);
        }
      }
      if (s.nx > 520) { const q = avg(s.holes.map(h => h.sc ?? 0)), tangles = s.holes.filter(h => !h.sc).length; return { q, tangles, ouch: s.ouch, msg: q > 0.85 ? 'Neat, tight stitches!' : q > 0.5 ? 'That will hold.' : 'What a tangle!' }; }
      return null;
    },
    draw(s, i, a) {
      wood('#b08a5a', '#a07a4a');
      g.fillStyle = '#8b5a2b'; rr(40, 36, 470, 232, 60); g.fill(); g.fillStyle = '#9a6a3a'; rr(52, 48, 446, 208, 50); g.fill();
      if (a.cfg.cloth) { g.fillStyle = '#3b2716'; rr(40, 36, 470, 232, 30); g.fill(); g.fillStyle = a.cfg.cloth; rr(48, 44, 454, 216, 24); g.fill(); g.fillStyle = '#ffffff22'; rr(48, 44, 454, 216, 24); g.fill(); }
      g.strokeStyle = '#6b4622'; g.lineWidth = 2; g.setLineDash([3, 6]); g.beginPath(); for (let x = 60; x <= 500; x += 8) x === 60 ? g.moveTo(x, s.sy(x)) : g.lineTo(x, s.sy(x)); g.stroke(); g.setLineDash([]);
      let prev = null;
      for (const h of s.holes) {
        if (h.sc !== null && !h.miss) { const p = [h.px ?? h.x, h.py]; if (prev) line(prev[0], prev[1], p[0], p[1], h.sc ? '#f4efe2' : '#d98a7a', 4); prev = p; }
      }
      const next = s.holes.find(h => h.sc === null);
      for (const h of s.holes) {
        disc(h.x, h.y, 5, '#2a1c12');
        if (h.sc !== null) disc(h.px ?? h.x, h.py, 4, h.sc === 1 ? '#f2e04e' : h.sc ? '#f4efe2' : '#d0342c');
        if (h === next) { g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.beginPath(); g.arc(h.x, h.y, 11 + Math.sin(i.t * 8) * 2, 0, TAU); g.stroke(); }
      }
      line(s.nx, 40, s.nx, 264, '#fff3', 2);
      if (prev) line(prev[0], prev[1], s.nx - 2, s.ny - 2, '#f4efe2aa', 2);
      line(s.nx, s.ny, s.nx - 30, s.ny - 44, '#e8ecf0', 4); disc(s.nx, s.ny, 2.5, '#fff'); disc(s.nx - 28, s.ny - 41, 3, '#3b2716');
    },
  },

  // ---- dyeing: hold the leather under, and judge the colour by eye ----
  dip: {
    init: () => ({ y: 0, soak: 0, wet: false, done: 0 }),
    auto: () => ({ q: 0.8, ruined: false, msg: '' }),
    color: (c, soak) => `rgb(${mix(mix(hex(c.base ?? '#d9b77c'), hex(c.color), soak / 0.9), [10, 8, 6], (soak - 0.9) / 0.55).join(',')})`,
    update(s, i, a) {
      const was = s.y; s.y = clamp(s.y + (i.hold ? 2.4 : -2.4) * i.dt, 0, 1);
      if (s.y > 0.62) { s.soak += 0.34 * a.cfg.speed * i.dt; s.wet = true; if (was <= 0.62) { noise(0.3, 0.1, 900); a.fx(true); } }
      if (s.wet && s.y <= 0.02) {
        if (s.soak < 0.7) { s.wet = false; pop(a, 'Still too pale. Dip it again!', '#7a5230', 300, 60); return null; }
        const e = s.soak - 0.9, d = Math.abs(e), q = d < 0.07 ? 1 : d < 0.16 ? 0.7 : d < 0.3 ? 0.35 : 0;
        return { q, ruined: e >= 0.3, msg: q === 1 ? 'A perfect match!' : e < 0 ? (q ? 'A little pale.' : 'Far too pale!') : q ? 'A little dark.' : 'Far too dark! Almost black!' };
      }
      return null;
    },
    draw(s, i, a) {
      const c = a.cfg; rect(0, 0, CW, CH, '#cdb891'); rect(0, 236, CW, 64, '#8a6a45');
      rect(40, 60, 120, 110, '#f3e3bf'); g.strokeStyle = '#7a5230'; g.lineWidth = 3; g.strokeRect(40, 60, 120, 110); text('Match this:', 100, 76, 14, '#3b2716'); g.fillStyle = this.color(c, 0.9); rr(60, 92, 80, 60, 8); g.fill();
      const ly = 46 + s.y * 150, lc = this.color(c, s.soak);
      line(330, 0, 330, ly, '#55585e', 5); line(322, ly, 338, ly, '#55585e', 5);
      g.fillStyle = lc; rr(286, ly, 88, 68, 10); g.fill(); g.strokeStyle = '#0003'; g.lineWidth = 2; g.stroke();
      // the tub and the dye, drawn over the leather so it hides the colour while it soaks
      g.fillStyle = c.liquid ?? c.color; g.globalAlpha = 0.9; g.fillRect(232, 172, 196, 78); g.globalAlpha = 1;
      g.fillStyle = '#fff3'; for (let k = 0; k < 4; k++) g.fillRect(244 + k * 46 + Math.sin(i.t * 2 + k) * 6, 176, 24, 2);
      g.fillStyle = '#7a5230'; g.beginPath(); g.moveTo(214, 160); g.lineTo(232, 160); g.lineTo(240, 262); g.lineTo(420, 262); g.lineTo(428, 160); g.lineTo(446, 160); g.lineTo(434, 276); g.lineTo(226, 276); g.closePath(); g.fill();
      rect(220, 196, 220, 7, '#55585e'); rect(224, 246, 212, 7, '#55585e');
      if (s.wet && s.y > 0.3) for (let k = 0; k < 3; k++) disc(300 + k * 30, 168 - ((i.t * 40 + k * 17) % 26), 3, c.liquid ?? c.color);
      text(s.y > 0.62 ? 'Soaking…' : s.wet ? 'Lifting it out…' : 'Hold to dip', 330, 290, 15, '#fff8e6');
    },
  },

  // ---- polishing: rub steadily, not too slow and not too wild ----
  rub: {
    init: c => ({ sp: 0, shine: 0, time: c.time, last: 0, smear: 0, hot: 0, ph: 0 }),
    auto: () => ({ q: 0.8, smear: 0, msg: '' }),
    update(s, i, a) {
      if (wasPressed('KeyA', 'ArrowLeft') && s.last !== -1) { s.sp += 0.17; s.last = -1; }
      if (wasPressed('KeyD', 'ArrowRight') && s.last !== 1) { s.sp += 0.17; s.last = 1; }
      s.sp = clamp(s.sp + i.mdx * 0.0016 - s.sp * 1.5 * i.dt, 0, 1.25); s.ph += s.sp * 16 * i.dt; s.time -= i.dt;
      if (s.sp > 0.3 && Math.sin(s.ph) > 0.95 && !s.sw) { s.sw = true; noise(0.1, 0.04, 2800); a.fx(true); } else if (Math.sin(s.ph) < 0) s.sw = false;
      if (s.sp > 0.8) { s.hot += i.dt; if (s.hot > 0.75) { s.hot = 0; s.smear++; s.shine = Math.max(0, s.shine - 0.18); pop(a, a.cfg.wild ?? 'Too wild! The wax smeared!', BAD, 250, 80); sfx(180, 0.2, 'sawtooth', 0.05, -60); } }
      else { s.hot = Math.max(0, s.hot - i.dt); if (s.sp >= 0.42) s.shine += i.dt / 3.3; }
      if (s.shine >= 1) return { q: 1, smear: s.smear, msg: a.cfg.win ?? 'It shines like a mirror!' };
      if (s.time <= 0) return { q: s.shine, smear: s.smear, msg: s.shine > 0.6 ? (a.cfg.ok ?? 'A nice soft shine.') : (a.cfg.bad ?? 'Still rather dull…') };
      return null;
    },
    draw(s, i, a) {
      wood('#b08a5a', '#a07a4a'); const c = a.cfg.color;
      const art = a.cfg.art, sh = clamp(s.shine, 0, 1);
      if (art === 'fire') {             // the forge: the coals glow brighter as you pump
        rect(0, 0, CW, CH, '#2a2320'); rect(60, 200, 380, 60, '#6a4a3a'); g.fillStyle = '#a8523a'; for (let k = 0; k < 8; k++) g.fillRect(64 + k * 47, 204, 43, 24);
        const glow = g.createRadialGradient(250, 200, 10, 250, 200, 60 + sh * 150); glow.addColorStop(0, `rgba(255,${Math.round(140 + sh * 110)},${Math.round(40 + sh * 160)},0.95)`); glow.addColorStop(1, 'rgba(255,90,20,0)');
        g.fillStyle = glow; g.fillRect(0, 0, CW, CH);
        for (let k = 0; k < 9; k++) disc(130 + k * 30, 196 + (k % 2) * 8, 15, k % 3 ? '#3a2a22' : '#5a2a1a');
        for (let k = 0; k < 7; k++) { const x = 150 + k * 34, h = (20 + sh * 70) * (0.7 + 0.3 * Math.sin(i.t * 9 + k * 1.7)); g.fillStyle = k % 2 ? '#ff7a1a' : '#ffc23a'; g.beginPath(); g.moveTo(x - 16, 196); g.lineTo(x, 196 - h); g.lineTo(x + 16, 196); g.closePath(); g.fill(); }
        g.fillStyle = `rgb(${Math.round(90 + sh * 165)},${Math.round(90 + sh * 110)},${Math.round(94 - sh * 20)})`; rr(190, 172, 150, 16, 6); g.fill();
      } else if (art === 'horse') {     // a muddy flank that comes up clean
        rect(0, 0, CW, CH, '#b89a5a'); g.fillStyle = c; rr(40, 50, 440, 200, 90); g.fill(); g.fillStyle = '#ffffff' + Math.round(sh * 60 + 10).toString(16).padStart(2, '0'); g.beginPath(); g.ellipse(250, 110, 150, 22, 0, 0, TAU); g.fill();
        for (let k = 0; k < 14; k++) if (k >= sh * 14) oval(80 + (k * 97) % 360, 80 + (k * 53) % 140, 16, 10, '#5a4632cc', k);
      } else if (art === 'cloth') {     // a crumpled cloth that comes up smooth
        g.fillStyle = '#0002'; rr(66, 66, 380, 180, 10); g.fill(); g.fillStyle = c; rr(60, 60, 380, 180, 10); g.fill();
        g.strokeStyle = '#0000003a'; g.lineWidth = 3; for (let k = 0; k < 12; k++) if (k >= sh * 12) { const x = 80 + (k * 83) % 330, y = 80 + (k * 47) % 130; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y + 12); g.lineTo(x + 40, y - 6); g.stroke(); }
      } else {
      g.fillStyle = '#0002'; g.beginPath(); g.ellipse(250, 236, 190, 16, 0, 0, TAU); g.fill();
        g.fillStyle = '#2a1c12'; rr(70, 214, 360, 20, 8); g.fill();
        g.fillStyle = c; g.beginPath(); g.moveTo(90, 214); g.lineTo(90, 110); g.quadraticCurveTo(96, 86, 150, 90); g.lineTo(196, 92); g.quadraticCurveTo(216, 150, 300, 160); g.quadraticCurveTo(420, 170, 428, 214); g.closePath(); g.fill();
        g.fillStyle = '#ffffff' + Math.round(clamp(s.shine, 0, 1) * 110 + 16).toString(16).padStart(2, '0'); g.beginPath(); g.ellipse(310, 180, 70, 9, 0.12, 0, TAU); g.fill(); g.beginPath(); g.ellipse(124, 140, 9, 36, 0, 0, TAU); g.fill();
        if (!art) for (let k = 0; k < Math.floor(s.shine * 9); k++) { const x = 110 + (k * 83) % 300, y = 110 + (k * 47) % 90 + (x > 200 ? 50 : 0); emoji('✨', x, Math.min(y, 204), 16); }
      }
      if (art === 'fire') {             // the bellows squeeze in and out
        const k = 0.5 + 0.5 * Math.sin(s.ph); line(372, 178, 330, 190, '#55585e', 7);
        g.fillStyle = '#8a5a33'; g.beginPath(); g.moveTo(370, 178); g.lineTo(470, 132 + k * 24); g.lineTo(482, 178); g.lineTo(470, 224 - k * 24); g.closePath(); g.fill();
        g.strokeStyle = '#3b2716'; g.lineWidth = 3; g.stroke(); hand(476, 150 + k * 24, 0.8);
      } else { const cx = 255 + Math.sin(s.ph) * 110; g.fillStyle = '#f4efe2'; rr(cx - 34, 150, 68, 40, 12); g.fill(); g.fillStyle = '#d9a441'; rr(cx - 20, 160, 40, 20, 8); g.fill(); hand(cx, 136, 0.9); }
      gauge(s.sp / 1.2, [[0.8 / 1.2, 1, '#d0342c'], [0.42 / 1.2, 0.8 / 1.2, '#63c15a']], 'SPEED');
      rect(20, 12, 200, 14, '#3b2716'); rect(22, 14, 196 * clamp(s.shine, 0, 1), 10, '#f2e04e'); text(a.cfg.label ?? 'SHINE', 250, 20, 13, '#3b2716');
      text(Math.ceil(Math.max(0, s.time)) + 's', 460, 20, 16, s.time < 3 ? BAD : '#3b2716');
    },
  },

  // ---- pouring cider: open the tap, and close it before the mug runs over ----
  pour: {
    init: () => ({ i: 0, fill: 0, flow: 0, res: [], spilled: 0, wait: 0.4, started: false, tick: 0 }),
    auto: () => ({ q: 0.8, spilled: 0, msg: '' }),
    update(s, i, a) {
      const c = a.cfg; s.wait -= i.dt;
      if (s.i >= c.n) return s.wait <= 0 ? { q: avg(s.res), spilled: s.spilled, msg: s.spilled ? 'Cider all over the floor!' : avg(s.res) > 0.8 ? 'Full to the brim!' : avg(s.res) > 0.4 ? 'That will do.' : 'Rather a small drink…' } : null;
      if (s.wait > 0) return null;
      if (s.next) { s.next = false; s.fill = 0; s.flow = 0; s.started = false; }
      if (i.hold) { s.flow = Math.min(1, s.flow + i.dt * 1.8); s.started = true; } else s.flow = Math.max(0, s.flow - i.dt * 6 / c.clumsy);
      s.fill += s.flow * 0.5 * c.speed * i.dt;
      if (s.flow > 0 && (s.tick -= i.dt) <= 0) { s.tick = 0.12; noise(0.12, 0.04, 700 + s.fill * 900); }
      const done = (sc, msg, good) => { s.res.push(sc); pop(a, msg, good ? (sc === 1 ? GOLD : GOOD) : BAD, 300, 70); a.fx(good); s.i++; s.next = true; s.wait = 0.8; };
      if (s.fill > 1.03) { s.spilled++; noise(0.4, 0.12, 900); done(0.15, 'SPLASH! It ran over!', false); }
      else if (s.started && !i.hold && s.flow <= 0) {
        const f = s.fill;
        if (f < 0.4) { s.started = false; pop(a, 'Hardly a sip! Keep pouring.', '#7a5230', 300, 70); }
        else { const sc = f >= 0.8 && f <= 0.94 ? 1 : f >= 0.66 ? 0.65 : 0.3; if (sc >= 0.65) sfx(sc === 1 ? 880 : 620, 0.08, 'triangle', 0.06); done(sc, sc === 1 ? 'Perfect!' : sc > 0.5 ? 'Good!' : 'Only half full…', sc >= 0.65); }
      }
      return null;
    },
    draw(s, i, a) {
      rect(0, 0, CW, CH, '#5a4636'); g.fillStyle = '#4a3828'; for (let y = 0; y < CH; y += 44) g.fillRect(0, y, CW, 3);
      rect(0, 236, CW, 64, '#8a5a33'); rect(0, 236, CW, 6, '#5e3d22');
      g.fillStyle = '#7a5230'; rr(40, 30, 190, 150, 30); g.fill(); g.fillStyle = '#8a6238'; rr(52, 42, 166, 126, 24); g.fill(); for (const x of [70, 190]) rect(x, 30, 10, 150, '#55585e');   // the cask
      rect(226, 118, 62, 12, '#d9a441'); rect(276, 118, 12, 26, '#d9a441'); rect(262, 100, 8, 22, '#b8862e'); rect(252, 96, 28, 8, '#b8862e');
      const mx = 232, my = 150, mw = 100, mh = 86, f = clamp(s.fill, 0, 1.03);
      if (s.flow > 0) { g.fillStyle = '#e0a92e'; g.fillRect(279 - s.flow * 3, 144, s.flow * 6 + 2, my + mh - 144 - f * mh + 6); }
      g.fillStyle = '#e0a92e'; g.fillRect(mx + 4, my + mh - f * (mh - 6), mw - 8, f * (mh - 6));
      if (f > 0.02) { g.fillStyle = '#fff6e0'; g.fillRect(mx + 4, my + mh - f * (mh - 6) - 6, mw - 8, 7); }
      g.strokeStyle = '#3b2716'; g.lineWidth = 6; g.strokeRect(mx, my, mw, mh); g.beginPath(); g.arc(mx + mw + 4, my + mh / 2, 22, -1.2, 1.2); g.stroke();
      g.fillStyle = '#63c15a88'; g.fillRect(mx - 14, my + mh - 0.94 * (mh - 6), mw + 28, 0.14 * (mh - 6));
      line(mx - 14, my + mh - 0.8 * (mh - 6), mx + mw + 14, my + mh - 0.8 * (mh - 6), GOOD, 2);
      if (s.fill > 1.03 || (s.next && s.res[s.res.length - 1] < 0.2)) for (let k = 0; k < 6; k++) disc(mx + (k * 37) % mw, my + mh + 4 + (k % 3) * 6, 5, '#e0a92e');
      text(`Mug ${Math.min(s.i + 1, a.cfg.n)} of ${a.cfg.n}`, 470, 24, 16, '#3b2716');
      text(i.hold ? 'Pouring…' : 'Hold to pour', 440, 200, 15, '#3b2716');
    },
  },
};
const END = { sole: ['Solid as a rock!', 'The sole is on.', 'The sole is wobbly!'], iron: ['A fine piece of work!', 'It will do.', 'A lumpy mess!'], hoof: ['The shoe is on tight!', 'The shoe is on.', 'The shoe is loose!'] };
function newLog() { return { x: rand(170, 330), y: rand(105, 195), r: 20, R: 54 }; }
