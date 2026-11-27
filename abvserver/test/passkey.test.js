// Passkey sign-in, checked with a pretend authenticator (a P-256 key in
// this script that answers the way a phone or laptop would).
// Run: node test/passkey.test.js
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'abvpk-'));
const PORT = 4797, URL = `ws://127.0.0.1:${PORT}/ws`, RP = 'games.example', ORIGIN = 'https://games.example';
fs.writeFileSync(path.join(DATA, 'config.json'), JSON.stringify({ passkey: { rpId: RP, origins: [ORIGIN] }, adminOrigins: [ORIGIN] }));
const env = { ...process.env, ABV_DATA: DATA, ABV_PORT: String(PORT), ABV_OPEN: '0' };
const cli = (...a) => execFileSync('node', [path.join(ROOT, 'server/server.js'), ...a], { env, encoding: 'utf8' });
const sha = d => crypto.createHash('sha256').update(d).digest();
const b64 = b => Buffer.from(b).toString('base64url');
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16BE(n); return b; };

function authenticator(rpId = RP, origin = ORIGIN) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const cred = crypto.randomBytes(20);
  const client = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge: b64(Buffer.from(challenge)), origin, crossOrigin: false }));
  return {
    register(challenge, extra = {}) {
      const auth = Buffer.concat([sha(rpId), Buffer.from([0x45]), Buffer.alloc(4), Buffer.alloc(16), u16(cred.length), cred, Buffer.from('cose-key-here')]);
      return { t: 'pk-register', id: b64(cred), client: b64(client('webauthn.create', challenge)), auth: b64(auth),
        spki: b64(publicKey.export({ format: 'der', type: 'spki' })), alg: -7, ...extra };
    },
    assert(challenge, key = privateKey) {
      const auth = Buffer.concat([sha(rpId), Buffer.from([0x05]), Buffer.alloc(4)]);
      const c = client('webauthn.get', challenge);
      return { t: 'pk-auth', id: b64(cred), client: b64(c), auth: b64(auth), sig: b64(crypto.sign('sha256', Buffer.concat([auth, sha(c)]), key)) };
    },
  };
}
// A tiny client: connect, wait for messages by type.
function connect() {
  const ws = new WebSocket(URL), got = [], waiters = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); got.push(m); for (const w of [...waiters]) if (w.test(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); } };
  const next = (t, ms = 3000) => new Promise((resolve, reject) => {
    const test = m => m.t === t, hit = got.find(test);
    if (hit) { got.splice(got.indexOf(hit), 1); return resolve(hit); }
    const w = { test, resolve: m => { got.splice(got.indexOf(m), 1); resolve(m); } };
    waiters.push(w);
    setTimeout(() => reject(new Error('no "' + t + '" message; got ' + JSON.stringify(got))), ms);
  });
  return { ws, next, send: o => ws.send(JSON.stringify(o)), close: () => ws.close() };
}

const server = spawn('node', [path.join(ROOT, 'server/server.js'), 'serve'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
let failed = false;
try {
  await new Promise(r => server.stdout.once('data', r));
  const phone = authenticator();

  // a new player makes a passkey and, in the same step, asks to join
  let c = connect();
  let ch = await c.next('challenge');
  assert.deepEqual(ch.passkey, { rpId: RP, rpName: 'ABV Games' });
  c.send(phone.register(ch.challenge, { name: 'BraveOtter', avatar: '🦊', note: 'Sam' }));
  const session = (await c.next('session')).token;
  let pend = await c.next('pending');
  assert.ok(pend.requested && pend.npub.startsWith('passkey:pk') && pend.id.startsWith('pk'));
  assert.match(cli('list'), /BraveOtter/);
  console.log(cli('approve', pend.npub).trim());
  const w1 = await c.next('welcome');
  assert.equal(w1.name, 'BraveOtter');
  c.close();

  // next visit: sign in with the passkey
  c = connect(); ch = await c.next('challenge');
  c.send(phone.assert(ch.challenge));
  assert.ok((await c.next('session')).token);
  assert.equal((await c.next('welcome')).id, pend.id);
  c.send({ t: 'create', game: 'test', n: 1 });
  assert.equal((await c.next('room')).room.players[0].name, 'BraveOtter');

  // wifi blip: the saved session signs back in with no passkey tap, and keeps the seat
  const c2 = connect(); await c2.next('challenge');
  c2.send({ t: 'session', token: session, game: 'test' });
  assert.ok((await c2.next('welcome')).room);
  assert.equal((await c.next('error')).code, 'replaced');
  c2.close();

  // things that must be refused
  const refuse = async (make, want) => {
    const x = connect(); const q = await x.next('challenge');
    x.send(make(q.challenge));
    const e = await x.next('error');
    assert.match(e.code + ' ' + e.msg, want);
    x.close();
  };
  await refuse(() => ({ t: 'session', token: 'made-up' }), /session/);
  await refuse(() => phone.assert('an-old-challenge'), /old question/);
  await refuse(q => phone.assert(q, crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }).privateKey), /signature/);
  await refuse(q => authenticator().assert(q), /unknown-passkey/);
  await refuse(q => authenticator(RP, 'https://evil.example').register(q), /not allowed/);
  await refuse(q => authenticator('evil.example').register(q), /another site/);
  await refuse(q => phone.register(q), /already here/);
  await refuse(q => ({ ...phone.assert(q), auth: b64(Buffer.concat([sha(RP), Buffer.from([0x04]), Buffer.alloc(4)])) }), /confirm you are there|signature/);

  // an admin signed in from a page that is not an admin page (like a game) has no admin powers
  cli('admin', pend.id);
  const g = connect(); const gq = await g.next('challenge');
  g.send(phone.assert(gq.challenge));
  assert.equal((await g.next('welcome')).admin, false);
  g.send({ t: 'admin', cmd: 'list', n: 7 });
  assert.match((await g.next('error')).msg, /admin page/);
  g.close();

  // a blocked passkey loses its sessions too
  cli('block', pend.id);
  await refuse(() => ({ t: 'session', token: session }), /session/);
  await refuse(q => phone.assert(q), /blocked/);
  console.log('passkeys ok');
} catch (err) { failed = true; console.error(err); }
finally { server.kill(); fs.rmSync(DATA, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
