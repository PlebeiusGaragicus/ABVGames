// Checks the crypto against published test vectors. Run: node test/core.test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import * as c from '../client/abv-core.js';

for (const s of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'héllo 🦊'.repeat(40)])
  assert.equal(c.hex(c.sha256(c.utf8(s))), crypto.createHash('sha256').update(s).digest('hex'), 'sha256 ' + s.length);

// BIP-340 test vector 0
const sk = '0000000000000000000000000000000000000000000000000000000000000003';
const zero = new Uint8Array(32);
assert.equal(c.getPublicKey(sk), 'f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9');
const sig = c.schnorrSign(zero, sk, zero);
assert.equal(c.hex(sig).toUpperCase(),
  'E907831F80848D1069A5371B402410364BDF1C5F8307B0084C55F1CE2DCA821525F66A4A85EA8B71E482A74F382D2CE5EBEEE8FDB2172F477DF4900D310536C0');
assert.ok(c.schnorrVerify(sig, zero, c.unhex(c.getPublicKey(sk))));
const bad = sig.slice(); bad[40] ^= 1;
assert.ok(!c.schnorrVerify(bad, zero, c.unhex(c.getPublicKey(sk))));

// NIP-19 examples
const pub = '3bf0c63fcb93463407af97a5e5ee64fa883d107ef9e558472c4eb9aaaefa459d';
assert.equal(c.npubEncode(pub), 'npub180cvv07tjdrrgpa0j7j7tmnyl2yr6yr7l8j4s3evf6u64th6gkwsyjh6w6');
assert.deepEqual(c.decodeKey(c.npubEncode(pub)), { type: 'npub', hex: pub });
const sk2 = '67dea2ed018072d675f5415ecfaed7d2597555e202d85b3d65ea4e58d2d92ffa';
assert.equal(c.nsecEncode(sk2), 'nsec1vl029mgpspedva04g90vltkh6fvh240zqtv9k0t9af8935ke9laqsnlfe5');
assert.equal(c.getPublicKey(sk2), '7e7e9c42a91bfef19fa929e5fda1b72e0ebc1a4c1141673e2794234d86addf4e');
assert.throws(() => c.decodeKey('npub180cvv07tjdrrgpa0j7j7tmnyl2yr6yr7l8j4s3evf6u64th6gkwsyjh6w7'));

// events, with random keys
for (let i = 0; i < 20; i++) {
  const k = c.generateSecretKey();
  const ev = c.signEvent({ kind: c.AUTH_KIND, tags: [['challenge', 'abc']], content: 'hi 🦊' }, k);
  assert.ok(c.verifyEvent(ev));
  assert.ok(!c.verifyEvent({ ...ev, content: 'hI' }));
  assert.ok(!c.verifyEvent({ ...ev, pubkey: c.getPublicKey(c.generateSecretKey()) }));
}
assert.ok(c.validName(c.randomName()) && !c.validName('BadWord') && !c.validName('Brave Otter'));
const t = performance.now();
const k = c.generateSecretKey(), ev = c.signEvent({ kind: 1 }, k);
for (let i = 0; i < 20; i++) c.verifyEvent(ev);
console.log('core ok, verify takes', ((performance.now() - t) / 20).toFixed(1), 'ms');
