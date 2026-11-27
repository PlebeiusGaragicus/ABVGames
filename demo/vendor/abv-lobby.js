// ABV Games lobby: a ready-made "play with friends" screen for any game.
// It handles signing in, asking to join an invite-only server, picking a
// name, quick match, room codes, the waiting room and the Start button.
//
//   import { AbvNet } from './vendor/abv-net.js';
//   import { AbvLobby } from './vendor/abv-lobby.js';
//   const net = new AbvNet({ game: 'chess' });
//   const lobby = new AbvLobby(net, { title: 'Chess', min: 2, max: 2,
//     onStart: room => startGame(room),    // everyone gets this when the host presses Start
//     onBack: () => showMenu() });
//   lobby.open();
//
// When the game is over, call lobby.open() again: the players are still in
// the room and the host can press Start for another round. To show the room
// in the middle of a game instead (say, on Esc), call
// lobby.open({ playing: true }): the room stays locked and the screen gets a
// "Back to the game" button, which calls opts.onResume.

import { AVATARS, randomName, randomAvatar } from './abv-core.js';

const CSS = `
.abvl { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px;
  box-sizing: border-box; background: radial-gradient(circle at 50% 15%, #4b6cffee 0%, #2a2f7af2 55%, #151836fa 100%);
  color: #fff; font-family: "Baloo 2", "Fredoka", "Nunito", ui-rounded, "Segoe UI", system-ui, sans-serif; user-select: none; }
.abvl[hidden] { display: none; }
.abvl * { box-sizing: border-box; }
.abvl-box { width: min(520px, 100%); max-height: 100%; overflow: auto; background: #0b1030d9; border-radius: 26px;
  padding: 22px 24px 20px; box-shadow: 0 14px 0 #0005; text-align: center; }
.abvl h2 { margin: 0 0 4px; font-size: 34px; letter-spacing: 1px; }
.abvl p { margin: 6px 0; font-size: 17px; opacity: .92; }
.abvl small { opacity: .7; font-size: 14px; }
.abvl-row { display: flex; gap: 10px; justify-content: center; align-items: center; flex-wrap: wrap; margin: 12px 0; }
.abvl button { font: inherit; font-size: 20px; font-weight: 800; color: #fff; border: 0; border-radius: 16px; padding: 12px 20px;
  cursor: pointer; background: #4b6cff; box-shadow: 0 6px 0 #0006; transition: transform .1s, box-shadow .1s; }
.abvl { -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
@media (hover: hover) { .abvl button:hover { transform: translateY(-2px); box-shadow: 0 8px 0 #0006; } }
.abvl button:active { transform: translateY(4px); box-shadow: 0 2px 0 #0006; }
.abvl button:disabled { opacity: .45; cursor: default; transform: none; box-shadow: 0 6px 0 #0006; }
.abvl button.go { background: linear-gradient(160deg, #3ddc84, #18a85a); font-size: 24px; padding: 14px 30px; }
.abvl button.warm { background: linear-gradient(160deg, #ff8a3d, #e6452f); }
.abvl button.plain { background: #ffffff22; font-size: 16px; font-weight: 700; padding: 8px 14px; min-height: 44px; box-shadow: 0 4px 0 #0005; }
.abvl button.big { display: block; width: 100%; margin: 10px 0; font-size: 22px; padding: 16px; }
.abvl input { font: inherit; font-size: 20px; font-weight: 700; color: #fff; background: #ffffff1c; border: 2px solid #ffffff44;
  border-radius: 14px; padding: 10px 14px; outline: none; min-width: 0; user-select: text; }
.abvl input:focus { border-color: #ffd23f; }
.abvl input.code { width: 150px; text-align: center; letter-spacing: 8px; text-transform: uppercase; font-size: 26px; }
.abvl-code { font-size: 64px; font-weight: 900; letter-spacing: 12px; color: #ffd23f; text-shadow: 0 5px 0 #0007; margin: 2px 0 0 12px; user-select: text; }
.abvl-me { display: inline-flex; align-items: center; gap: 10px; font-size: 22px; font-weight: 800; }
.abvl-face { font-size: 34px; line-height: 1; }
.abvl-faces { display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; margin: 10px 0; }
.abvl-faces button { font-size: 26px; padding: 6px 0; min-height: 44px; background: #ffffff18; box-shadow: none; border-radius: 12px; }
@media (max-width: 480px) { .abvl-faces { grid-template-columns: repeat(6, 1fr); } }
.abvl-faces button.on { background: #ffd23f; }
.abvl-players { display: grid; gap: 8px; margin: 14px 0; }
.abvl-player { display: flex; align-items: center; gap: 12px; background: #ffffff18; border-radius: 14px; padding: 8px 14px; font-size: 20px; font-weight: 700; text-align: left; }
.abvl-player.away { opacity: .45; }
.abvl-player.empty { opacity: .4; font-weight: 600; border: 2px dashed #ffffff55; background: none; }
.abvl-player span:last-child { margin-left: auto; font-size: 15px; opacity: .85; }
.abvl-err { color: #ffb3a8; font-weight: 700; min-height: 22px; }
.abvl-spin { font-size: 54px; display: inline-block; animation: abvl-spin 1.4s linear infinite; }
.abvl-key { font-family: ui-monospace, monospace; font-size: 13px; word-break: break-all; background: #0006; border-radius: 10px; padding: 8px; user-select: text; }
@keyframes abvl-spin { to { transform: rotate(360deg); } }
/* Phones held sideways: squeeze everything so the main button stays on screen. */
@media (max-height: 520px) {
  .abvl { padding: 8px; }
  .abvl-box { padding: 10px 18px; border-radius: 20px; }
  .abvl h2 { font-size: 24px; }
  .abvl p { margin: 2px 0; font-size: 15px; }
  .abvl-code { font-size: 30px; letter-spacing: 8px; line-height: 1.1; }
  .abvl-player { padding: 2px 12px; font-size: 16px; }
  .abvl-player.empty { padding: 1px 12px; }
  .abvl button.go { padding: 8px 24px; font-size: 20px; }
  .abvl button.plain { min-height: 40px; padding: 6px 12px; }
  .abvl-face { font-size: 24px; }
  .abvl-players { gap: 4px; margin: 6px 0; }
  .abvl-row { margin: 6px 0; }
  .abvl button.big { margin: 6px 0; padding: 10px; font-size: 19px; }
  .abvl-faces button { font-size: 20px; padding: 3px 0; }
}
.abvl { padding-top: max(16px, env(safe-area-inset-top)); padding-bottom: max(16px, env(safe-area-inset-bottom)); }
.abvl button, .abvl input { touch-action: manipulation; }
`;

function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid);
  return el;
}

export class AbvLobby {
  /**
   * @param {import('./abv-net.js').AbvNet} net
   * @param {object} opts
   * @param {string} opts.title      the game's name
   * @param {number} [opts.min=2]    players needed before Start works
   * @param {number} [opts.max=2]    seats in a room
   * @param {string} [opts.mode]     only match players who picked the same mode
   * @param {(room: object) => void} opts.onStart  called for every player when the host presses Start
   * @param {() => void} [opts.onBack]  called when the player backs out to the game's own menu
   * @param {() => void} [opts.onResume]  called by "Back to the game" after open({ playing: true })
   */
  constructor(net, opts) {
    this.net = net;
    this.opts = { min: 2, max: 2, ...opts };
    this.form = { name: randomName(), avatar: randomAvatar(), note: '', code: '' };
    this.view = '';
    this.error = '';
    this.sub = '';       // '' | 'profile' | 'key' | 'new'
    this.wasReady = false;
    if (!document.getElementById('abvl-style')) document.head.append(h('style', { id: 'abvl-style' }, CSS));
    this.el = h('div', { class: 'abvl', hidden: true });
    document.body.append(this.el);
    const redraw = () => this.isOpen && this.render();
    net.on('status', status => {
      if (status === 'ready') this.wasReady = true;
      // The sign-in ran out in the middle of a game: only a button press can fix that.
      if (status === 'signin' && this.wasReady && !this.isOpen) return this.open();
      redraw();
    });
    net.on('me', redraw);
    net.on('room', (room, why) => {
      if (!room && (why === 'closed' || why === 'lost')) this.error = 'That room closed.';
      redraw();
    });
    net.on('error', err => { this.error = err.msg || ''; redraw(); });
    net.on('msg', (data, from) => { if (data && data.abv === 'start' && net.room && from === net.room.host) this._start(); });
    addEventListener('keydown', e => {
      if (e.key !== 'Escape' || !this.isOpen) return;
      e.stopImmediatePropagation();
      if (this.sub) { this.sub = ''; this.render(); } else this._back();
    }, true);
  }

  get isOpen() { return !this.el.hidden; }

  open({ playing = false } = {}) {
    this.el.hidden = false;
    this.error = '';
    this.sub = '';
    this.playing = playing;
    this.net.connect();
    if (!playing && this.net.isHost && this.net.room.locked) this.net.lock(false);   // back from a game: let friends in again
    this.render();
  }
  close() { this.el.hidden = true; }

  _back() {
    if (this.net.room) { this.net.leave(); this.error = ''; return; }
    this.close();
    this.opts.onBack?.();
  }
  _start() {
    this.close();
    this.opts.onStart?.(this.net.room);
  }
  async _try(promise) {
    this.error = '';
    try { await promise; } catch (err) {
      this.error = err.name === 'NotAllowedError' ? 'That was cancelled. Try again when you are ready.' : err.message;
    }
    if (this.isOpen) this.render();
  }

  _picker(onDone, doneLabel) {
    const f = this.form;
    return [
      h('div', { class: 'abvl-row' },
        h('span', { class: 'abvl-face' }, f.avatar),
        h('span', { class: 'abvl-me' }, f.name),
        h('button', { class: 'plain', onclick: () => { f.name = randomName(); this.render(); } }, '🎲 New name')),
      h('div', { class: 'abvl-faces' }, AVATARS.map(a =>
        h('button', { class: a === f.avatar ? 'on' : '', onclick: () => { f.avatar = a; this.render(); } }, a))),
      onDone && h('button', { class: 'go', onclick: onDone }, doneLabel),
    ];
  }

  render() {
    const { net, opts, form } = this;
    const back = (label = '← Back') => h('button', { class: 'plain', onclick: () => this._back() }, label);
    const err = h('p', { class: 'abvl-err' }, this.error);
    let body;

    if (this.sub === 'key' && !net.nsec) {
      body = [
        h('h2', {}, '🔑 My passkey'),
        h('p', {}, 'You sign in with a passkey saved on this device. There is no password to remember, and nothing secret is kept in this page.'),
        h('small', {}, 'Player id: ' + (net.me?.id || '')),
        h('div', { class: 'abvl-row' },
          h('button', { class: 'plain', onclick: () => { this.sub = ''; this.render(); } }, '← Back'),
          h('button', { class: 'plain', onclick: () => { this.sub = ''; net.signOut(); } }, 'Sign out')),
      ];
    } else if (this.sub === 'key') {
      const input = h('input', { placeholder: 'nsec1…', style: 'width:100%', autocomplete: 'off', spellcheck: 'false' });
      const secret = h('div', { class: 'abvl-key', hidden: true }, net.nsec);
      body = [
        h('h2', {}, '🔑 My player key'),
        h('p', {}, 'This is you. It works in every ABV game.'),
        h('div', { class: 'abvl-key' }, net.npub),
        h('div', { class: 'abvl-row' },
          h('button', { class: 'plain', onclick: () => navigator.clipboard?.writeText(net.npub) }, 'Copy'),
          net.nsec && h('button', { class: 'plain', onclick: () => { secret.hidden = !secret.hidden; } }, 'Show secret key')),
        secret,
        h('small', {}, 'The secret key lets a grown-up move you to another device. Never share it with anyone else.'),
        h('div', { class: 'abvl-row' }, input,
          h('button', { class: 'plain', onclick: () => {
            try { net.importKey(input.value); this.sub = ''; this.error = ''; } catch (e) { this.error = e.message; }
            this.render();
          } }, 'Use this key')),
        err,
        h('button', { class: 'plain', onclick: () => { this.sub = ''; this.render(); } }, '← Back'),
      ];
    } else if (net.status === 'offline' || net.status === 'connecting') {
      const stopped = net.status === 'offline' && net.lastError;
      body = [
        h('h2', {}, opts.title),
        stopped ? h('p', {}, net.lastError.msg) : [h('div', { class: 'abvl-spin' }, '🛰️'), h('p', {}, 'Looking for the game server…'),
          h('small', {}, 'If this takes a while, the server may be off or the internet is down.')],
        h('div', { class: 'abvl-row' }, back(),
          stopped && h('button', { onclick: () => { net.lastError = null; net.connect(); this.render(); } }, 'Try again')),
      ];
    } else if (net.status === 'signin' && this.sub === 'new') {
      const note = h('input', { placeholder: 'Who are you? (like "Sam from next door")', maxlength: 40, style: 'width:100%', value: form.note,
        oninput: e => { form.note = e.target.value; } });
      body = [
        h('h2', {}, '✨ Make your player'),
        h('p', {}, 'Pick a name and a picture. Then your device saves a passkey, so it remembers you next time.'),
        this._picker(),
        note,
        err,
        h('div', { class: 'abvl-row' },
          h('button', { class: 'plain', onclick: () => { this.sub = ''; this.error = ''; this.render(); } }, '← Back'),
          h('button', { class: 'go', onclick: () => this._try(net.passkeyCreate(form)) }, 'Save my passkey')),
      ];
    } else if (net.status === 'signin') {
      const signIn = h('button', { class: 'big' + (net.knownHere ? ' go' : ''), onclick: () => this._try(net.passkeySignIn()) }, '🔑 I have played before');
      const fresh = h('button', { class: 'big' + (net.knownHere ? '' : ' go'), onclick: () => { this.sub = 'new'; this.error = ''; this.render(); } }, '✨ I am new here');
      body = [
        h('h2', {}, opts.title),
        h('p', {}, 'Sign in to play with friends. No password: your device remembers you.'),
        net.knownHere ? [signIn, fresh] : [fresh, signIn],
        err,
        h('div', { class: 'abvl-row' }, back()),
      ];
    } else if (net.status === 'pending' && !net.pending.requested) {
      const note = h('input', { placeholder: 'Who are you? (like "Sam from next door")', maxlength: 40, style: 'width:100%', value: form.note,
        oninput: e => { form.note = e.target.value; } });
      body = [
        h('h2', {}, '👋 Ask to join'),
        h('p', {}, `${net.serverName || 'This server'} is invite only. Pick a player name, then ask a grown-up to let you in.`),
        net.pending.denied && h('p', { class: 'abvl-err' }, 'Your last request was not accepted. You can ask again.'),
        this._picker(),
        note,
        err,
        h('div', { class: 'abvl-row' }, back(),
          h('button', { class: 'go', onclick: () => { net.requestAccess(form); } }, 'Ask to join')),
      ];
    } else if (net.status === 'pending') {
      body = [
        h('h2', {}, '⏳ Waiting to be let in'),
        h('div', { class: 'abvl-row' }, h('span', { class: 'abvl-face' }, net.pending.avatar || ''), h('span', { class: 'abvl-me' }, net.pending.name || '')),
        h('p', {}, 'You asked to join. This screen opens by itself as soon as the admin says yes.'),
        h('small', {}, 'Your player id: ' + (net.pending.npub || '').slice(0, 16) + '…'),
        h('div', { class: 'abvl-row' }, back()),
      ];
    } else if (this.sub === 'profile') {
      body = [
        h('h2', {}, 'Your player'),
        this._picker(() => { net.setProfile(form); this.sub = ''; this.render(); }, 'Looks good'),
        err,
      ];
    } else if (!net.room) {
      const code = h('input', { class: 'code', maxlength: 4, placeholder: 'CODE', value: form.code, autocomplete: 'off', spellcheck: 'false',
        oninput: e => { form.code = e.target.value.toUpperCase(); },
        onkeydown: e => { if (e.key === 'Enter') join(); e.stopPropagation(); } });
      const join = () => form.code.trim().length === 4 ? this._try(net.join(form.code)) : (this.error = 'Type the 4 letters of the room code.', this.render());
      const size = { max: opts.max, mode: opts.mode };
      body = [
        h('h2', {}, opts.title),
        h('div', { class: 'abvl-row' },
          h('span', { class: 'abvl-face' }, net.me.avatar), h('span', { class: 'abvl-me' }, net.me.name),
          h('button', { class: 'plain', onclick: () => { Object.assign(form, { name: net.me.name, avatar: net.me.avatar }); this.sub = 'profile'; this.render(); } }, 'Change')),
        h('button', { class: 'big go', onclick: () => this._try(net.quick(size)) }, '⚡ Quick match'),
        h('button', { class: 'big', onclick: () => this._try(net.create(size)) }, '🏠 Make a room for friends'),
        h('div', { class: 'abvl-row' }, code, h('button', { class: 'warm', onclick: join }, 'Join room')),
        err,
        h('div', { class: 'abvl-row' }, back(),
          h('button', { class: 'plain', onclick: () => { this.sub = 'key'; this.error = ''; this.render(); } }, '🔑 My key')),
      ];
    } else {
      const room = net.room, n = room.players.length, here = room.players.filter(p => !p.away).length;
      const hostName = room.players.find(p => p.id === room.host)?.name || 'the host';
      const seats = room.players.map(p => h('div', { class: 'abvl-player' + (p.away ? ' away' : '') },
        h('span', { class: 'abvl-face' }, p.avatar), h('span', {}, p.name + (p.id === net.me.id ? ' (you)' : '')),
        h('span', {}, p.away ? 'reconnecting…' : p.id === room.host ? '👑 host' : '')));
      for (let i = n; i < room.max; i++) seats.push(h('div', { class: 'abvl-player empty' }, 'Waiting for a player…'));
      const need = opts.min - here;
      body = [
        h('h2', {}, opts.title),
        room.public ? h('p', {}, 'Finding players…') : [h('p', {}, 'Tell your friends this room code:'), h('div', { class: 'abvl-code' }, room.code)],
        h('div', { class: 'abvl-players' }, seats),
        this.playing ? h('button', { class: 'go', onclick: () => { this.close(); opts.onResume?.(); } }, '▶ Back to the game')
        : net.isHost
          ? h('button', { class: 'go', disabled: need > 0, onclick: () => { net.lock(true); net.send({ abv: 'start' }); this._start(); } },
            need > 0 ? `Need ${need} more` : '▶ Start')
          : h('p', {}, need > 0 ? 'Waiting for more players…' : `Waiting for ${hostName} to start…`),
        err,
        h('div', { class: 'abvl-row' }, back('← Leave room')),
      ];
    }
    this.el.replaceChildren(h('div', { class: 'abvl-box' }, body));
  }
}
