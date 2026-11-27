// Starts a throwaway server and plays through sign-in, invites, rooms,
// relay, dropping out and coming back. Run: node test/server.test.js
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AbvNet } from '../client/abv-net.js';
import * as core from '../client/abv-core.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'abvtest-'));
const PORT = 4795, URL = `ws://127.0.0.1:${PORT}/ws`;
const env = { ...process.env, ABV_DATA: DATA, ABV_PORT: String(PORT), ABV_GRACE_MS: '1200', ABV_OPEN: '0' };
const cli = (...a) => execFileSync('node', [path.join(ROOT, 'server/server.js'), ...a], { env, encoding: 'utf8' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, what, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (fn()) return;
  throw new Error('timed out waiting for: ' + what);
};
const player = () => { const key = core.generateSecretKey(); const net = new AbvNet({ game: 'test', server: URL, key }); net.key = key; net.errors = []; net.msgs = []; net.whys = [];
  net.on('error', e => net.errors.push(e.code)); net.on('msg', (d, from) => net.msgs.push({ d, from })); net.on('room', (r, why) => net.whys.push(why)); return net; };

const A = player(), B = player(), C = player();
console.log(cli('admin', A.npub).trim());            // server not running yet: edits the file
const server = spawn('node', [path.join(ROOT, 'server/server.js'), 'serve'], { env, stdio: ['ignore', 'pipe', 'inherit'] });
let failed = false;
try {
  await new Promise(r => server.stdout.once('data', r));

  A.connect();
  await until(() => A.status === 'ready', 'admin signs in');
  assert.ok(A.me.admin && core.validName(A.me.name));

  B.connect();
  await until(() => B.status === 'pending', 'stranger is pending');
  assert.equal(B.pending.requested, false);
  await assert.rejects(B.create(), /right now/);
  let updates = 0; A.on('admin-update', () => updates++);
  B.requestAccess({ name: 'BraveOtter', avatar: '🦊', note: 'Sam from next door <script>' });
  await until(() => B.pending.requested && updates, 'request lands');
  let list = await A.admin('list');
  assert.equal(list.requests.length, 1);
  assert.equal(list.requests[0].note, 'Sam from next door script');
  await assert.rejects(B.admin('list'));
  await A.admin('approve', 'BraveOtter');
  await until(() => B.status === 'ready', 'approved player gets in');
  assert.equal(B.me.name, 'BraveOtter');

  console.log(cli('invite', C.npub, 'TinyYeti').trim());   // server running: goes through the local door
  C.connect();
  await until(() => C.status === 'ready', 'invited player gets in');
  assert.equal(C.me.name, 'TinyYeti');
  assert.match(cli('list'), /TinyYeti/);

  const room = await A.create({ max: 2 });
  assert.match(room.code, /^[BCDFGHJKLMNPQRSTVWXZ]{4}$/);
  await assert.rejects(B.join('QQQQ'), /find that room/);
  for (let i = 0; i < 8; i++) await assert.rejects(C.join('QQQQ'), /find that room/);
  await assert.rejects(C.join('QQQQ'), /Too many wrong codes/);
  await B.join(room.code.toLowerCase());
  await until(() => A.players.length === 2, 'both in the room');
  assert.ok(A.isHost && !B.isHost);
  await assert.rejects(C.join(room.code), /full/);
  B.send({ hello: 'world', n: [1, 2] });
  A.send('just you', B.me.id);
  await until(() => A.msgs.length && B.msgs.length, 'messages relayed');
  assert.deepEqual(A.msgs[0], { d: { hello: 'world', n: [1, 2] }, from: B.me.id });
  assert.equal(B.msgs[0].d, 'just you');
  B.setProfile({ name: 'SillyRobot', avatar: '🤖' });
  await until(() => A.players.some(p => p.name === 'SillyRobot'), 'new name shows in room');
  B.setProfile({ name: 'Rude Word', avatar: '🤖' });

  A._ws.close();                                         // the host's wifi drops
  await until(() => B.isHost && B.players.find(p => p.id === A.me.id)?.away, 'host hands over');
  await until(() => A.status === 'ready' && A.room && !B.players.find(p => p.id === A.me.id).away, 'old host comes back');
  assert.ok(B.isHost && !A.isHost && B.whys.includes('back'));

  B.lock(true);
  await until(() => A.room.locked, 'room locks');
  A.close();
  await until(() => B.players.length === 1 && B.whys.includes('gone'), 'seat times out');
  await B.leave();
  assert.equal(B.room, null);

  await B.quick({ max: 2 });
  await C.quick({ max: 2 });
  await until(() => B.players.length === 2, 'quick match pairs up');
  assert.equal(B.room.code, C.room.code);
  assert.ok(B.room.public);

  for (let i = 0; i < 400; i++) C.send(i);
  await until(() => C.errors.includes('slow'), 'flood is slowed');
  assert.ok(B.msgs.length < 200);

  // the same player opens a different game: the seat in this one is given up
  await A.connect(); await until(() => A.status === 'ready', 'A back');
  const lone = await A.create({ max: 2 });
  const other = new AbvNet({ game: 'othergame', server: URL, key: A.key });
  other.connect();
  await until(() => other.status === 'ready' && A.status === 'offline', 'other game signs in');
  assert.equal(other.room, null);
  await assert.rejects(other.join(lone.code), /find that room/);
  other.close();

  const A2 = new AbvNet({ game: 'test', server: URL, key: C.key });   // same key signs in elsewhere
  A2.connect();
  await until(() => C.errors.includes('replaced') && C.status === 'offline', 'old sign-in is replaced');
  await until(() => A2.room?.code === B.room.code, 'new sign-in takes the seat');
  A2.close();

  await A.admin?.('list').catch(() => {});
  cli('remove', B.npub);
  await until(() => B.status === 'pending' && B.room === null, 'removed member is out');
  cli('block', B.npub);
  await until(() => B.errors.includes('blocked'), 'blocked key is kicked');

  // a forged sign-in
  const ws = new WebSocket(URL); const got = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); got.push(m);
    if (m.t === 'challenge') ws.send(JSON.stringify({ t: 'auth', event: core.signEvent({ kind: core.AUTH_KIND, tags: [['challenge', 'nope']] }, core.generateSecretKey()) })); };
  let closed = false; ws.onclose = () => closed = true;
  await until(() => closed && got.some(m => m.code === 'auth'), 'forged sign-in refused');

  // an oversized message
  const big = new WebSocket(URL); let bigCode = 0;
  big.onopen = () => big.send('x'.repeat(40000)); big.onclose = e => bigCode = e.code;
  await until(() => bigCode === 1009, 'oversized message closes the connection');

  const status = await (await fetch(`http://127.0.0.1:${PORT}/`)).json();
  assert.ok(status.ok && status.inviteOnly);
  assert.equal((await fetch(`http://127.0.0.1:${PORT}/local/list`, { method: 'POST' })).status, 403);
  assert.equal((await fetch(`http://127.0.0.1:${PORT}/admin`)).status, 200);
  console.log('server ok');
} catch (err) { failed = true; console.error(err); }
finally { for (const n of [A, B, C]) n.close(); server.kill(); fs.rmSync(DATA, { recursive: true, force: true }); }
process.exit(failed ? 1 : 0);
