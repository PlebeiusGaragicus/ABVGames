// The admin page: let players in, take them out, see who is playing.
// The admin signs in with their own Nostr key, the same way players do.
import { AbvNet } from '/abv-net.js';

const app = document.getElementById('app');
const server = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
let net = null, data = null, said = '';

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}

const show = (...kids) => app.replaceChildren(...kids.flat(Infinity).filter(k => k != null && k !== false));

// The key comes from the address (#abvkey=..., used by "abvserver adminpage"),
// or from this tab's memory, or the admin pastes it. It is only ever kept in
// sessionStorage, so closing the tab forgets it.
function startKey() {
  const m = /abvkey=([0-9a-f]{64}|nsec1[a-z0-9]+)/i.exec(location.hash);
  if (m) { sessionStorage.setItem('abv.admin', m[1]); history.replaceState(null, '', location.pathname); }
  return sessionStorage.getItem('abv.admin');
}

function signIn(opts) {
  net = new AbvNet({ server, ...opts });
  net.on('status', draw);
  net.on('error', e => { said = e.msg; draw(); });
  net.on('me', refresh);
  net.on('admin-update', refresh);
  net.connect();
  draw();
}
async function refresh() {
  if (!net?.me?.admin) return draw();
  try { data = await net.admin('list'); } catch (e) { said = e.message; }
  draw();
}
async function act(cmd, arg, extra) {
  try { said = (await net.admin(cmd, arg, extra)).said; } catch (e) { said = e.message; }
  refresh();
}
setInterval(() => { if (net?.status === 'ready' && !document.hidden) refresh(); }, 10000);

function person(p, buttons) {
  return h('div', { class: 'row' },
    h('span', { class: 'dot' + (p.online ? '' : ' off'), title: p.online ? 'online' : 'offline' }),
    h('span', { class: 'face' }, p.avatar || '❔'),
    h('span', { class: 'grow' },
      h('span', { class: 'who' }, p.name || p.id), ' ', p.role === 'admin' && h('span', { class: 'badge' }, 'ADMIN'),
      p.note && h('div', { class: 'note' }, `"${p.note}"`),
      h('div', { class: 'meta' }, p.npub.slice(0, 20) + '…' + (p.room ? `  ·  in room ${p.room}` : ''))),
    buttons);
}

function draw() {
  if (!net) {
    const input = h('input', { type: 'password', placeholder: 'nsec1…', style: 'flex:1', autocomplete: 'off' });
    const go = () => { try { signIn({ key: input.value.trim() }); sessionStorage.setItem('abv.admin', input.value.trim()); } catch (e) { said = e.message; net = null; draw(); } };
    return show(
      h('h1', {}, 'ABV Games admin'),
      h('p', { class: 'sub' }, 'Sign in with your admin key. It stays in this tab only.'),
      h('div', { class: 'row' }, input, h('button', { onclick: go }, 'Sign in')),
      window.nostr && h('div', { class: 'row' }, h('button', { onclick: () => signIn({ signer: window.nostr }) }, 'Sign in with my Nostr extension')),
      h('p', { id: 'said' }, said));
  }
  const out = h('button', { class: 'quiet', onclick: () => { sessionStorage.removeItem('abv.admin'); net.close(); net = null; data = null; said = ''; draw(); } }, 'Sign out');
  if (net.status !== 'ready' || !net.me?.admin || !data) {
    const notAdmin = net.status === 'pending' || (net.status === 'ready' && !net.me.admin);
    return show(
      h('h1', {}, 'ABV Games admin'),
      notAdmin
        ? [h('p', {}, 'This key is not an admin yet. On the server, run:'), h('p', {}, h('code', {}, `bin/abvserver admin ${net.npub}`)), h('p', { class: 'sub' }, 'Then sign in again.')]
        : h('p', { class: 'sub' }, net.status === 'offline' ? (net.lastError?.msg || 'Not connected.') : 'Connecting…'),
      h('p', { id: 'said' }, said), out);
  }
  const invite = h('input', { placeholder: 'npub1… of the player to add', style: 'flex:1' });
  show(
    h('h1', {}, `${data.server.name} admin`),
    h('p', { class: 'sub' }, `${data.server.open ? 'OPEN: anyone can play without an invite.' : 'Invite only.'}  ${data.server.online} online, ${data.rooms.length} rooms.  Signed in as ${net.me.avatar} ${net.me.name}. `, out),
    h('p', { id: 'said' }, said),

    h('h2', {}, `Asking to join (${data.requests.length})`),
    data.requests.length ? data.requests.map(p => person(p, [
      h('span', { class: 'meta' }, new Date(p.at).toLocaleString()),
      h('button', { class: 'yes', onclick: () => act('approve', p.npub) }, 'Let in'),
      h('button', { class: 'no', onclick: () => act('deny', p.npub) }, 'No'),
      h('button', { class: 'quiet', onclick: () => act('block', p.npub) }, 'Block')])) : h('p', { class: 'empty' }, 'Nobody is waiting.'),

    h('h2', {}, `Members (${data.members.length})`),
    data.members.map(p => person(p, p.npub === net.me.npub ? h('span', { class: 'meta' }, 'you') : [
      p.role === 'admin' ? h('button', { class: 'quiet', onclick: () => act('unadmin', p.npub) }, 'Not admin')
        : h('button', { class: 'quiet', onclick: () => act('admin', p.npub) }, 'Make admin'),
      h('button', { class: 'no', onclick: () => act('remove', p.npub) }, 'Remove')])),
    h('div', { class: 'row' }, invite, h('button', { onclick: () => act('invite', invite.value.trim()) }, 'Invite')),

    h('h2', {}, `Rooms (${data.rooms.length})`),
    data.rooms.length ? data.rooms.map(r => h('div', { class: 'row' },
      h('code', {}, r.code), h('span', { class: 'who' }, r.game),
      h('span', { class: 'grow' }, r.players.map(p => `${p.avatar} ${p.name}${p.away ? ' (away)' : ''}`).join(',  ')),
      h('span', { class: 'meta' }, `${r.public ? 'quick match' : 'friends'}${r.locked ? ', playing' : ', waiting'}`))) : h('p', { class: 'empty' }, 'No rooms right now.'),

    data.blocked.length ? [h('h2', {}, `Blocked (${data.blocked.length})`), data.blocked.map(p => h('div', { class: 'row' },
      h('span', { class: 'grow meta' }, p.npub), h('button', { class: 'quiet', onclick: () => act('unblock', p.npub) }, 'Unblock')))] : null);
}

const key = startKey();
if (key) { try { signIn({ key }); } catch { net = null; draw(); } } else draw();
