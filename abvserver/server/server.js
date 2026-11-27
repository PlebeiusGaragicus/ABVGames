#!/usr/bin/env node
// ABV Games server: the "post office" for multiplayer games.
//
// One Node script, no npm packages. It does three jobs:
//   1. Sign-in. A player proves they own a Nostr key (npub) by signing a
//      random challenge. There are no usernames or passwords.
//   2. Lobby. Members make a room, join one with a 4-letter code, or get
//      matched with whoever else is waiting for the same game.
//   3. Relay. Messages sent in a room are passed to the other players. The
//      server never reads them and never runs a game.
//
// The server is invite only: a new key can only ask to join, and an admin
// lets it in. See README.md for the message list and the commands.

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyEvent, npubEncode, nsecEncode, decodeKey, getPublicKey, AUTH_KIND,
  validName, validAvatar, randomName, randomAvatar } from '../client/abv-core.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const XDG_DATA = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share');
const DATA = process.env.ABV_DATA || path.join(XDG_DATA, 'abvserver');
const PLAYER_KEY = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'abvgames', 'player.key');
fs.mkdirSync(DATA, { recursive: true, mode: 0o700 });

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}
function writeJson(file, value) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, file);
}
const log = (...a) => console.log(new Date().toISOString(), ...a);

// ---------- settings ----------
// config.json in the data folder overrides these. Environment variables
// (ABV_PORT, ABV_HOST, ABV_OPEN) override the file.
const config = {
  name: 'ABV Games',
  port: 4790,
  host: '127.0.0.1',     // keep it on localhost; Caddy or nginx faces the internet
  open: false,           // true lets every key in without an invite (local testing)
  admins: [],            // npubs that are always admins
  games: '*',            // '*' or a list of game ids this server will host
  origins: '*',          // '*' or a list of web origins allowed to connect ("null" lets games opened from a file in)
  adminOrigins: '*',     // '*' or the web origins whose pages may use admin powers (keep games out of this list)
  trustProxy: false,     // true when a reverse proxy sets X-Forwarded-For
  maxPlayers: 8,         // biggest room
  passkey: null,         // { rpId: 'example.com', origins: ['https://example.com'] } turns on passkey sign-in
  ...readJson(path.join(DATA, 'config.json'), {}),
};
if (process.env.ABV_PORT) config.port = Number(process.env.ABV_PORT);
if (process.env.ABV_HOST) config.host = process.env.ABV_HOST;
if (process.env.ABV_OPEN) config.open = process.env.ABV_OPEN === '1';
const PASSKEY_ID = /^pk[0-9a-f]{62}$/;
const CONFIG_ADMINS = new Set(config.admins.map(a => { try { return PASSKEY_ID.test(a) ? a : decodeKey(a).hex; } catch { return null; } }).filter(Boolean));
// Passkeys only work for pages on a real web address (the rpId), so they are
// off until config.json names one. Games opened from file:// use Nostr keys.
const PASSKEY = config.passkey?.rpId ? { rpId: String(config.passkey.rpId), rpName: config.passkey.rpName || config.name,
  origins: (config.passkey.origins || (Array.isArray(config.origins) ? config.origins : [])).filter(o => o !== 'null') } : null;

const MAX_MSG = 16 * 1024;        // biggest message, in bytes
const RATE = 40, BURST = 80;      // messages per second, per player
const MAX_CONNS = 2000, MAX_PER_IP = 24, MAX_ROOMS = 500, MAX_REQUESTS = 300;
const GRACE_MS = Number(process.env.ABV_GRACE_MS) || 45_000;   // how long a dropped player keeps their seat
const IDLE_ROOM_MS = 30 * 60_000;
const AUTH_MS = PASSKEY ? 5 * 60_000 : 15_000;   // a passkey needs a tap, so those servers wait longer
const SESSION_MS = 30 * 24 * 3600_000;
const GAME_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const CODE_LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';   // no vowels, so a room code never spells a word

// ---------- members ----------
const STORE_FILE = path.join(DATA, 'store.json');
// A player's account key ("pub" below) is their Nostr public key in hex, or
// "pk" + a hash of their passkey's id. Either way the first 10 characters are
// the short player id that games see.
const store = { members: {}, requests: {}, blocked: {}, passkeys: {}, sessions: {}, ...readJson(STORE_FILE, {}) };
const save = () => writeJson(STORE_FILE, store);
const idOf = pub => pub.slice(0, 10);
const labelOf = pub => PASSKEY_ID.test(pub) ? `passkey:${idOf(pub)}` : npubEncode(pub);
const credIndex = new Map(Object.entries(store.passkeys).map(([pub, rec]) => [rec.cred, pub]));
const b64u = buf => Buffer.from(buf).toString('base64url');
const unb64u = text => Buffer.from(String(text || ''), 'base64url');
const sha256 = data => crypto.createHash('sha256').update(data).digest();
const isAdmin = pub => CONFIG_ADMINS.has(pub) || store.members[pub]?.role === 'admin';
// Admin powers only count on a page from an admin origin, so a game (which
// runs on its own address) can never act as the admin, even when the admin
// signs in inside it.
const adminHere = conn => !!conn.pub && isAdmin(conn.pub) &&
  (config.adminOrigins === '*' || config.adminOrigins.includes(conn.origin));

const byPub = new Map();     // pub -> live connection
const conns = new Set();
const ipCount = new Map();
const rooms = new Map();     // code -> room
const seats = new Map();     // pub -> room the player has a seat in
const requestTimes = new Map();
const passkeyTimes = new Map();

function personView(pub, rec) {
  return { pub, npub: labelOf(pub), id: idOf(pub), passkey: PASSKEY_ID.test(pub), name: rec.name, avatar: rec.avatar, note: rec.note || '',
    at: rec.at || rec.added || 0, role: isAdmin(pub) ? 'admin' : rec.role || 'member',
    online: byPub.has(pub), room: seats.get(pub)?.code || null };
}

function resolvePub(arg) {
  const s = String(arg || '').trim();
  if (!s) throw new Error('Say which player: an npub, or the start of their id.');
  if (s === 'me') return getPublicKey(fs.readFileSync(PLAYER_KEY, 'utf8').trim());
  if (/^(npub1|nsec1)/i.test(s) || /^[0-9a-f]{64}$/i.test(s)) {
    const k = decodeKey(s);
    if (k.type === 'nsec') throw new Error('That is a SECRET key (nsec). Never share it. Use the npub instead.');
    return k.hex;
  }
  if (PASSKEY_ID.test(s)) return s;
  const want = s.toLowerCase().replace(/^passkey:/, '');
  const all = [...new Set([...Object.keys(store.requests), ...Object.keys(store.members), ...Object.keys(store.blocked), ...Object.keys(store.passkeys)])];
  const rec = p => store.requests[p] || store.members[p] || {};
  const hits = all.filter(p => (want.length >= 4 && p.startsWith(want)) || rec(p).name?.toLowerCase() === want);
  if (hits.length === 1) return hits[0];
  throw new Error(hits.length ? `"${s}" matches ${hits.length} players. Use the npub.` : `Nobody matches "${s}".`);
}

// Everything an admin can do, used by the admin page, the command line and
// the local HTTP door alike.
function adminAction(cmd, arg, extra) {
  const now = Date.now();
  if (cmd === 'list') {
    return {
      server: { name: config.name, open: config.open, online: byPub.size },
      requests: Object.entries(store.requests).map(([p, r]) => personView(p, r)).sort((a, b) => a.at - b.at),
      members: Object.entries(store.members).map(([p, r]) => personView(p, r)).sort((a, b) => a.name.localeCompare(b.name)),
      blocked: Object.keys(store.blocked).map(p => ({ pub: p, npub: labelOf(p), id: idOf(p) })),
      rooms: [...rooms.values()].map(roomView),
    };
  }
  const pub = resolvePub(arg);
  const member = () => store.members[pub] ??= { name: randomName(), avatar: randomAvatar(), added: now };
  let said;
  if (cmd === 'approve' || cmd === 'invite') {
    const req = store.requests[pub];
    if (cmd === 'approve' && !req) throw new Error('That player has not asked to join. Use "invite" to add them anyway.');
    delete store.blocked[pub];
    const m = member();
    if (req) Object.assign(m, { name: req.name, avatar: req.avatar, note: req.note });
    if (extra && validName(extra)) m.name = extra;
    delete store.requests[pub];
    said = `${m.name} is in.`;
  } else if (cmd === 'deny') {
    if (!store.requests[pub]) throw new Error('That player has not asked to join.');
    delete store.requests[pub];
    said = 'Request removed.';
  } else if (cmd === 'remove') {
    if (!store.members[pub]) throw new Error('That player is not a member.');
    said = `${store.members[pub].name} is no longer a member.`;
    delete store.members[pub];
  } else if (cmd === 'block') {
    delete store.members[pub]; delete store.requests[pub];
    for (const [h, sess] of Object.entries(store.sessions)) if (sess.a === pub) delete store.sessions[h];
    store.blocked[pub] = now;
    said = 'Blocked.';
  } else if (cmd === 'unblock') {
    delete store.blocked[pub];
    said = 'Unblocked.';
  } else if (cmd === 'admin') {
    delete store.blocked[pub]; delete store.requests[pub];
    member().role = 'admin';
    said = `${store.members[pub].name} is now an admin.`;
  } else if (cmd === 'unadmin') {
    if (store.members[pub]) delete store.members[pub].role;
    said = 'No longer an admin.';
  } else throw new Error(`Unknown command "${cmd}".`);
  save();
  log('admin', cmd, idOf(pub));
  const conn = byPub.get(pub);
  if (conn) {
    if (store.blocked[pub]) { send(conn, { t: 'error', code: 'blocked', msg: 'This key is not allowed here.' }); closeConn(conn, 4003); }
    else refresh(conn, cmd === 'deny');
  }
  for (const c of conns) if (c.member && adminHere(c)) send(c, { t: 'admin-update' });
  return { ok: true, said, npub: labelOf(pub) };
}

// ---------- WebSocket plumbing (RFC 6455, text frames only) ----------
function frame(op, payload) {
  const len = payload.length;
  let head;
  if (len < 126) head = Buffer.from([0x80 | op, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | op; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  return Buffer.concat([head, payload]);
}
function raw(conn, buf) {
  if (conn.closed) return;
  if (conn.socket.writableLength > 1024 * 1024) return closeConn(conn, 1008);   // too far behind
  conn.socket.write(buf);
}
const send = (conn, obj) => raw(conn, frame(1, Buffer.from(JSON.stringify(obj))));
const fail = (conn, code, msg, re) => send(conn, { t: 'error', code, msg, re });

function closeConn(conn, code = 1000) {
  if (conn.closed) return;
  conn.closed = true;
  try {
    const b = Buffer.alloc(2); b.writeUInt16BE(code);
    conn.socket.write(frame(8, b));
    conn.socket.end();
  } catch { /* already gone */ }
  setTimeout(() => conn.socket.destroy(), 1000).unref();
  onClose(conn);
}

function onData(conn, chunk) {
  conn.buf = conn.buf.length ? Buffer.concat([conn.buf, chunk]) : chunk;
  while (!conn.closed) {
    const b = conn.buf;
    if (b.length < 2) return;
    const fin = b[0] & 0x80, op = b[0] & 0x0f;
    let len = b[1] & 0x7f, off = 2;
    if ((b[0] & 0x70) || !(b[1] & 0x80)) return closeConn(conn, 1002);   // browsers always mask
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) {
      if (b.length < 10) return;
      const big = b.readBigUInt64BE(2);
      if (big > BigInt(MAX_MSG)) return closeConn(conn, 1009);
      len = Number(big); off = 10;
    }
    if (len > MAX_MSG) return closeConn(conn, 1009);
    if (b.length < off + 4 + len) return;
    const payload = Buffer.allocUnsafe(len);
    for (let i = 0; i < len; i++) payload[i] = b[off + 4 + i] ^ b[off + (i & 3)];
    conn.buf = b.subarray(off + 4 + len);
    if (op >= 8) {
      if (!fin || len > 125) return closeConn(conn, 1002);
      if (op === 8) return closeConn(conn, 1000);
      if (op === 9) raw(conn, frame(10, payload));
      if (op === 10) conn.alive = true;
    } else if (op === 0) {
      if (!conn.frag) return closeConn(conn, 1002);
      conn.frag.push(payload); conn.fragLen += len;
      if (conn.fragLen > MAX_MSG) return closeConn(conn, 1009);
      if (fin) { const whole = Buffer.concat(conn.frag); conn.frag = null; onText(conn, whole); }
    } else if (op === 1) {
      if (conn.frag) return closeConn(conn, 1002);
      if (fin) onText(conn, payload); else { conn.frag = [payload]; conn.fragLen = len; }
    } else return closeConn(conn, 1003);   // no binary
  }
}

function originOk(origin) {
  if (config.origins === '*' || !origin) return true;
  return config.origins.includes(origin);
}
function clientIp(req) {
  const fwd = config.trustProxy && req.headers['x-forwarded-for'];
  return (fwd ? String(fwd).split(',').pop().trim() : req.socket.remoteAddress) || '?';
}

function onUpgrade(req, socket, head) {
  const refuse = (code, why) => socket.end(`HTTP/1.1 ${code} ${why}\r\nConnection: close\r\n\r\n`);
  const key = req.headers['sec-websocket-key'];
  if (new URL(req.url, 'http://x').pathname !== '/ws' || String(req.headers.upgrade).toLowerCase() !== 'websocket' || !key)
    return refuse(400, 'Bad Request');
  if (!originOk(req.headers.origin)) return refuse(403, 'Forbidden');
  const ip = clientIp(req);
  if (conns.size >= MAX_CONNS || (ipCount.get(ip) || 0) >= MAX_PER_IP) return refuse(429, 'Too Many Requests');
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  socket.setNoDelay(true);
  const conn = { socket, ip, origin: String(req.headers.origin || ''), buf: Buffer.alloc(0), frag: null, fragLen: 0, closed: false, alive: true, born: Date.now(),
    challenge: crypto.randomBytes(16).toString('hex'), pub: null, id: null, member: false, room: null, tries: 0,
    tokens: BURST, tick: Date.now(), drops: 0 };
  conns.add(conn);
  ipCount.set(ip, (ipCount.get(ip) || 0) + 1);
  socket.on('data', chunk => onData(conn, chunk));
  socket.on('error', () => socket.destroy());
  socket.on('close', () => { if (!conn.closed) { conn.closed = true; onClose(conn); } });
  send(conn, { t: 'challenge', challenge: conn.challenge, server: config.name,
    passkey: PASSKEY ? { rpId: PASSKEY.rpId, rpName: PASSKEY.rpName } : undefined });
  if (head?.length) onData(conn, head);
}

function onClose(conn) {
  conns.delete(conn);
  const n = (ipCount.get(conn.ip) || 1) - 1;
  if (n > 0) ipCount.set(conn.ip, n); else ipCount.delete(conn.ip);
  if (conn.pub && byPub.get(conn.pub) === conn) {
    byPub.delete(conn.pub);
    seatAway(conn);
  }
}

// ---------- messages ----------
function onText(conn, buf) {
  const now = Date.now();
  conn.tokens = Math.min(BURST, conn.tokens + (now - conn.tick) * RATE / 1000);
  conn.tick = now;
  if (conn.tokens < 1) {
    if (++conn.drops > 400) return closeConn(conn, 1008);
    if (conn.drops % 40 === 1) fail(conn, 'slow', 'Too many messages. Slow down a little.');
    return;
  }
  conn.tokens -= 1;
  let m;
  try { m = JSON.parse(buf.toString('utf8')); } catch { return fail(conn, 'bad-message', 'That message was not JSON.'); }
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return fail(conn, 'bad-message', 'Every message needs a "t".');
  const table = !conn.pub ? SIGNIN : conn.member ? MEMBER : PENDING;
  const handler = Object.hasOwn(table, m.t) ? table[m.t] : null;
  if (!handler) return fail(conn, conn.pub && !conn.member ? 'not-member' : 'unknown', `Can't do "${m.t}" right now.`, m.n);
  try { handler(conn, m); } catch (err) { fail(conn, 'failed', err.message, m.n); }
}

function onAuth(conn, m) {
  const ev = m.event;
  const bad = why => { fail(conn, 'auth', why); closeConn(conn, 4000); };
  if (!verifyEvent(ev) || ev.kind !== AUTH_KIND) return bad('The signature does not check out.');
  if (Math.abs(Date.now() / 1000 - ev.created_at) > 600) return bad('Your clock is too far off.');
  if (ev.tags.find(t => t[0] === 'challenge')?.[1] !== conn.challenge) return bad('Wrong challenge.');
  if (attach(conn, ev.pubkey, m)) refresh(conn);
}

// The connection now belongs to this account. An older connection for the
// same account is closed: one seat per player.
function attach(conn, pub, m) {
  conn.game = GAME_RE.test(m?.game || '') ? m.game : '';   // which game this page is; a seat in another game is given up
  if (store.blocked[pub]) { fail(conn, 'blocked', 'This key is not allowed here.'); closeConn(conn, 4003); return false; }
  const old = byPub.get(pub);
  conn.pub = pub;
  conn.id = idOf(pub);
  byPub.set(pub, conn);
  if (old) { fail(old, 'replaced', 'You signed in somewhere else.'); closeConn(old, 4001); }
  return true;
}

// ---------- passkeys (WebAuthn) ----------
// A passkey lives in the device (Face ID, Touch ID, a PIN). The page never
// sees a secret; the device signs our challenge and we check the signature
// against the public key saved when the passkey was made.
function passkeyTry(conn) {
  if (!PASSKEY) throw new Error('This server does not use passkeys.');
  if (++conn.tries > 8) { closeConn(conn, 1008); throw new Error('Too many tries.'); }
}
function checkClientData(conn, text, type) {
  const rawBytes = unb64u(text);
  const cd = JSON.parse(rawBytes.toString('utf8'));
  if (cd.type !== type) throw new Error('That was the wrong kind of passkey answer.');
  if (cd.challenge !== b64u(Buffer.from(conn.challenge))) throw new Error('The passkey answered an old question. Try again.');
  if (!PASSKEY.origins.includes(cd.origin) || cd.crossOrigin === true) throw new Error('This page is not allowed to sign in here.');
  return rawBytes;
}
function checkAuthData(text) {
  const ad = unb64u(text);
  if (ad.length < 37 || !ad.subarray(0, 32).equals(sha256(PASSKEY.rpId))) throw new Error('That passkey is for another site.');
  if (!(ad[32] & 0x01)) throw new Error('The passkey did not confirm you are there.');
  return ad;
}
const PASSKEY_ALGS = { '-7': 'ec', '-8': 'ed25519', '-257': 'rsa' };
function passkeyKey(spki, alg) {
  const key = crypto.createPublicKey({ key: unb64u(spki), format: 'der', type: 'spki' });
  if (key.asymmetricKeyType !== PASSKEY_ALGS[alg]) throw new Error('This kind of passkey is not supported.');
  if (alg === -7 && key.asymmetricKeyDetails.namedCurve !== 'prime256v1') throw new Error('This kind of passkey is not supported.');
  return key;
}
function startSession(conn) {   // lets the page reconnect after a wifi blip without another passkey tap
  const token = crypto.randomBytes(32).toString('base64url');
  const mine = Object.entries(store.sessions).filter(([, v]) => v.a === conn.pub).sort((a, b) => a[1].x - b[1].x);
  for (const [h] of mine.slice(0, Math.max(0, mine.length - 9))) delete store.sessions[h];
  store.sessions[sha256(token).toString('hex')] = { a: conn.pub, x: Date.now() + SESSION_MS };
  save();
  send(conn, { t: 'session', token });
}

function onPasskeyRegister(conn, m) {
  passkeyTry(conn);
  checkClientData(conn, m.client, 'webauthn.create');
  const ad = checkAuthData(m.auth);
  const cred = unb64u(m.id);
  if (!(ad[32] & 0x40) || ad.length < 55 || !ad.subarray(55, 55 + ad.readUInt16BE(53)).equals(cred) || cred.length < 8 || cred.length > 1023)
    throw new Error('That passkey answer does not add up.');
  const alg = Number(m.alg);
  passkeyKey(m.spki, alg);
  const pub = 'pk' + sha256(cred).toString('hex').slice(0, 62);
  if (store.passkeys[pub]) throw new Error('That passkey is already here. Use "Sign in" instead.');
  const times = (passkeyTimes.get(conn.ip) || []).filter(t => t > Date.now() - 3600_000);
  if (times.length >= 10 || Object.keys(store.passkeys).length >= 5000) throw new Error('Too many new players from here. Try again later.');
  passkeyTimes.set(conn.ip, [...times, Date.now()]);
  store.passkeys[pub] = { cred: b64u(cred), spki: b64u(unb64u(m.spki)), alg, count: ad.readUInt32BE(33), at: Date.now() };
  credIndex.set(store.passkeys[pub].cred, pub);
  save();
  log('passkey', idOf(pub));
  if (!attach(conn, pub, m)) return;
  startSession(conn);
  // The name picked while making the passkey doubles as the request to join.
  if (validName(m.name) && validAvatar(m.avatar) && !store.members[pub]) {
    if (config.open || isAdmin(pub)) store.members[pub] = { name: m.name, avatar: m.avatar, added: Date.now() };
    else return onRequest(conn, m);
    save();
  }
  refresh(conn);
}

function onPasskeyAuth(conn, m) {
  passkeyTry(conn);
  const pub = credIndex.get(b64u(unb64u(m.id)));
  const rec = pub && store.passkeys[pub];
  if (!rec) return fail(conn, 'unknown-passkey', 'This server does not know that passkey. Are you new here?', m.n);
  const client = checkClientData(conn, m.client, 'webauthn.get');
  const ad = checkAuthData(m.auth);
  const signed = Buffer.concat([ad, sha256(client)]);
  if (!crypto.verify(rec.alg === -8 ? null : 'sha256', signed, passkeyKey(rec.spki, rec.alg), unb64u(m.sig)))
    throw new Error('The passkey signature does not check out.');
  const count = ad.readUInt32BE(33);
  if (count && rec.count && count <= rec.count) throw new Error('That passkey looks like a copy.');
  if (count !== rec.count) { rec.count = count; save(); }
  if (!attach(conn, pub, m)) return;
  startSession(conn);
  refresh(conn);
}

function onSession(conn, m) {
  const hash = sha256(String(m.token || '')).toString('hex');
  const sess = Object.hasOwn(store.sessions, hash) ? store.sessions[hash] : null;
  if (!sess || sess.x < Date.now()) return fail(conn, 'session', 'Please sign in again.', m.n);
  if (attach(conn, sess.a, m)) refresh(conn);
}
const SIGNIN = { auth: onAuth, 'pk-register': onPasskeyRegister, 'pk-auth': onPasskeyAuth, session: onSession };

// Tells a signed-in connection where it stands: a member (welcome) or still
// waiting for an invite (pending). Called again whenever that changes.
function refresh(conn, denied = false) {
  const pub = conn.pub;
  if (!store.members[pub] && (config.open || isAdmin(pub))) {
    store.members[pub] = { name: randomName(), avatar: randomAvatar(), added: Date.now() };
    save();
  }
  const m = store.members[pub];
  conn.member = !!m;
  if (!m) {
    const room = seats.get(pub);
    if (room) removePlayer(room, conn.id, 'gone');
    const req = store.requests[pub];
    return send(conn, { t: 'pending', id: conn.id, npub: labelOf(pub), requested: !!req, denied,
      name: req?.name, avatar: req?.avatar, server: config.name });
  }
  let room = seats.get(pub);
  if (room && room.players.get(conn.id).conn !== conn && room.game !== conn.game) {
    // Their seat is in a different game (they closed that one and opened this one).
    room.players.get(conn.id).conn = null;
    removePlayer(room, conn.id, 'gone');
    room = null;
  }
  send(conn, { t: 'welcome', id: conn.id, npub: labelOf(pub), name: m.name, avatar: m.avatar, admin: adminHere(conn),
    server: config.name, room: room?.code || null });
  const p = room?.players.get(conn.id);
  if (p && p.conn !== conn) {   // they dropped out and came back: give them their seat again
    clearTimeout(p.timer);
    Object.assign(p, { conn, away: false, timer: null });
    conn.room = room;
    if (room.players.get(room.host)?.away) room.host = p.id;
    announce(room, 'back', p.id);
  }
}

function onRequest(conn, m) {
  if (!validName(m.name) || !validAvatar(m.avatar)) throw new Error('Pick a name and a picture first.');
  const fresh = !store.requests[conn.pub];
  if (fresh) {
    if (Object.keys(store.requests).length >= MAX_REQUESTS) throw new Error('The waiting list is full. Try again later.');
    const times = (requestTimes.get(conn.ip) || []).filter(t => t > Date.now() - 3600_000);
    if (times.length >= 5) throw new Error('Too many requests from here. Try again later.');
    requestTimes.set(conn.ip, [...times, Date.now()]);
  }
  const note = String(m.note || '').replace(/[^\p{L}\p{N} .,'!?-]/gu, '').slice(0, 40);
  store.requests[conn.pub] = { name: m.name, avatar: m.avatar, note, at: Date.now() };
  save();
  log('request', conn.id, m.name);
  refresh(conn);
  for (const c of conns) if (c.member && adminHere(c)) send(c, { t: 'admin-update' });
}

function onProfile(conn, m) {
  if (!validName(m.name) || !validAvatar(m.avatar)) throw new Error('Pick a name and a picture from the lists.');
  Object.assign(store.members[conn.pub], { name: m.name, avatar: m.avatar });
  save();
  send(conn, { t: 'profile', name: m.name, avatar: m.avatar });
  const p = conn.room?.players.get(conn.id);
  if (p) { p.name = m.name; p.avatar = m.avatar; announce(conn.room, 'profile', p.id); }
}

// ---------- rooms ----------
function roomView(room) {
  return { code: room.code, game: room.game, mode: room.mode, max: room.max, public: room.public, locked: room.locked,
    host: room.host, players: [...room.players.values()].map(p => ({ id: p.id, name: p.name, avatar: p.avatar, away: p.away })) };
}
function announce(room, why, who) {
  room.last = Date.now();
  const buf = frame(1, Buffer.from(JSON.stringify({ t: 'room', why, who, room: roomView(room) })));
  for (const p of room.players.values()) if (p.conn) raw(p.conn, buf);
}
function pickHost(room) {
  const all = [...room.players.values()];
  room.host = (all.find(p => !p.away) || all[0]).id;
}
function addPlayer(room, conn) {
  const m = store.members[conn.pub];
  room.players.set(conn.id, { id: conn.id, pub: conn.pub, name: m.name, avatar: m.avatar, conn, away: false, timer: null });
  seats.set(conn.pub, room);
  conn.room = room;
  announce(room, 'join', conn.id);
}
function removePlayer(room, id, why) {
  const p = room.players.get(id);
  if (!p) return;
  clearTimeout(p.timer);
  room.players.delete(id);
  seats.delete(p.pub);
  if (p.conn) { p.conn.room = null; send(p.conn, { t: 'room', why, who: id, room: null }); }
  if (!room.players.size) return void rooms.delete(room.code);
  if (room.host === id) pickHost(room);
  announce(room, why, id);
}
function seatAway(conn) {
  const room = conn.room, p = room?.players.get(conn.id);
  if (!p || p.conn !== conn) return;
  p.conn = null; p.away = true;
  p.timer = setTimeout(() => removePlayer(room, p.id, 'gone'), GRACE_MS);
  if (room.host === p.id) pickHost(room);
  announce(room, 'away', p.id);
}
function newRoom(conn, m, isPublic) {
  if (rooms.size >= MAX_ROOMS) throw new Error('The server is full right now. Try again soon.');
  let code;
  do { code = Array.from(crypto.randomBytes(4), b => CODE_LETTERS[b % CODE_LETTERS.length]).join(''); } while (rooms.has(code));
  const room = { code, game: m.game, mode: m.mode || '', max: m.max, public: isPublic, locked: false, host: conn.id,
    players: new Map(), last: Date.now() };
  rooms.set(code, room);
  addPlayer(room, conn);
}
function checkGame(m) {
  if (!GAME_RE.test(m.game || '') || (config.games !== '*' && !config.games.includes(m.game)))
    throw new Error('This server does not host that game.');
  if (m.mode != null && !GAME_RE.test(m.mode)) throw new Error('Bad game mode.');
  m.max = Math.max(2, Math.min(config.maxPlayers, Math.floor(Number(m.max)) || config.maxPlayers));
}
const leaveRoom = conn => { if (conn.room) removePlayer(conn.room, conn.id, 'leave'); };

const MEMBER = {
  profile: onProfile,
  create(conn, m) {
    checkGame(m);
    leaveRoom(conn);
    newRoom(conn, m, false);
    send(conn, { t: 'ok', re: m.n });
  },
  join(conn, m) {
    const room = rooms.get(String(m.code || '').trim().toUpperCase());
    if (!room || (m.game && room.game !== m.game)) {
      // Guessing codes to walk into strangers' rooms gets slow very quickly.
      const now = Date.now();
      conn.misses = (conn.misses || []).filter(t => t > now - 60_000);
      if (conn.misses.length >= 8) return fail(conn, 'slow', 'Too many wrong codes. Wait a minute and try again.', m.n);
      conn.misses.push(now);
      return fail(conn, 'no-room', "Can't find that room. Check the code.", m.n);
    }
    if (conn.room !== room) {
      if (room.locked) return fail(conn, 'locked', 'That game has already started.', m.n);
      if (room.players.size >= room.max) return fail(conn, 'full', 'That room is full.', m.n);
      leaveRoom(conn);
      addPlayer(room, conn);
    } else send(conn, { t: 'room', why: 'sync', who: conn.id, room: roomView(room) });
    send(conn, { t: 'ok', re: m.n });
  },
  quick(conn, m) {
    checkGame(m);
    leaveRoom(conn);
    const room = [...rooms.values()].find(r => r.public && !r.locked && r.game === m.game && r.mode === (m.mode || '') &&
      r.max === m.max && r.players.size < r.max);
    if (room) addPlayer(room, conn); else newRoom(conn, m, true);
    send(conn, { t: 'ok', re: m.n });
  },
  leave(conn, m) { leaveRoom(conn); send(conn, { t: 'ok', re: m.n }); },
  lock(conn, m) {   // the host locks the room when the game starts, so nobody new wanders in
    const room = conn.room;
    if (!room || room.host !== conn.id) return fail(conn, 'not-host', 'Only the host can do that.', m.n);
    room.locked = !!m.locked;
    announce(room, 'lock', conn.id);
  },
  msg(conn, m) {
    const room = conn.room;
    if (!room) return;
    room.last = Date.now();
    const buf = frame(1, Buffer.from(JSON.stringify({ t: 'msg', from: conn.id, d: m.d })));
    if (m.to != null) { const p = room.players.get(m.to); if (p?.conn) raw(p.conn, buf); }
    else for (const p of room.players.values()) if (p.conn && p.conn !== conn) raw(p.conn, buf);
  },
  admin(conn, m) {
    if (!adminHere(conn)) return fail(conn, 'not-admin', isAdmin(conn.pub) ? 'Admin powers only work on the admin page.' : 'Only an admin can do that.', m.n);
    send(conn, { t: 'admin', re: m.n, cmd: m.cmd, data: adminAction(String(m.cmd), m.arg, m.extra) });
  },
};
const PENDING = { request: onRequest };

// ---------- HTTP ----------
const LOCAL_TOKEN_FILE = path.join(DATA, 'local-token');
function localToken() {
  try { return fs.readFileSync(LOCAL_TOKEN_FILE, 'utf8').trim(); } catch { /* make one */ }
  const t = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(LOCAL_TOKEN_FILE, t + '\n', { mode: 0o600 });
  return t;
}
const FILES = {
  '/admin': ['web/admin.html', 'text/html; charset=utf-8'],
  '/admin.js': ['web/admin.js', 'text/javascript; charset=utf-8'],
  '/abv-core.js': ['client/abv-core.js', 'text/javascript; charset=utf-8'],
  '/abv-net.js': ['client/abv-net.js', 'text/javascript; charset=utf-8'],
  '/abv-lobby.js': ['client/abv-lobby.js', 'text/javascript; charset=utf-8'],
};
function onRequestHttp(req, res) {
  const url = new URL(req.url, 'http://x');
  const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(body)); };
  if (req.method === 'GET' && url.pathname === '/')
    return json(200, { ok: true, name: config.name, inviteOnly: !config.open, online: byPub.size, rooms: rooms.size });
  if (req.method === 'GET' && FILES[url.pathname]) {
    const [file, type] = FILES[url.pathname];
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache', 'access-control-allow-origin': '*',
      'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" });
    return res.end(fs.readFileSync(path.join(ROOT, file)));
  }
  // The command line talks to a running server through this door. It only
  // opens for this computer, with the secret token from the data folder.
  if (req.method === 'POST' && url.pathname.startsWith('/local/')) {
    const loop = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
    const given = Buffer.from(String(req.headers['x-abv-token'] || '')), want = Buffer.from(localToken());
    if (!loop || req.headers['x-forwarded-for'] || given.length !== want.length || !crypto.timingSafeEqual(given, want))
      return json(403, { error: 'no' });
    let body = '';
    req.on('data', c => { body += c; if (body.length > 10_000) req.destroy(); });
    req.on('end', () => {
      try {
        const { arg, extra } = JSON.parse(body || '{}');
        json(200, adminAction(url.pathname.slice(7), arg, extra));
      } catch (err) { json(400, { error: err.message }); }
    });
    return;
  }
  json(404, { error: 'not found' });
}

function serve() {
  const server = http.createServer(onRequestHttp);
  server.on('upgrade', onUpgrade);
  server.on('error', err => { console.error(err.code === 'EADDRINUSE' ? `Port ${config.port} is already in use.` : err.message); process.exit(1); });
  server.listen(config.port, config.host, () => {
    localToken();
    fs.writeFileSync(path.join(DATA, 'server.pid'), String(process.pid));
    log(`${config.name} server on ${config.host}:${config.port}, ${config.open ? 'OPEN to everyone' : 'invite only'}, ` +
      `${PASSKEY ? 'passkeys for ' + PASSKEY.rpId : 'no passkeys'}, data in ${DATA}`);
  });
  setInterval(() => {
    const now = Date.now();
    for (const conn of conns) {
      if (!conn.alive || (!conn.pub && now - conn.born > AUTH_MS)) { conn.socket.destroy(); continue; }
      conn.alive = false;
      raw(conn, frame(9, Buffer.alloc(0)));
    }
    for (const [ip, times] of requestTimes) if (times.every(t => t < now - 3600_000)) requestTimes.delete(ip);
    for (const [ip, times] of passkeyTimes) if (times.every(t => t < now - 3600_000)) passkeyTimes.delete(ip);
    for (const [h, sess] of Object.entries(store.sessions)) if (sess.x < now) delete store.sessions[h];
    // A passkey that never asked to join is forgotten after a week.
    for (const [pub, rec] of Object.entries(store.passkeys)) {
      if (rec.at > now - 7 * 24 * 3600_000 || store.members[pub] || store.requests[pub] || store.blocked[pub] || byPub.has(pub)) continue;
      credIndex.delete(rec.cred);
      delete store.passkeys[pub];
    }
    for (const room of rooms.values()) {
      if (now - room.last < IDLE_ROOM_MS) continue;
      for (const id of [...room.players.keys()]) removePlayer(room, id, 'closed');
    }
  }, 25_000).unref();
  const quit = () => { try { fs.unlinkSync(path.join(DATA, 'server.pid')); } catch { /* fine */ } process.exit(0); };
  process.on('SIGINT', quit);
  process.on('SIGTERM', quit);
}

// ---------- command line ----------
const HELP = `ABV Games server

  serve                 run the server (bin/abvserver start does this in the background)
  list                  who is waiting, who is a member, which rooms are open
  approve <player>      let in someone who asked to join
  invite <npub> [Name]  add a player who has not asked yet
  deny <player>         throw away a request
  remove <player>       take a member out again
  block <player>        never let this key in      (unblock undoes it)
  admin <player>        make a member an admin     (unadmin undoes it)
  whoami                show this computer's player key

<player> is an npub, a player id (or its first letters), a player name, or "me".`;

async function cli(cmd, arg, extra) {
  if (cmd === 'help' || cmd === '--help' || cmd === '-h') return console.log(HELP);
  if (cmd === 'whoami') {
    const sk = fs.readFileSync(arg || PLAYER_KEY, 'utf8').trim();
    console.log(`npub (public, fine to share):  ${npubEncode(getPublicKey(sk))}`);
    if (SECRET) console.log(`nsec (SECRET, never share):     ${nsecEncode(sk)}`);
    else console.log('Add --secret to also print the secret key, for moving to another device.');
    return;
  }
  let out;
  try {
    const res = await fetch(`http://127.0.0.1:${config.port}/local/${cmd}`, { method: 'POST',
      headers: { 'x-abv-token': localToken() }, body: JSON.stringify({ arg, extra }) });
    out = await res.json();
  } catch {
    try { out = adminAction(cmd, arg, extra); } catch (err) { out = { error: err.message }; }   // server is not running: edit the file
  }
  if (out.error) { console.error(out.error); process.exit(1); }
  if (cmd !== 'list') return console.log(out.said, out.npub || '');
  const row = p => `  ${p.avatar || '  '} ${(p.name || '').padEnd(18)} ${p.id}  ${p.online ? 'online ' : '       '}${p.role === 'admin' ? 'admin ' : ''}${p.room ? 'in ' + p.room + ' ' : ''}${p.note ? '"' + p.note + '"' : ''}`;
  console.log(`${out.server.name}: ${out.server.open ? 'OPEN to everyone' : 'invite only'}, ${out.server.online} online\n`);
  console.log(`Asking to join (${out.requests.length}):`); out.requests.forEach(p => console.log(row(p)));
  console.log(`\nMembers (${out.members.length}):`); out.members.forEach(p => console.log(row(p)));
  if (out.blocked.length) console.log(`\nBlocked: ${out.blocked.map(p => p.id).join(', ')}`);
  console.log(`\nRooms (${out.rooms.length}):`);
  out.rooms.forEach(r => console.log(`  ${r.code}  ${r.game.padEnd(12)} ${r.players.map(p => p.name).join(', ')}${r.locked ? '  (playing)' : ''}`));
}

const SECRET = process.argv.includes('--secret');
const [cmd = 'serve', arg, extra] = process.argv.slice(2).filter(a => a !== '--secret');
if (cmd === 'serve') serve(); else await cli(cmd, arg, extra);
