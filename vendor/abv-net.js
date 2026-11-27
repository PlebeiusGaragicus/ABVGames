// ABV Games multiplayer helper. Copy this file and abv-core.js (and
// abv-lobby.js for the ready-made lobby screen) into a game's vendor/ folder.
//
//   import { AbvNet } from './vendor/abv-net.js';
//   const net = new AbvNet({ game: 'chess' });
//   net.on('room', room => { ... });          // someone joined, left, or the host changed
//   net.on('msg', (data, from) => { ... });   // a message from another player
//   net.connect();
//   await net.quick({ max: 2 });              // or net.create() / net.join('BDFG')
//   net.send({ move: 'e2e4' });               // to everyone else in the room
//
// There are no usernames or passwords. A player signs in one of two ways:
//  - On a real website, with a passkey (Face ID, Touch ID or the device PIN).
//    The page never holds a secret. status becomes 'signin' and the lobby
//    shows the sign-in buttons.
//  - In a game opened from a file (the desktop launcher), with a Nostr key.
//    It comes from the address (#abvkey=..., which the launcher adds) or from
//    this browser's storage, or a new one is made.

import { getPublicKey, signEvent, decodeKey, generateSecretKey, npubEncode, nsecEncode, utf8, randomBytes, AUTH_KIND } from './abv-core.js';

export const DEFAULT_SERVER = 'ws://127.0.0.1:4790/ws';

function readHash() {
  const out = {};
  if (typeof location === 'undefined') return out;
  const rest = [];
  for (const part of location.hash.replace(/^#/, '').split('&')) {
    const m = /^(abvkey|abvserver)=(.*)$/.exec(part);
    if (m) out[m[1]] = decodeURIComponent(m[2]); else if (part) rest.push(part);
  }
  if (out.abvkey || out.abvserver) {   // do not leave a secret key sitting in the address
    try { history.replaceState(null, '', location.pathname + location.search + (rest.length ? '#' + rest.join('&') : '')); } catch { /* fine */ }
  }
  return out;
}
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const metaServer = () => { try { return document.querySelector('meta[name="abv-server"]')?.content || null; } catch { return null; } };
const store = {
  get(k) { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } },
  set(k, v) { try { globalThis.localStorage?.setItem(k, v); } catch { /* private window */ } },
};

export class AbvNet {
  /**
   * @param {object} opts
   * @param {string} opts.game    the game's id, like "chess"
   * @param {string} [opts.server] ws:// or wss:// address; default comes from the launcher or localhost
   * @param {string} [opts.key]    secret key (hex or nsec) to use instead of the stored one
   * @param {boolean} [opts.manual] do not make a new key by itself; stay in 'signin' until told how to sign in
   * @param {object} [opts.signer] { getPublicKey(), signEvent(ev) } like a Nostr browser extension, instead of a key
   */
  constructor(opts = {}) {
    const hash = readHash();
    this.game = opts.game || '';
    this.server = opts.server || hash.abvserver || metaServer() || store.get('abv.server') || DEFAULT_SERVER;
    if (hash.abvserver) store.set('abv.server', hash.abvserver);
    this.signer = opts.signer || null;
    this.manual = !!opts.manual;   // true: never make a key silently; wait in 'signin' instead
    if (!this.signer) {
      let key = null;
      if (opts.key) {   // a key handed in must be right; never quietly swap it for a new one
        const k = decodeKey(opts.key);
        if (k.type === 'npub') throw new Error('That is a public key. Sign in with the secret one, which starts with nsec.');
        getPublicKey(key = k.hex);
      } else {
        // No key yet is fine: a passkey may be used instead, or one is made at sign-in.
        try { key = decodeKey(hash.abvkey || store.get('abv.key')).hex; getPublicKey(key); } catch { key = null; }
      }
      if (key && !opts.key) store.set('abv.key', key);
      this._key = key;
      this._keep = !opts.key;
    }
    this.passkey = null;          // { rpId, rpName } when this page can sign in with a passkey
    this.knownHere = store.get('abv.passkey') === '1';   // this browser has signed in with a passkey before
    this.status = 'offline';      // offline | connecting | signin | pending | ready
    this.me = null;               // { id, npub, name, avatar, admin }
    this.pending = null;          // { requested, denied } while waiting for an invite
    this.room = null;             // { code, game, mode, max, public, locked, host, players: [{ id, name, avatar, away }] }
    this.serverName = '';
    this.lastError = null;
    this._handlers = {};
    this._waiting = new Map();
    this._n = 0;
    this._retry = 0;
    this._want = false;
    this._lastCode = null;
  }

  on(event, fn) { (this._handlers[event] ??= new Set()).add(fn); return () => this._handlers[event].delete(fn); }
  _emit(event, ...args) { for (const fn of this._handlers[event] || []) { try { fn(...args); } catch (err) { console.error(err); } } }
  _setStatus(s) { if (this.status !== s) { this.status = s; this._emit('status', s); } }

  /** The public id (safe to share) and the secret key (never share) as Nostr codes. */
  get npub() { return this._key ? npubEncode(getPublicKey(this._key)) : this.me?.npub || ''; }
  get nsec() { return this._key ? nsecEncode(this._key) : ''; }
  get isHost() { return !!this.room && !!this.me && this.room.host === this.me.id; }
  get players() { return this.room?.players || []; }

  /** Swap to another secret key (an nsec from another device) and sign in again. */
  importKey(text) {
    const k = decodeKey(text);
    if (k.type === 'npub') throw new Error('That is a public key. You need the secret one, which starts with nsec.');
    getPublicKey(k.hex);
    this._key = k.hex;
    store.set('abv.key', k.hex);
    this._lastCode = null;
    if (this._want) { this._drop(); this._open(); }
  }

  connect() {
    if (this._want) return;
    this._want = true;
    this._open();
  }
  close() {
    this._want = false;
    clearTimeout(this._timer);
    this._drop();
    this.room = null;
    this._setStatus('offline');
  }
  _drop() {
    const ws = this._ws;
    this._ws = null;
    if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch { /* fine */ } }
    for (const w of this._waiting.values()) w.reject(new Error('Lost the connection.'));
    this._waiting.clear();
  }
  _open() {
    clearTimeout(this._timer);
    this._setStatus('connecting');
    let ws;
    try { ws = new WebSocket(this.server); } catch { return this._again(); }
    this._ws = ws;
    ws.onmessage = e => { if (ws === this._ws) this._onMessage(e.data); };
    ws.onclose = ws.onerror = () => { if (ws === this._ws) { this._drop(); this._again(); } };
  }
  _again() {
    if (!this._want) return;
    this._setStatus('connecting');
    const wait = Math.min(8000, 600 * 2 ** this._retry++);
    this._timer = setTimeout(() => this._open(), wait);
  }
  _send(obj) {
    if (this._ws?.readyState !== 1) return false;
    this._ws.send(JSON.stringify(obj));
    return true;
  }
  _ask(obj) {
    return new Promise((resolve, reject) => {
      const n = ++this._n;
      if (!this._send({ ...obj, n })) return reject(new Error('Not connected to the server.'));
      this._waiting.set(n, { resolve, reject });
      setTimeout(() => { if (this._waiting.delete(n)) reject(new Error('The server did not answer.')); }, 10000);
    });
  }

  async _onMessage(text) {
    let m;
    try { m = JSON.parse(text); } catch { return; }
    switch (m.t) {
      case 'challenge': {
        this.serverName = m.server || '';
        this._challenge = m.challenge;
        if (this._session) { this._send({ t: 'session', token: this._session, game: this.game }); break; }
        if (!this.signer && !this._key) {
          this.passkey = this._canPasskey(m.passkey) ? m.passkey : null;
          if (this.passkey || this.manual) { this._retry = 0; this._setStatus('signin'); break; }   // wait for a button press
          this._key = generateSecretKey();
          if (this._keep) store.set('abv.key', this._key);
        }
        const ev = { kind: AUTH_KIND, created_at: Math.floor(Date.now() / 1000), tags: [['relay', this.server], ['challenge', m.challenge]], content: '' };
        try {
          const signed = this.signer ? await this.signer.signEvent({ ...ev, pubkey: await this.signer.getPublicKey() }) : signEvent(ev, this._key);
          this._send({ t: 'auth', event: signed, game: this.game });
        } catch (err) { this.lastError = { code: 'sign', msg: err.message }; this._emit('error', this.lastError); }
        break;
      }
      case 'session':
        this._session = m.token;      // kept in memory only, never in storage
        this.knownHere = true;
        store.set('abv.passkey', '1');
        break;
      case 'welcome':
        this._retry = 0;
        this.pending = null;
        this.me = { id: m.id, npub: m.npub, name: m.name, avatar: m.avatar, admin: !!m.admin };
        this.serverName = m.server || this.serverName;
        this._setStatus('ready');
        this._emit('me', this.me);
        if (!m.room && (this.room || this._lastCode)) {   // the seat timed out: try to walk back in
          const lost = () => { this._lastCode = null; if (this.room) { this.room = null; this._emit('room', null, 'lost'); } };
          if (this._lastCode) this.join(this._lastCode).catch(lost); else lost();
        }
        break;
      case 'pending':
        this._retry = 0;
        this.me = null;
        this.pending = { requested: !!m.requested, denied: !!m.denied, name: m.name, avatar: m.avatar, npub: m.npub, id: m.id };
        this.serverName = m.server || this.serverName;
        if (this.room) { this.room = null; this._emit('room', null, 'lost'); }
        this.status = 'pending';
        this._emit('status', 'pending');
        break;
      case 'profile':
        if (this.me) { Object.assign(this.me, { name: m.name, avatar: m.avatar }); this._emit('me', this.me); }
        break;
      case 'room':
        if (m.room && this._leaving) { this._leaving = false; this._send({ t: 'leave' }); break; }   // left while offline
        this.room = m.room;
        this._lastCode = m.room ? m.room.code : null;
        this._emit('room', this.room, m.why, m.who);
        break;
      case 'msg':
        this._emit('msg', m.d, m.from);
        break;
      case 'ok': case 'admin': {
        const w = this._waiting.get(m.re);
        if (w) { this._waiting.delete(m.re); w.resolve(m.t === 'admin' ? m.data : this.room); }
        break;
      }
      case 'admin-update':
        this._emit('admin-update');
        break;
      case 'error': {
        const w = m.re != null && this._waiting.get(m.re);
        if (w) { this._waiting.delete(m.re); w.reject(Object.assign(new Error(m.msg), { code: m.code })); break; }
        this.lastError = { code: m.code, msg: m.msg };
        if (m.code === 'session') {   // the saved sign-in ran out: start over on a fresh connection
          this._session = null;
          this._drop();
          this._open();
          break;
        }
        if (m.code === 'replaced' || m.code === 'blocked' || m.code === 'auth') {   // do not fight over the seat
          this._want = false;
          this._drop();
          this._lastCode = null;
          if (this.room) { this.room = null; this._emit('room', null, 'lost'); }
          this._setStatus('offline');
        }
        this._emit('error', this.lastError);
        break;
      }
    }
  }

  // ----- passkeys -----
  _canPasskey(info) {
    try {
      if (!info?.rpId || !globalThis.isSecureContext || !globalThis.PublicKeyCredential) return false;
      const host = location.hostname;
      return host === info.rpId || host.endsWith('.' + info.rpId);
    } catch { return false; }
  }
  /** Sign in with a passkey this player already made. Call it from a button press. */
  async passkeySignIn() {
    const challenge = this._challenge;
    const cred = await navigator.credentials.get({ publicKey: { challenge: utf8(challenge), rpId: this.passkey.rpId,
      userVerification: 'preferred', timeout: 120000 } });
    if (challenge !== this._challenge) throw new Error('That took too long. Please try again.');
    const r = cred.response;
    this._send({ t: 'pk-auth', game: this.game, id: b64u(cred.rawId), client: b64u(r.clientDataJSON), auth: b64u(r.authenticatorData), sig: b64u(r.signature) });
  }
  /** Make a new passkey for a new player. name and avatar come from the lists in abv-core.js. */
  async passkeyCreate({ name, avatar, note = '' } = {}) {
    const challenge = this._challenge;
    const label = name || 'ABV Games player';
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: utf8(challenge), rp: { id: this.passkey.rpId, name: this.passkey.rpName || 'ABV Games' },
      user: { id: randomBytes(16), name: label, displayName: label },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', requireResidentKey: true, userVerification: 'preferred' },
      attestation: 'none', timeout: 120000 } });
    if (challenge !== this._challenge) throw new Error('That took too long. Please try again.');
    const r = cred.response;
    this._send({ t: 'pk-register', game: this.game, id: b64u(cred.rawId), client: b64u(r.clientDataJSON), auth: b64u(r.getAuthenticatorData()),
      spki: b64u(r.getPublicKey()), alg: r.getPublicKeyAlgorithm(), name, avatar, note });
  }
  /** Forget the passkey sign-in on this page and show the sign-in buttons again. */
  signOut() {
    this._session = null;
    this.me = null;
    this.room = null;
    this._lastCode = null;
    if (this._want) { this._drop(); this._open(); }
  }

  /** Ask the admin to let this key in. name and avatar come from the lists in abv-core.js. */
  requestAccess({ name, avatar, note = '' }) { return this._send({ t: 'request', name, avatar, note }); }
  setProfile({ name, avatar }) { return this._send({ t: 'profile', name, avatar }); }

  /** Make a private room. Friends join with room.code. */
  create({ max, mode } = {}) { this._leaving = false; return this._ask({ t: 'create', game: this.game, max, mode }); }
  /** Join a friend's room by its 4-letter code. */
  join(code) { this._leaving = false; return this._ask({ t: 'join', game: this.game, code }); }
  /** Get matched with anyone else waiting for this game (and mode and size). */
  quick({ max, mode } = {}) { this._leaving = false; return this._ask({ t: 'quick', game: this.game, max, mode }); }
  leave() {
    this._lastCode = null;
    if (this._ws?.readyState === 1 && this.status === 'ready') return this._ask({ t: 'leave' }).catch(() => null);
    // Not connected: leave on this side now, and tell the server as soon as it is back.
    this._leaving = !!this.room;
    if (this.room) { this.room = null; this._emit('room', null, 'leave'); }
    return Promise.resolve(null);
  }
  /** Host only: lock the room when the game starts so nobody new joins. */
  lock(locked = true) { return this._send({ t: 'lock', locked }); }
  /** Send any JSON-able data to everyone else in the room, or to one player id. */
  send(data, to) { return this._send(to == null ? { t: 'msg', d: data } : { t: 'msg', d: data, to }); }
  /** Admins only: list, approve, deny, invite, remove, block, unblock, admin, unadmin. */
  admin(cmd, arg, extra) { return this._ask({ t: 'admin', cmd, arg, extra }); }
}
