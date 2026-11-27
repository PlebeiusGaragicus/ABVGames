// ABV Games core: Nostr-style keys and signatures, in plain JavaScript.
// The same file runs in the browser (games) and in Node (the server), with no
// libraries. It does SHA-256, secp256k1 Schnorr signatures (BIP-340), bech32
// npub/nsec codes (NIP-19) and signed Nostr events (NIP-01).
//
// The maths uses BigInt and is not constant-time. That is fine for signing in
// to a kids' game server; do not reuse it to guard money.

// ---------- bytes ----------
export const hex = b => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export function unhex(s) {
  if (typeof s !== 'string' || s.length % 2 || /[^0-9a-f]/i.test(s)) throw new Error('bad hex');
  const out = new Uint8Array(s.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
  return out;
}
export const utf8 = s => new TextEncoder().encode(s);
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export function randomBytes(n) {
  const b = new Uint8Array(n);
  globalThis.crypto.getRandomValues(b);
  return b;
}

// ---------- SHA-256 ----------
const PRIMES = [];
for (let n = 2; PRIMES.length < 64; n++) if (PRIMES.every(p => n % p)) PRIMES.push(n);
const frac32 = x => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
const SHA_K = Uint32Array.from(PRIMES, p => frac32(Math.cbrt(p)));
const SHA_H = Uint32Array.from(PRIMES.slice(0, 8), p => frac32(Math.sqrt(p)));

export function sha256(bytes) {
  const H = SHA_H.slice();
  const len = bytes.length;
  const pad = new Uint8Array(((len + 9 + 63) >> 6) << 6);
  pad.set(bytes);
  pad[len] = 0x80;
  const dv = new DataView(pad.buffer);
  dv.setUint32(pad.length - 8, Math.floor(len / 0x20000000));
  dv.setUint32(pad.length - 4, (len << 3) >>> 0);
  const w = new Uint32Array(64);
  for (let o = 0; o < pad.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      const s0 = (a >>> 7 | a << 25) ^ (a >>> 18 | a << 14) ^ (a >>> 3);
      const s1 = (b >>> 17 | b << 15) ^ (b >>> 19 | b << 13) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) | 0;
      const S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32);
  const odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setUint32(i * 4, H[i]);
  return out;
}

// ---------- secp256k1 ----------
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const GX = 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n;
const GY = 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n;
const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
function powMod(base, exp, m) {
  let r = 1n; base = mod(base, m);
  while (exp > 0n) { if (exp & 1n) r = r * base % m; base = base * base % m; exp >>= 1n; }
  return r;
}
const inv = a => powMod(a, P - 2n, P);
const toBig = b => BigInt('0x' + (hex(b) || '0'));
const to32 = n => unhex(n.toString(16).padStart(64, '0'));

// Points are Jacobian [X, Y, Z]; null is the point at infinity.
function double(p) {
  if (!p) return null;
  const [X, Y, Z] = p;
  if (Y === 0n) return null;
  const A = X * X % P, B = Y * Y % P, C = B * B % P;
  const D = mod(2n * ((X + B) * (X + B) - A - C));
  const E = 3n * A % P;
  const X3 = mod(E * E - 2n * D);
  return [X3, mod(E * (D - X3) - 8n * C), 2n * Y * Z % P];
}
function add(p, q) {
  if (!p) return q;
  if (!q) return p;
  const [X1, Y1, Z1] = p, [X2, Y2, Z2] = q;
  const Z1Z1 = Z1 * Z1 % P, Z2Z2 = Z2 * Z2 % P;
  const U1 = X1 * Z2Z2 % P, U2 = X2 * Z1Z1 % P;
  const S1 = Y1 * Z2 % P * Z2Z2 % P, S2 = Y2 * Z1 % P * Z1Z1 % P;
  const H = mod(U2 - U1), R = mod(S2 - S1);
  if (H === 0n) return R === 0n ? double(p) : null;
  const HH = H * H % P, HHH = H * HH % P, V = U1 * HH % P;
  const X3 = mod(R * R - HHH - 2n * V);
  return [X3, mod(R * (V - X3) - S1 * HHH), Z1 * Z2 % P * H % P];
}
function mul(p, k) {
  let r = null;
  for (; k > 0n; k >>= 1n) { if (k & 1n) r = add(r, p); p = double(p); }
  return r;
}
function affine(p) {
  if (!p) return null;
  const zi = inv(p[2]), zi2 = zi * zi % P;
  return [p[0] * zi2 % P, p[1] * zi2 % P * zi % P];
}
const G = [GX, GY, 1n];
function liftX(x) {
  if (x >= P) return null;
  const c = mod(x * x % P * x + 7n);
  const y = powMod(c, (P + 1n) / 4n, P);
  if (y * y % P !== c) return null;
  return [x, y & 1n ? P - y : y, 1n];
}

// ---------- Schnorr signatures (BIP-340) ----------
const tagCache = {};
function tagged(tag, ...parts) {
  const t = tagCache[tag] ??= sha256(utf8(tag));
  return sha256(concat(t, t, ...parts));
}
function secretScalar(sk) {
  const d = toBig(typeof sk === 'string' ? unhex(sk) : sk);
  if (d <= 0n || d >= N) throw new Error('bad secret key');
  return d;
}
/** The 32-byte public key (hex) for a 32-byte secret key (hex or bytes). */
export function getPublicKey(sk) {
  return hex(to32(affine(mul(G, secretScalar(sk)))[0]));
}
export function schnorrSign(msg, sk, aux = randomBytes(32)) {
  const d0 = secretScalar(sk);
  const [px, py] = affine(mul(G, d0));
  const d = py & 1n ? N - d0 : d0;
  const t = to32(d ^ toBig(tagged('BIP0340/aux', aux)));
  const k0 = mod(toBig(tagged('BIP0340/nonce', t, to32(px), msg)), N);
  if (k0 === 0n) throw new Error('bad nonce');
  const [rx, ry] = affine(mul(G, k0));
  const k = ry & 1n ? N - k0 : k0;
  const e = mod(toBig(tagged('BIP0340/challenge', to32(rx), to32(px), msg)), N);
  return concat(to32(rx), to32(mod(k + e * d, N)));
}
export function schnorrVerify(sig, msg, pub) {
  try {
    if (sig.length !== 64 || pub.length !== 32) return false;
    const pt = liftX(toBig(pub));
    const r = toBig(sig.subarray(0, 32)), s = toBig(sig.subarray(32));
    if (!pt || r >= P || s >= N) return false;
    const e = mod(toBig(tagged('BIP0340/challenge', sig.subarray(0, 32), pub, msg)), N);
    const R = affine(add(mul(G, s), mul(pt, N - e)));
    return !!R && !(R[1] & 1n) && R[0] === r;
  } catch { return false; }
}

// ---------- npub / nsec (bech32, NIP-19) ----------
const B32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
  }
  return chk >>> 0;
}
const hrpExpand = hrp => [...hrp].map(c => c.charCodeAt(0) >> 5).concat(0, [...hrp].map(c => c.charCodeAt(0) & 31));
function convertBits(data, from, to, pad) {
  let acc = 0, bits = 0;
  const out = [];
  for (const v of data) {
    acc = (acc << from) | v; bits += from;
    while (bits >= to) { bits -= to; out.push((acc >> bits) & ((1 << to) - 1)); }
    acc &= (1 << bits) - 1;
  }
  if (pad && bits) out.push((acc << (to - bits)) & ((1 << to) - 1));
  if (!pad && (bits >= from || acc)) throw new Error('bad padding');
  return out;
}
function bech32Encode(hrp, bytes) {
  const data = convertBits(bytes, 8, 5, true);
  const pm = polymod(hrpExpand(hrp).concat(data, [0, 0, 0, 0, 0, 0])) ^ 1;
  const sum = [0, 1, 2, 3, 4, 5].map(i => (pm >>> (5 * (5 - i))) & 31);
  return hrp + '1' + data.concat(sum).map(v => B32[v]).join('');
}
function bech32Decode(str) {
  str = String(str).trim().toLowerCase();
  const pos = str.lastIndexOf('1');
  if (pos < 1 || str.length - pos < 7) throw new Error('not a key code');
  const hrp = str.slice(0, pos);
  const data = [...str.slice(pos + 1)].map(c => B32.indexOf(c));
  if (data.includes(-1) || polymod(hrpExpand(hrp).concat(data)) !== 1) throw new Error('key code has a typo');
  return { hrp, bytes: Uint8Array.from(convertBits(data.slice(0, -6), 5, 8, false)) };
}
export const npubEncode = pubHex => bech32Encode('npub', unhex(pubHex));
export const nsecEncode = skHex => bech32Encode('nsec', unhex(skHex));
/** Turns an npub, an nsec or 64 hex characters into { type: 'npub' | 'nsec' | 'hex', hex }. */
export function decodeKey(text) {
  const s = String(text || '').trim();
  if (/^[0-9a-f]{64}$/i.test(s)) return { type: 'hex', hex: s.toLowerCase() };
  const { hrp, bytes } = bech32Decode(s);
  if ((hrp !== 'npub' && hrp !== 'nsec') || bytes.length !== 32) throw new Error('not an npub or nsec');
  return { type: hrp, hex: hex(bytes) };
}
export function generateSecretKey() {
  for (;;) {
    const sk = randomBytes(32), d = toBig(sk);
    if (d > 0n && d < N) return hex(sk);
  }
}

// ---------- signed events (NIP-01) ----------
export function eventId(ev) {
  return hex(sha256(utf8(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]))));
}
export function signEvent(ev, skHex) {
  const out = { kind: ev.kind, created_at: ev.created_at ?? Math.floor(Date.now() / 1000), tags: ev.tags ?? [],
    content: ev.content ?? '', pubkey: getPublicKey(skHex) };
  out.id = eventId(out);
  out.sig = hex(schnorrSign(unhex(out.id), skHex));
  return out;
}
export function verifyEvent(ev) {
  try {
    if (!ev || typeof ev !== 'object' || !/^[0-9a-f]{64}$/.test(ev.pubkey) || !/^[0-9a-f]{128}$/.test(ev.sig)) return false;
    if (!Number.isInteger(ev.created_at) || !Number.isInteger(ev.kind) || typeof ev.content !== 'string') return false;
    if (!Array.isArray(ev.tags) || !ev.tags.every(t => Array.isArray(t) && t.every(x => typeof x === 'string'))) return false;
    if (eventId(ev) !== ev.id) return false;
    return schnorrVerify(unhex(ev.sig), unhex(ev.id), unhex(ev.pubkey));
  } catch { return false; }
}
/** The sign-in event kind (the same number Nostr relays use for NIP-42 AUTH). */
export const AUTH_KIND = 22242;

// ---------- player names ----------
// Names are picked, never typed, so nobody can put something rude or private
// in one. The server checks every name against these same lists.
export const NAME_FIRST = ['Brave', 'Bouncy', 'Clever', 'Cosmic', 'Cozy', 'Daring', 'Dizzy', 'Fancy', 'Fizzy', 'Fuzzy',
  'Gentle', 'Giant', 'Giggly', 'Glowing', 'Golden', 'Happy', 'Jazzy', 'Jolly', 'Jumpy', 'Lucky', 'Mighty', 'Minty',
  'Noble', 'Peppy', 'Quick', 'Quiet', 'Rapid', 'Rocket', 'Royal', 'Shiny', 'Silly', 'Sleepy', 'Snappy', 'Sneaky',
  'Sparkly', 'Speedy', 'Sunny', 'Super', 'Swift', 'Tiny', 'Turbo', 'Wiggly', 'Wild', 'Zippy'];
export const NAME_SECOND = ['Badger', 'Bear', 'Beaver', 'Bunny', 'Cobra', 'Dolphin', 'Dragon', 'Eagle', 'Falcon', 'Fox',
  'Frog', 'Gecko', 'Giraffe', 'Hamster', 'Hedgehog', 'Hippo', 'Koala', 'Lemur', 'Lion', 'Llama', 'Lynx', 'Moose',
  'Narwhal', 'Octopus', 'Otter', 'Owl', 'Panda', 'Parrot', 'Penguin', 'Pigeon', 'Puffin', 'Raccoon', 'Robot', 'Shark',
  'Sloth', 'Tiger', 'Toucan', 'Turtle', 'Unicorn', 'Walrus', 'Wizard', 'Wolf', 'Yeti', 'Zebra'];
export const AVATARS = ['🦊', '🐼', '🐸', '🦁', '🐯', '🐨', '🐙', '🦉', '🐧', '🦄', '🐢', '🦖', '🐬', '🦜', '🐝', '🤖',
  '👾', '🚀', '⭐', '🌈', '🍕', '🎸', '⚽', '🎩'];
const pick = list => list[randomBytes(1)[0] % list.length];
export const randomName = () => pick(NAME_FIRST) + pick(NAME_SECOND);
export const randomAvatar = () => pick(AVATARS);
export function validName(name) {
  const m = /^([A-Z][a-z]+)([A-Z][a-z]+)$/.exec(String(name || ''));
  return !!m && NAME_FIRST.includes(m[1]) && NAME_SECOND.includes(m[2]);
}
export const validAvatar = a => AVATARS.includes(a);
