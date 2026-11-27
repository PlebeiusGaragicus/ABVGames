// Voices. Nobody in Lindendijk speaks real words: they babble, and you can hear how they feel.
// Every sound here is built from scratch: a buzzing "throat" pushed through two filters that shape the vowel,
// the way a mouth does. Sliding the filters from one vowel to another turns "e" into "o", and that is a "heyyo".
import { audio, rand, pick } from './common.js';

// Where the two mouth filters sit for each vowel. `r` and `m` are the growly and the hummy sounds.
const VOW = { a: [800, 1250], e: [520, 1900], i: [310, 2300], o: [480, 900], u: [340, 760], y: [300, 2100], r: [470, 1350], m: [260, 1050] };

// What people say. Each bit is one syllable:
//   v: one vowel, or two to slide between      p: pitch at the start and the end (1 = the speaker's own pitch)
//   d: how long     g: how loud     tr: a fast wobble, for rolled r's and growls     h: a breath first, for "h"
//   gap: a pause after it     puff: just a breath of air, no voice
const SAY = {
  herro: [{ h: 0.05, v: 'e', p: [1.0, 1.1], d: 0.13 }, { v: 'ro', p: [1.2, 0.92], d: 0.26, tr: 21 }],
  heyyooo: [{ h: 0.05, v: 'ei', p: [1.0, 1.3], d: 0.16 }, { v: 'yo', p: [1.35, 1.5], d: 0.12 }, { v: 'ou', p: [1.5, 0.95], d: 0.44 }],
  hoi: [{ h: 0.04, v: 'oi', p: [1.1, 1.45], d: 0.2 }, { gap: 0.05 }, { h: 0.04, v: 'oi', p: [1.2, 1.6], d: 0.22 }],
  grr: [{ v: 'r', p: [0.62, 0.55], d: 0.4, tr: 30, g: 1.4 }, { gap: 0.06 }, { v: 'm', p: [0.6, 0.56], d: 0.1, tr: 26, g: 1.2 }, { v: 'r', p: [0.58, 0.55], d: 0.1, tr: 30, g: 1.2 },
    { v: 'm', p: [0.56, 0.52], d: 0.1, tr: 26, g: 1.2 }, { v: 'r', p: [0.54, 0.48], d: 0.16, tr: 30, g: 1.2 }],
  ooyooyaa: [{ v: 'u', p: [1.25, 1.75], d: 0.13 }, { v: 'yu', p: [1.8, 1.5], d: 0.14 }, { v: 'ya', p: [1.55, 2.2], d: 0.32, g: 1.2 }],
  laugh: [{ h: 0.04, v: 'i', p: [1.5, 1.45], d: 0.09 }, { gap: 0.04 }, { h: 0.04, v: 'i', p: [1.65, 1.6], d: 0.09 }, { gap: 0.04 }, { h: 0.04, v: 'u', p: [1.35, 1.2], d: 0.18 }],
  hoho: [{ h: 0.05, v: 'o', p: [0.9, 0.84], d: 0.14 }, { gap: 0.05 }, { h: 0.05, v: 'o', p: [0.88, 0.82], d: 0.14 }, { gap: 0.05 }, { h: 0.05, v: 'ou', p: [0.85, 0.68], d: 0.28 }],
  hmpf: [{ v: 'm', p: [0.82, 0.7], d: 0.16, g: 1.2 }, { puff: 0.14 }],
  aww: [{ v: 'ao', p: [1.1, 0.72], d: 0.5 }],
  hmm: [{ v: 'm', p: [0.9, 1.25], d: 0.34, g: 1.2 }],
  yawn: [{ v: 'ao', p: [1.25, 0.7], d: 0.85, g: 0.8 }],
  yay: [{ v: 'i', p: [1.4, 1.5], d: 0.08 }, { gap: 0.03 }, { v: 'i', p: [1.7, 1.75], d: 0.1 }, { gap: 0.03 }, { v: 'ya', p: [1.5, 2.1], d: 0.32 }],
  thanks: [{ v: 'a', p: [1.0, 1.1], d: 0.14 }, { v: 'ei', p: [1.25, 1.45], d: 0.24 }],
  oop: [{ v: 'u', p: [1.3, 1.55], d: 0.11 }],
  eek: [{ v: 'i', p: [1.8, 2.4], d: 0.2, g: 1.1 }],
  psst: [{ puff: 0.09 }, { v: 'e', p: [1.1, 1.0], d: 0.1 }],
  snore: [{ puff: 0.5, low: 1 }, { gap: 0.25 }, { v: 'u', p: [0.7, 0.9], d: 0.3, g: 0.4 }],
};
// How it is written in the speech bubble.
const WORDS = {
  herro: ['Herro!', 'Herro herro!', 'Herrooo!'], heyyooo: ['Heyyooo!', 'Heyyo-yooo!', 'Heyyooo, you!'], hoi: ['Hoi hoi!', 'Hoi!'],
  grr: ['Grr mrmrmr!', 'Grrr! Mrmrmr!', 'Grr… mrmrmr mrm!'], ooyooyaa: ['Ooyooyaa!', 'Oo-yoo-yaa!', 'Ooyooyaaa!'],
  laugh: ['Hee hee hoo!', 'Tee hee hoo!'], hoho: ['Ho ho hooo!'], hmpf: ['Hmpf!'], aww: ['Awww…'], hmm: ['Hmmm?'], yawn: ['Yaaawn…'],
  yay: ['Yippee yaa!', 'Yip yip yaa!'], thanks: ['Dankee!', 'Dankee dankee!'], oop: ['Oop!'], eek: ['Eeek!'], psst: ['Psst!'], snore: ['Zzz…'],
};

function syl(a, out, t, s, v, vol) {
  const k = 1 / (v.rate ?? 1), d = (s.d ?? 0) * k;
  if (s.puff) {                      // a breath of air
    const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), pd = s.puff * k;
    n.buffer = hissBuf(a); f.type = 'bandpass'; f.frequency.value = s.low ? 500 : 2400; f.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.5, t + pd * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + pd);
    n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 0.4, pd + 0.02);
    return pd;
  }
  if (!s.v) return (s.gap ?? 0) * k;
  let t0 = t;
  if (s.h) {                         // the "h" before a vowel
    const n = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(), hd = s.h * k;
    n.buffer = hissBuf(a); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.8;
    g.gain.setValueAtTime(vol * 0.3, t); g.gain.linearRampToValueAtTime(0.0001, t + hd + 0.03);
    n.connect(f).connect(g).connect(out); n.start(t, Math.random() * 0.4, hd + 0.04); t0 = t + hd * 0.6;
  }
  const o = a.createOscillator(), g = a.createGain(), [va, vb = va] = s.v, A = VOW[va], B = VOW[vb], pitch = v.pitch ?? 180;
  o.type = v.wave ?? 'sawtooth';
  o.frequency.setValueAtTime(pitch * s.p[0], t0); o.frequency.exponentialRampToValueAtTime(pitch * s.p[1], t0 + d);
  const peak = vol * (s.g ?? 1);
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.03, d * 0.3));
  g.gain.setValueAtTime(peak, t0 + d * 0.65); g.gain.linearRampToValueAtTime(0.0001, t0 + d);
  for (let i = 0; i < 2; i++) {      // the two mouth filters
    const f = a.createBiquadFilter(), fg = a.createGain(); f.type = 'bandpass'; f.Q.value = i ? 7 : 4.5;
    f.frequency.setValueAtTime(A[i], t0); f.frequency.linearRampToValueAtTime(B[i], t0 + d);
    fg.gain.value = i ? 0.8 : 1.6; o.connect(f).connect(fg).connect(g);
  }
  const tr = s.tr ?? v.rough;
  if (tr) {                          // a wobble in the loudness: rolled r's, growls, bleating sheep
    const l = a.createOscillator(), lg = a.createGain(); l.frequency.value = tr; lg.gain.value = peak * 0.55;
    l.connect(lg).connect(g.gain); l.start(t0); l.stop(t0 + d + 0.02);
  }
  g.connect(out); o.start(t0); o.stop(t0 + d + 0.02);
  return (t0 - t) + d;
}
const hissBufs = new WeakMap();
function hissBuf(a) {
  if (!hissBufs.has(a)) { const b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; hissBufs.set(a, b); }
  return hissBufs.get(a);
}
function play(list, v, vol, a) {
  let dur = 0;
  if (!(vol > 0)) return 0;          // too far away to hear: nothing to do
  try {
    a ??= audio();
    let t = a.currentTime + 0.01;
    for (const s of list) { const d = syl(a, a.destination, t, s, v, vol); t += d; dur += d; }
  } catch { /* audio is optional */ }
  return dur;
}

// Say something. `kind` is one of the words above, or 'chat' for a string of made-up babble.
// v is the speaker: { pitch (Hz), rate (how fast), wave, rough }. Returns { text, dur }.
export function speak(kind, v = {}, vol = 0.3, a) {
  if (kind === 'chat') return chatter(v, vol, a);
  const list = SAY[kind]; if (!list) return { text: '', dur: 0 };
  return { text: pick(WORDS[kind]), dur: play(list, v, vol, a) };
}
// Babble: a handful of random syllables that go up and down like talking.
const BITS = ['ba', 'do', 'mi', 'nu', 'la', 'ke', 'wo', 'ri', 'so', 'fa', 'bu', 'ne', 'ya', 'mo', 'di', 'pa', 'lu', 'ha', 'no', 'wi'];
function chatter(v, vol, a) {
  const n = 4 + Math.floor(Math.random() * 4), list = [], words = [];
  let p = 1;
  for (let i = 0; i < n; i++) {
    const bit = pick(BITS), vow = bit[1], next = pick('aeiou'), q = Math.max(0.75, Math.min(1.5, p + rand(-0.22, 0.22))), last = i === n - 1;
    list.push({ v: Math.random() < 0.35 ? vow + next : vow, p: [p, last ? q * 0.8 : q], d: last ? 0.2 : rand(0.08, 0.13), h: bit[0] === 'h' ? 0.03 : 0, tr: bit[0] === 'r' ? 22 : 0 }, { gap: Math.random() < 0.25 ? 0.07 : 0.015 });
    p = q; words.push(bit);
  }
  let text = '';
  words.forEach((w, i) => { text += (i && i % 2 === 0 ? ' ' : '') + w; });
  return { text: text[0].toUpperCase() + text.slice(1) + pick(['.', '!', '…', '?']), dur: play(list, v, vol, a) };
}

// Animal noises, built the same way.
const BEAST = {
  cow: [{ pitch: 105 }, [{ v: 'mu', p: [0.9, 1.0], d: 0.25 }, { v: 'uo', p: [1.0, 0.8], d: 0.75 }]],
  sheep: [{ pitch: 400 }, [{ v: 'me', p: [1.0, 1.02], d: 0.1 }, { v: 'e', p: [1.02, 0.93], d: 0.5, tr: 11 }]],
  goat: [{ pitch: 520 }, [{ v: 'e', p: [1.0, 0.95], d: 0.4, tr: 14 }]],
  horse: [{ pitch: 420 }, [{ v: 'ie', p: [2.2, 1.6], d: 0.3, tr: 13 }, { v: 'e', p: [1.6, 0.9], d: 0.55, tr: 13 }]],
  pig: [{ pitch: 150 }, [{ v: 'o', p: [1.0, 0.9], d: 0.12, tr: 45, g: 1.3 }, { gap: 0.06 }, { v: 'o', p: [1.1, 0.95], d: 0.14, tr: 45, g: 1.3 }]],
  chicken: [{ pitch: 620 }, [{ v: 'o', p: [1.3, 1.0], d: 0.05 }, { gap: 0.05 }, { v: 'o', p: [1.3, 1.0], d: 0.05 }, { gap: 0.05 }, { v: 'a', p: [1.2, 1.7], d: 0.2 }]],
  goose: [{ pitch: 430, wave: 'square' }, [{ v: 'a', p: [1.0, 1.12], d: 0.15 }, { gap: 0.06 }, { v: 'a', p: [1.05, 1.15], d: 0.17 }]],
  duck: [{ pitch: 520 }, [{ v: 'a', p: [1.0, 0.85], d: 0.11, tr: 35 }, { gap: 0.05 }, { v: 'a', p: [0.95, 0.8], d: 0.13, tr: 35 }]],
  dog: [{ pitch: 300 }, [{ v: 'a', p: [1.1, 0.7], d: 0.1, g: 1.4 }, { gap: 0.09 }, { v: 'a', p: [1.15, 0.7], d: 0.11, g: 1.4 }]],
  cat: [{ pitch: 620, wave: 'triangle' }, [{ v: 'ia', p: [1.0, 1.3], d: 0.2 }, { v: 'au', p: [1.3, 0.85], d: 0.3 }]],
  rabbit: [{ pitch: 1300, wave: 'triangle' }, [{ v: 'i', p: [1.0, 1.4], d: 0.07 }]],
  deer: [{ pitch: 700, wave: 'triangle' }, [{ v: 'e', p: [1.2, 0.8], d: 0.12 }]],
};
export function animalSound(kind, vol = 0.3, a) {
  const b = BEAST[kind]; if (!b) return 0;
  return play(b[1], { ...b[0], pitch: b[0].pitch * rand(0.92, 1.08) }, vol, a);
}
// A little tune on a flute or a whistle. `notes` are steps up a happy five-note scale.
export function tune(notes, vol = 0.05, step = 0.2, a) {
  try {
    a ??= audio();
    const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
    notes.forEach((n, i) => {
      if (n < 0) return;
      const t = a.currentTime + 0.01 + i * step, o = a.createOscillator(), g = a.createGain();
      o.type = 'sine'; o.frequency.value = SCALE[n % SCALE.length];
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.linearRampToValueAtTime(0.0001, t + step * 0.95);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + step);
    });
  } catch { /* audio is optional */ }
}

// How loud something sounds from `d` metres away. Nothing at all beyond `far`.
export const hear = (d, far = 22) => { const k = 1 - d / far; return k > 0 ? k * k : 0; };
// Only let one voice start every little while, so a crowd does not turn into a racket.
let lastAt = -9;
export function mayTalk(now, gap = 0.7) { if (now - lastAt < gap) return false; lastAt = now; return true; }

// Measures how loud everything is, with no speakers needed. Only used when checking the game from the command line.
export async function voiceTest() {
  const out = [];
  for (const kind of [...Object.keys(SAY), 'chat', ...Object.keys(BEAST)]) {
    const a = new OfflineAudioContext(1, 44100 * 2, 44100);
    const dur = BEAST[kind] ? animalSound(kind, 0.3, a) : speak(kind, { pitch: 190 }, 0.3, a).dur;
    const d = (await a.startRendering()).getChannelData(0);
    let peak = 0, sum = 0, n = 0;
    for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > peak) peak = x; if (x > 0.002) { sum += x * x; n++; } }
    out.push(`${kind.padEnd(9)} ${dur.toFixed(2)}s  peak ${peak.toFixed(3)}  rms ${Math.sqrt(sum / Math.max(1, n)).toFixed(3)}${Number.isFinite(peak) ? '' : '  BROKEN'}`);
  }
  return out.join('\n');
}
