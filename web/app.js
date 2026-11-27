// ABVGames window: gallery, game pages and the builder feed.
// Plain JavaScript, no libraries. The server pushes live updates over
// /api/events, and this file redraws the parts of the page that changed.

const TOKEN = window.ABV_TOKEN;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let state = { games: [], jobs: [], app: { version: 0, newVersion: false }, maxBuilders: 3 };
let route = { name: 'gallery' };
let pic = 0;                               // which picture is showing on a game's page
let shown = { jobId: null, events: [] };   // the builder feed on screen
const drafts = new Map();                  // page -> { text, shot }: what is typed but not sent yet
let sending = false;
let hist = { key: '', open: new Set(), steps: new Map() };   // the "Earlier changes" list
let vers = { target: null, loadKey: '', list: [], open: false };   // the versions list (time machine)

// ------------------------------------------------------------------ server

async function api(path, body) {
  const res = await fetch(`/api/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-abv-token': TOKEN, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}

function connect() {
  const es = new EventSource(`/api/events?token=${TOKEN}`);
  es.addEventListener('state', (e) => { state = JSON.parse(e.data); update(); });
  es.addEventListener('jobev', (e) => {
    const { id, ev } = JSON.parse(e.data);
    if (id === shown.jobId) { shown.events.push(ev); drawFeed(true); }
  });
  es.addEventListener('toast', (e) => showToast(JSON.parse(e.data)));
  es.onerror = () => { /* the browser reconnects by itself */ };
}

// ------------------------------------------------------------------ sounds

let audio;
function blip(notes = [660, 880, 1320]) {
  try {
    audio = audio || new AudioContext();
    notes.forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t = audio.currentTime + i * 0.09;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(g).connect(audio.destination);
      o.start(t); o.stop(t + 0.25);
    });
  } catch {}
}

// ------------------------------------------------------------------ helpers

const game = (id) => state.games.find((g) => g.id === id);
const active = (j) => j.status === 'running' || j.status === 'queued';
const isRunning = (j) => j.status === 'running';

// Only touch the page when something really changed, so open sections,
// scroll positions and hover effects are left alone.
function setHtml(el, html) {
  if (!el || el._html === html) return;
  el._html = html;
  el.innerHTML = html;
}

function ago(ts) {
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 14) return `${d} days ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
function took(ms) {
  const m = Math.round(ms / 60000);
  return m < 1 ? 'less than a minute' : m === 1 ? '1 minute' : `${m} minutes`;
}
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const jobName = (j) => (j.kind === 'new' ? 'a new game' : j.kind === 'app' ? 'ABVGames' : (game(j.gameId) || {}).name || 'a game');
const jobLink = (j) => (j.kind === 'new' ? '#/new' : j.kind === 'app' ? '#/app' : `#/game/${j.gameId}/change`);

function jobsFor(target) {
  if (target === '@new') return state.jobs.filter((j) => j.kind === 'new');
  if (target === '@app') return state.jobs.filter((j) => j.kind === 'app');
  return state.jobs.filter((j) => j.gameId === target && j.kind !== 'app');
}

function art(g, big = false) {
  const inner = g.hasScreenshot
    ? `<img class="shot" src="/art/${g.id}/screenshot?v=${g.stamp}" alt="">`
    : g.hasIcon ? `<img class="icon" src="/art/${g.id}/icon?v=${g.version}" alt="">` : `<span class="emoji">${esc(g.emoji)}</span>`;
  return `<div class="art${big ? ' hero' : ''}" style="--accent:${esc(g.color)}">${inner}</div>`;
}

function playButton(g, small = true) {
  const s = small ? ' small' : '';
  if (g.playing) return `<button class="btn stop${s}" data-do="stop" data-id="${g.id}">⏹ Stop v${g.playing}</button>`;
  if (g.newVersion) return `<button class="btn sun${s}" data-do="restart" data-id="${g.id}">🔄 Restart to see new version</button>`;
  if (g.running) return `<button class="btn stop${s}" data-do="stop" data-id="${g.id}">⏹ Stop</button>`;
  return `<button class="btn play${s}" data-do="play" data-id="${g.id}">▶ Play</button>`;
}

// ------------------------------------------------------------------ gallery

function galleryHtml() {
  const building = state.jobs.filter((j) => j.kind === 'new' && active(j));
  const cards = state.games.map((g) => {
    const ribbon = g.build === 'queued' ? '<span class="ribbon wait">⏳ Waiting in line</span>'
      : g.busy ? '<span class="ribbon build">🔨 Building…</span>'
      : g.playing ? `<span class="ribbon live">🕰️ Playing v${g.playing}</span>`
      : g.newVersion ? '<span class="ribbon new">✨ New version</span>'
      : g.running ? '<span class="ribbon live">▶ Playing</span>' : '';
    return `<div class="card" style="--accent:${esc(g.color)}" data-go="#/game/${g.id}">
      ${ribbon}${g.version ? `<span class="ver">v${g.version}</span>` : ''}
      ${art(g)}
      <div class="body">
        <h3>${esc(g.emoji)} ${esc(g.name)}</h3>
        <p>${esc(g.tagline)}</p>
        <div class="row">
          ${playButton(g)}
          <button class="btn small" data-go="#/game/${g.id}/change">✏️ Change it</button>
        </div>
      </div>
    </div>`;
  }).join('');
  const maker = building.length
    ? `<div class="card newgame" data-go="#/new">
        <div class="spin" style="width:54px;height:54px;border-width:7px"></div>
        <h3>${isRunning(building[0]) ? 'Building your new game…' : 'Your new game is waiting in line…'}</h3>
        <p>${esc(isRunning(building[0]) ? building[0].lastStep || 'Getting ready' : 'It starts when a builder is free.')}</p>
        <button class="btn small white" data-go="#/new">👀 Watch</button>
      </div>`
    : `<div class="card newgame" data-go="#/new">
        <div class="big">✨</div>
        <h3>Make a new game</h3>
        <p>Say what you want. The builder makes it.</p>
        <button class="btn magic" data-go="#/new">Start building</button>
      </div>`;
  return `<div class="hello">
      <div><h1>Your games</h1><p>Play one, change one, or make a brand new one.</p></div>
    </div>
    <div class="grid">${maker}${cards}</div>`;
}

// ------------------------------------------------------------------ pages

const IDEAS = {
  game: [['🐛 Fix a bug', 'There is a bug: '], ['✨ Add something', 'Please add '], ['🔥 Make it harder', 'Make the game harder: '],
    ['🎨 Make it look cooler', 'Make it look cooler: '], ['🔊 More sounds', 'Add more sound effects for '], ['🏆 New level', 'Add a new level where ']],
  new: [['🦖 Dino runner', 'A game where a dinosaur runs and jumps over lava and collects eggs.'],
    ['🚀 Space delivery', 'A game where I fly a rocket between planets delivering pizza and dodging asteroids.'],
    ['🐱 Cat cafe', 'A game where cats run a cafe and I have to serve fish snacks before time runs out.'],
    ['🏰 Castle defense', 'A game where I defend a blocky castle from silly slime monsters with a catapult.'],
    ['🏎️ Racing', 'A racing game with go-karts on a rainbow track with speed boosts.']],
  app: [['🎨 New colours', 'Change the colours of ABVGames to '], ['🔎 Search box', 'Add a search box to find games by name.'],
    ['⭐ Favourites', 'Let me mark games as favourites and show them first.']],
};

function composerHtml(target, title, sub, placeholder, ideas) {
  return `<div class="panel" id="composer">
    <h2>${title}</h2>
    <p class="sub">${sub}</p>
    <textarea id="ask" rows="3" maxlength="4000" placeholder="${esc(placeholder)}"></textarea>
    <div id="thumb"></div>
    <div class="chips">${ideas.map(([label, text]) => `<button class="chip" data-fill="${esc(text)}">${label}</button>`).join('')}</div>
    <div class="send">
      <button class="btn magic" id="send" data-target="${esc(target)}" disabled>✨ Build it</button>
      <label class="model" title="Which Claude model builds this"><span>🤖</span><select id="model"></select></label>
      <span id="snapslot"></span>
      <span class="grow"></span>
      <span class="hint" id="count"></span>
      <span class="hint" id="sendhint"></span>
    </div>
    <div class="oops" id="oops"></div>
    <div class="usage" id="usage"></div>
  </div>
  <div id="builder"></div>
  <div id="queue"></div>
  <div id="past"></div>`;
}

// What kind of game it is, as little badges. They come from abvgames.json.
function badges(g) {
  const list = [];
  if (g.genre) list.push(['🎲', g.genre]);
  if (g.players) list.push(g.players === '1' ? ['👤', '1 player'] : ['👥', `${g.players.replace('-', ' to ')} players`]);
  if (g.online) list.push(['🌍', 'Play friends online']);
  if (g.sameScreen) list.push(['🛋️', 'Share one screen']);
  if (g.controls) list.push(['🎮', g.controls]);
  if (g.kind === 'web') list.push(g.touch ? ['📱', 'iPad and phones'] : ['⌨️', 'Needs a keyboard']);
  return list.map(([icon, label]) => `<span class="badge"><i>${icon}</i>${esc(label)}</span>`).join('');
}

// The "On the website" panel on a game's page.
function websiteHtml(g) {
  const ws = state.website || {}, w = g.website;
  const where = ws.live ? 'the website' : 'the website preview';
  let line, buttons = '';
  if (g.kind !== 'web') line = 'Desktop games like this one cannot go on the website.';
  else if (!w) {
    line = `Only on this computer. Put it on ${where} so anyone can play it.`;
    buttons = `<button class="btn" data-do="web-on" data-id="${g.id}"${ws.busy ? ' disabled' : ''}>🌍 Put version ${g.version} on ${where}</button>`;
  } else {
    line = w.version === g.version ? `Version ${w.version} is on ${where}.`
      : `${where[0].toUpperCase() + where.slice(1)} has version ${w.version}. This computer has version ${g.version}.`;
    buttons = (w.version !== g.version ? `<button class="btn play" data-do="web-on" data-id="${g.id}"${ws.busy ? ' disabled' : ''}>🌍 Put version ${g.version} on ${where}</button>` : '')
      + `<a class="btn" href="${esc(w.url)}" target="_blank" rel="noopener">↗ Open it there</a>`
      + `<button class="btn stop" data-do="web-off" data-id="${g.id}"${ws.busy ? ' disabled' : ''}>Take it off</button>`;
  }
  const last = ws.busy ? '<span class="hint"><span class="spin" style="width:14px;height:14px;border-width:3px;display:inline-block;vertical-align:-2px"></span> Sending to the website…</span>'
    : ws.last && !ws.last.ok ? `<span class="hint" style="color:var(--red)">${esc(ws.last.message)}</span>` : '';
  return `<div class="panel webpanel"><h2>🌍 On the website</h2><p class="sub">${esc(line)}${ws.live ? '' : ' (The real website is not set up yet; this shows a preview on this computer.)'}</p>
    <div class="actions">${buttons}${last}</div></div>`;
}

// A game's own page: big pictures, what it is, and the Play and Change it buttons.
function showHtml(g) {
  const n = g.shots.length;
  pic = Math.min(pic, Math.max(0, n - 1));
  const stage = n
    ? `<img class="shot" id="s-big" src="/art/${g.id}/shot/${pic}?v=${g.shots[pic]}" alt="">`
    : g.hasIcon ? `<img class="icon" src="/art/${g.id}/icon?v=${g.version}" alt="">` : `<span class="emoji">${esc(g.emoji)}</span>`;
  const thumbs = n > 1 ? `<div class="thumbs">${g.shots.map((stamp, i) =>
    `<button class="${i === pic ? 'on' : ''}" data-pic="${i}" aria-label="Picture ${i + 1}"><img src="/art/${g.id}/shot/${i}?v=${stamp}" alt=""></button>`).join('')}</div>` : '';
  return `<a class="back" href="#/">← All games</a>
  <div class="show" style="--accent:${esc(g.color)}">
    <div class="stage">
      ${stage}
      <div class="stage-info">
        <div class="stage-text">
          <h1>${g.hasIcon ? `<img src="/art/${g.id}/icon?v=${g.version}" alt="">` : esc(g.emoji)} ${esc(g.name)}</h1>
          <p>${esc(g.tagline)}</p>
        </div>
        <div id="s-actions"></div>
      </div>
    </div>
    ${thumbs}
    <div class="badges">${badges(g)}${g.version ? `<span class="badge dim">Version ${g.version}</span>` : ''}</div>
    <div id="s-note"></div>
    <div id="s-web"></div>
    ${g.description ? `<div class="panel about"><h2>About this game</h2>${g.description.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
  </div>`;
}

function gameHtml(g) {
  return `<a class="back" href="#/game/${g.id}">← ${esc(g.name)}</a>
  <div class="cols">
    <div class="side">
      ${art(g, true)}
      <h1>${esc(g.emoji)} ${esc(g.name)}</h1>
      <p class="tag">${esc(g.tagline)}</p>
      <div id="g-actions"></div>
      <div class="panel" id="g-settings"></div>
      <div id="versions"></div>
    </div>
    <div>
      ${composerHtml(g.id, 'What should we change?', 'Ask for something new, or tell the builder about a bug.',
        `Like: "Add a jetpack" or "The car gets stuck in the wall"`, IDEAS.game)}
    </div>
  </div>`;
}

function newHtml() {
  return `<a class="back" href="#/">← All games</a>
  <div style="max-width:760px;margin:0 auto">
    ${composerHtml('@new', '✨ Make a new game', 'Describe your game. What is it like? What do you do? How do you win?',
      'Like: "A game where a penguin slides down a mountain and collects fish"', IDEAS.new)}
  </div>`;
}

function appHtml() {
  return `<a class="back" href="#/">← All games</a>
  <div class="cols">
    <div class="side">
      <div class="art hero" style="--accent:#7b5cff"><img class="icon" src="/app-icon.svg" alt=""></div>
      <h1>🛠️ ABVGames</h1>
      <p class="tag">The app you are using right now. It can change itself too!</p>
      <div id="a-status"></div>
      <div id="versions"></div>
    </div>
    <div>
      ${composerHtml('@app', 'How should ABVGames get better?', 'Ask for a new feature, a new look, or tell the builder what is annoying.',
        'Like: "Add a search box" or "Show my newest game first"', IDEAS.app)}
    </div>
  </div>`;
}

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  const c = h.split('/')[2];
  if (a === 'game' && b) return { name: c === 'change' ? 'game' : 'show', id: b };
  if (a === 'new') return { name: 'new' };
  if (a === 'app') return { name: 'app' };
  return { name: 'gallery' };
}

const target = () => (route.name === 'game' ? route.id : route.name === 'new' ? '@new' : route.name === 'app' ? '@app' : null);

// Draw the whole page (when moving between pages).
function draw() {
  route = parseRoute();
  shown = { jobId: null, events: [] };
  hist = { key: '', open: new Set(), steps: new Map() };
  vers = { target: null, loadKey: '', list: [], open: false };
  const page = $('#page');
  page._html = null;
  if (route.name === 'game') {
    const g = game(route.id);
    if (!g) { page.innerHTML = '<div class="empty">Looking for that game…</div>'; return; }
    page.innerHTML = gameHtml(g);
  } else if (route.name === 'show') {
    const g = game(route.id);
    if (!g) { page.innerHTML = '<div class="empty">Looking for that game…</div>'; return; }
    if (page.dataset.route !== 'show' + g.id) pic = 0;
    page.innerHTML = showHtml(g);
    page._shown = JSON.stringify([g.shots, g.name, g.tagline, g.description, g.genre, g.players, g.online, g.sameScreen, g.controls, g.version]);
  } else if (route.name === 'new') page.innerHTML = newHtml();
  else if (route.name === 'app') page.innerHTML = appHtml();
  else page.innerHTML = '';
  page.dataset.route = route.name + (route.id || '');
  window.scrollTo(0, 0);
  const ask = $('#ask');
  if (ask) {
    // Bring back what was typed here before.
    ask.value = (drafts.get(target()) || {}).text || '';
    drawThumb();
  }
  update();
  if (ask) { ask.focus(); ask.setSelectionRange(ask.value.length, ask.value.length); }
}

// Refresh the live parts of the page (when the server says something changed).
function update() {
  drawTop();
  if (route.name === 'gallery') { setHtml($('#page'), galleryHtml()); return; }
  if (route.name === 'show') {
    const g = game(route.id);
    if (!g) return;
    // Redraw the whole page only when the game itself changed (a new picture, a new version).
    const now = JSON.stringify([g.shots, g.name, g.tagline, g.description, g.genre, g.players, g.online, g.sameScreen, g.controls, g.version]);
    if (!$('.show') || $('#page')._shown !== now) { $('#page')._shown = now; $('#page').innerHTML = showHtml(g); }
    setHtml($('#s-actions'), `${playButton(g, false)}
      ${g.running && g.newVersion ? `<button class="btn stop" data-do="stop" data-id="${g.id}">⏹ Stop</button>` : ''}
      <button class="btn" data-go="#/game/${g.id}/change">✏️ Change it</button>`);
    setHtml($('#s-note'), g.build === 'queued' ? `<div class="note">⏳ A change to this game is waiting in line. <button class="btn small" data-go="#/game/${g.id}/change">👀 Watch</button></div>`
      : g.busy ? `<div class="note">🔨 A builder is changing this game right now. <button class="btn small" data-go="#/game/${g.id}/change">👀 Watch</button></div>`
      : g.playing ? `<div class="note">🕰️ You are playing old version ${g.playing}. <button class="btn play small" data-do="restart" data-id="${g.id}">▶ Play the newest</button></div>` : '');
    setHtml($('#s-web'), websiteHtml(g));
    return;
  }
  if (route.name === 'game') {
    const g = game(route.id);
    if (!g) return;
    if (!$('#composer')) return draw();   // the game just appeared
    setHtml($('#g-actions'), g.playing
      ? `<div class="note">🕰️ You are playing old version ${g.playing}.
          <div class="actions"><button class="btn stop small" data-do="stop" data-id="${g.id}">⏹ Stop</button>
          <button class="btn play small" data-do="restart" data-id="${g.id}">▶ Play the newest</button></div></div>`
      : `<div class="actions">${playButton(g, false)}
      ${g.running && g.newVersion ? `<button class="btn stop" data-do="stop" data-id="${g.id}">⏹ Stop</button>` : ''}
      ${g.version ? `<span class="hint">Version ${g.version}</span>` : ''}</div>`);
    setHtml($('#g-settings'), `<div class="setting">
      <div class="txt"><b>Add icon to Apps</b><span>${g.appsIcon === 'system' ? 'This game is already in the Apps menu.' : 'Put this game in the Apps menu, like a real app.'}</span></div>
      <button class="switch ${g.appsIcon !== 'off' ? 'on' : ''}" data-do="icon" data-id="${g.id}" data-on="${g.appsIcon === 'off' ? 1 : 0}" ${g.appsIcon === 'system' ? 'disabled' : ''} aria-label="Add icon to Apps"></button>
    </div>`);
    const canSnap = g.running && !g.playing;
    setHtml($('#snapslot'), g.canSnap ? `<span ${canSnap ? '' : 'title="Play the game first. Then you can add a picture of it."'}><button class="btn small" data-do="snap" data-id="${g.id}" ${canSnap ? '' : 'disabled'}>📸 Add a picture of the game</button></span>` : '');
  }
  if (route.name === 'app') {
    const busy = state.jobs.filter(isRunning).length, waiting = state.jobs.filter((j) => j.status === 'queued').length;
    setHtml($('#a-status'), `<div class="actions">
        ${state.app.newVersion ? '<button class="btn sun" data-do="restart-app">🔄 Restart to see new version</button>' : ''}
        <span class="hint">Version ${state.app.version}</span></div>
      <div class="panel"><div class="setting"><div class="txt"><b>🔨 Builders</b>
        <span>${busy ? `${busy} of ${state.maxBuilders} working right now` : `All ${state.maxBuilders} are free`}${waiting ? `, ${waiting} waiting in line` : ''}. Each one works on a different game.</span></div></div></div>`);
  }
  drawBuilder();
  drawVersions();
  loadVersions();
}

// Which model builds the next request, and how much Claude usage is left.
const WINDOW_NAMES = { five_hour: 'Next 5 hours', seven_day: 'This week', seven_day_opus: 'Opus this week', seven_day_sonnet: 'Sonnet this week' };
function soon(ms) {
  const d = new Date(ms), today = new Date();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === today.toDateString() ? time : `${d.toLocaleDateString([], { weekday: 'short' })} ${time}`;
}
function drawUsage() {
  const u = state.usage;
  const sel = $('#model');
  if (!u || !sel) return;
  if (!sel.dataset.ready) {
    const label = (c) => c === 'auto' ? 'Auto: Fable, then Opus' : u.models[c].name;
    sel.innerHTML = u.choices.map((c) => `<option value="${c}">${esc(label(c))}</option>`).join('');
    sel.value = u.choice;
    sel.dataset.ready = '1';
  }
  for (const o of sel.options) {
    const m = u.models[o.value];
    o.textContent = o.value === 'auto' ? (u.models.fable.outUntil ? 'Auto: Opus (Fable is used up)' : 'Auto: Fable, then Opus')
      : m.name + (m.outUntil ? ` (used up until ${soon(m.outUntil)})` : '');
  }
  const bars = u.windows.filter((w) => WINDOW_NAMES[w.name] || w.status === 'rejected').map((w) => {
    const pct = Math.round(w.utilization * 100);
    const name = WINDOW_NAMES[w.name] || (w.name.includes('overage') ? 'Fable this week' : w.name.replace(/_/g, ' '));
    return `<div class="ubar${pct >= 90 ? ' hot' : ''}" title="Resets ${esc(soon(w.resetsAt))}"><span>${esc(name)}</span>
      <i style="--p:${Math.min(100, pct)}%"></i><b>${pct}% used</b><small>resets ${esc(soon(w.resetsAt))}</small></div>`;
  }).join('');
  const outs = Object.values(u.models).filter((m) => m.outUntil).map((m) => `🔋 ${esc(m.name)} is used up until ${esc(soon(m.outUntil))}.`).join(' ');
  setHtml($('#usage'), `<div class="uhead"><b>Claude usage</b>
      <button class="btn small" data-do="usage-check" ${u.checking ? 'disabled' : ''}>${u.checking ? 'Checking…' : '↻ Check now'}</button>
      <span class="hint">${u.at ? 'Last checked ' + ago(u.at) : 'Not checked yet'}</span></div>
    ${outs ? `<p class="uout">${outs}</p>` : ''}${bars}`);
}

function drawTop() {
  drawUsage();
  const list = state.jobs.filter(active).sort((a, b) => isRunning(b) - isRunning(a));
  const pills = list.slice(0, 3).map((j) => `<a class="busy-pill${isRunning(j) ? '' : ' wait'}" href="${jobLink(j)}" title="${isRunning(j) ? 'Building' : 'Waiting in line'}">
    ${isRunning(j) ? '<div class="spin"></div>' : '<i>⏳</i>'}<span>${esc(jobName(j))}</span></a>`).join('');
  setHtml($('#busy'), pills + (list.length > 3 ? `<span class="busy-pill wait"><span>+${list.length - 3} more</span></span>` : ''));
  const ws = state.website;
  setHtml($('#site'), ws ? `<a class="ghost" href="${esc(ws.url)}" target="_blank" rel="noopener" title="${ws.live ? 'Open the website' : 'Open the website preview'}">🌍 <span>${ws.live ? 'Website' : 'Website preview'}</span></a>` : '');
  setHtml($('#appbar'), state.app.newVersion
    ? `<div class="banner">✨ ABVGames has a new version! <button class="btn small white" data-do="restart-app">🔄 Restart to see new version</button></div>` : '');
}

// ------------------------------------------------------------------ the ask box

function drawThumb() {
  const shot = (drafts.get(target()) || {}).shot;
  setHtml($('#thumb'), shot ? `<div class="thumb"><img src="/shots/${esc(shot)}" alt="Picture of the game"><button data-do="unsnap" aria-label="Remove picture">✕</button></div>` : '');
}

// Grow the box with the text, remember the draft, and only wake the Build
// button up when there is something to build.
function syncComposer() {
  const ask = $('#ask'), send = $('#send');
  if (!ask || !send) return;
  const t = target();
  const max = Math.round(innerHeight * 0.5);
  ask.style.height = 'auto';
  const want = ask.scrollHeight + 4;
  ask.style.height = `${Math.min(want, max)}px`;
  ask.style.overflowY = want > max ? 'auto' : 'hidden';
  drafts.set(t, { ...(drafts.get(t) || { shot: null }), text: ask.value });
  const len = ask.value.trim().length, ready = len >= 3;
  const lineUp = jobsFor(t).some(active);
  send.disabled = !ready || sending;
  const label = sending ? 'Sending…' : lineUp ? '➕ Add to the line' : '✨ Build it';
  if (send.textContent !== label) send.textContent = label;
  $('#sendhint').textContent = !ready ? (len ? 'Tell me a bit more…' : 'Type your idea first')
    : lineUp ? 'It starts when the one before is done · Ctrl + Enter' : 'Ctrl + Enter sends it';
  const left = 4000 - ask.value.length;
  $('#count').textContent = left < 600 ? `${left} letters left` : '';
}

// ------------------------------------------------------------------ versions

async function loadVersions() {
  const t = target();
  if (!t || t === '@new') return;
  const stamp = t === '@app' ? state.app.version : (game(t) || {}).version;
  const key = `${t}:${stamp}:${jobsFor(t).filter((j) => !active(j)).length}`;
  if (vers.loadKey === key) return;
  vers.loadKey = key;
  try {
    const data = await api(t === '@app' ? 'app/versions' : `games/${t}/versions`);
    if (target() !== t) return;
    vers.target = t;
    vers.list = data.versions || [];
    drawVersions();
    drawBuilder();
  } catch {}
}

function drawVersions() {
  const box = $('#versions');
  if (!box) return;
  const t = target();
  const list = vers.target === t ? vers.list : [];
  if (list.length < 2) { setHtml(box, ''); return; }
  const g = t === '@app' ? null : game(t);
  const rows = list.map((v) => {
    const job = v.jobId ? state.jobs.find((j) => j.id === v.jobId) : null;
    let side = '';
    if (g && g.playing === v.version) side = '<span class="tagme live">Playing</span>';
    else if (v.newest) side = g && g.playing ? `<button class="btn small play" data-do="restart" data-id="${g.id}">▶ Play</button>` : '<span class="tagme">Newest</span>';
    else if (g) side = `<button class="btn small" data-do="play-version" data-id="${g.id}" data-sha="${esc(v.sha)}">▶ Play</button>`;
    if (g && g.kind === 'web') side += g.website && g.website.sha === v.sha ? ' <span class="tagme live" title="This version is on the website">🌍</span>'
      : ` <button class="btn small" data-do="web-on" data-id="${g.id}" data-sha="${esc(v.sha)}" title="Put this version on the website">🌍</button>`;
    return `<div class="ver-row${g && g.playing === v.version ? ' now' : ''}">
      <span class="vnum">v${v.version}</span>
      <div class="vtxt"><b>${esc(job ? job.prompt : v.subject)}</b><span>${ago(v.at)}</span></div>${side}</div>`;
  }).join('');
  setHtml(box, `<details class="panel fold" id="vfold" ${vers.open ? 'open' : ''}>
    <summary><span class="one">${g ? '🕰️ Time machine' : '📜 What changed'}</span><span class="meta">${list.length} versions</span></summary>
    <p class="sub">${g ? 'Play the game the way it used to be. Your newest version stays safe, and old versions keep their own saved games.' : 'Every change that was made to ABVGames, newest first.'}</p>
    <div class="vers">${rows}</div></details>`);
}

// The builder panel: the request being worked on (or the last one) and its
// feed, then the requests waiting in line, then the earlier ones.
async function drawBuilder() {
  const t = target();
  const box = $('#builder');
  if (!t || !box) return;
  const all = jobsFor(t), act = all.filter(active);
  const job = act.find(isRunning) || act[0] || all[all.length - 1];
  syncComposer();

  const queue = act.filter((j) => j !== job);
  setHtml($('#queue'), queue.length ? `<div class="panel"><h2>⏳ Up next</h2><p class="sub">These start by themselves, one after the other.</p><div class="past">
    ${queue.map((j) => `<div class="qrow"><span>“${esc(j.prompt)}”</span><button class="btn small stop" data-do="cancel" data-id="${j.id}">Remove</button></div>`).join('')}</div></div>` : '');
  drawPast(all, job);

  if (!job) { setHtml(box, ''); shown = { jobId: null, events: [] }; return; }
  if (shown.jobId !== job.id) {
    shown = { jobId: job.id, events: [] };
    box._html = null;
    box.innerHTML = `<div class="panel"><div id="jobhead"></div>
      <div class="asked"><small>You asked</small>${esc(job.prompt)}${job.shot ? `<div class="thumb"><img src="/shots/${esc(job.shot)}" alt=""></div>` : ''}</div>
      <div class="feed" id="feed"></div><div id="result"></div></div>`;
    const id = job.id;
    try {
      const data = await api(`jobs/${id}`);
      if (shown.jobId === id) { shown.events = data.events; drawFeed(false); }
    } catch {}
  }
  const waitWhy = job.wait === 'full' ? `All ${state.maxBuilders} builders are busy. It starts when one is free.`
    : job.kind === 'new' ? 'One new game is built at a time. It starts when the other one is done.'
    : 'It starts when the change before it is done.';
  setHtml($('#jobhead'), !active(job) ? ''
    : isRunning(job)
      ? `<div class="job-head"><div class="spin"></div>
          <div class="what"><b>The builder is working…</b><span>${esc(job.lastStep || 'Getting ready')}</span></div>
          <span class="clock" data-since="${job.startedAt}" title="How long it has been working"></span>
          <button class="btn small stop" data-do="cancel" data-id="${job.id}">Stop</button></div>`
      : `<div class="job-head"><div class="hourglass">⏳</div>
          <div class="what"><b>Waiting in line…</b><span>${waitWhy}</span></div>
          <button class="btn small stop" data-do="cancel" data-id="${job.id}">Remove</button></div>`);
  tickClocks();
  let res = '';
  if (!active(job)) {
    const g = job.gameId ? game(job.gameId) : null;
    let buttons = '';
    if (job.status === 'done' && job.kind === 'app') buttons = state.app.newVersion ? '<button class="btn sun" data-do="restart-app">🔄 Restart to see new version</button>' : '';
    else if (job.status === 'done' && g) buttons = playButton(g, false) + (route.name === 'new' ? ` <button class="btn" data-go="#/game/${g.id}/change">✏️ Change it</button>` : '');
    else if (job.status !== 'done') buttons = `<button class="btn" data-do="again" data-id="${job.id}">↩ Try again</button>`;
    const meta = [job.startedAt && job.finishedAt ? `Took ${took(job.finishedAt - job.startedAt)}` : '', job.steps ? `${job.steps} steps` : '', job.finishedAt ? ago(job.finishedAt) : ''].filter(Boolean).join(' · ');
    res = `<div class="result ${job.status}">${job.status === 'done' ? '🎉 ' : job.status === 'failed' ? '😵 ' : ''}${esc(job.summary)}${buttons ? `<div class="actions">${buttons}</div>` : ''}${meta ? `<div class="meta">${meta}</div>` : ''}</div>`;
  }
  setHtml($('#result'), res);
}

function tickClocks() {
  for (const el of document.querySelectorAll('.clock[data-since]')) el.textContent = `⏱ ${clock(Date.now() - Number(el.dataset.since))}`;
}
setInterval(tickClocks, 1000);

const STATUS_ICON = { done: '✅', failed: '😵', cancelled: '✋' };

function stepsHtml(events) {
  const evs = events.filter((e) => e.t !== 'end');
  for (let i = evs.length - 1; i >= 0; i--) if (evs[i].t === 'say') { evs.splice(i, 1); break; }
  return evs.map((e) => e.t === 'say'
    ? `<div class="say">${esc(e.text)}</div>`
    : `<div class="step"><i>${esc(e.icon || '•')}</i><span>${esc(e.text)}</span></div>`).join('') || '<div class="step"><span>Nothing was written down for this one.</span></div>';
}

// Earlier requests: one folded line each. Open one to read it all, ask for
// it again, see the builder's steps, or play the game as it was right after.
function drawPast(all, job) {
  const box = $('#past');
  if (!box) return;
  const t = target();
  const past = all.filter((j) => !active(j) && j !== job).slice(-15).reverse();
  const g = t && t[0] !== '@' ? game(t) : null;
  const made = new Map();   // job id -> the newest version that job made
  if (vers.target === t) for (const v of vers.list) if (v.jobId && !made.has(v.jobId)) made.set(v.jobId, v);
  const key = [t, g ? g.playing : '', Math.floor(Date.now() / 300000), [...hist.steps.keys()].join(),
    ...past.map((j) => `${j.id}${j.status}${(made.get(j.id) || {}).version || ''}`)].join('|');
  if (key === hist.key) return;
  hist.key = key;
  if (!past.length) { setHtml(box, ''); return; }
  const items = past.map((j) => {
    const v = made.get(j.id);
    const steps = hist.steps.get(j.id);
    let play = '';
    if (g && v && g.playing === v.version) play = '<span class="tagme live">Playing this version</span>';
    else if (g && v && !v.newest) play = `<button class="btn small" data-do="play-version" data-id="${g.id}" data-sha="${esc(v.sha)}">▶ Play version ${v.version}</button>`;
    return `<details class="fold item" data-job="${j.id}" ${hist.open.has(j.id) ? 'open' : ''}>
      <summary><i>${STATUS_ICON[j.status] || '•'}</i><span class="one">${esc(j.prompt)}</span>
        <span class="meta">${v ? `v${v.version} · ` : ''}${ago(j.finishedAt || j.createdAt)}</span></summary>
      <div class="inner">
        <div class="asked"><small>You asked</small>${esc(j.prompt)}${j.shot ? `<div class="thumb"><img src="/shots/${esc(j.shot)}" alt=""></div>` : ''}</div>
        <div class="answer ${j.status}"><small>${j.status === 'done' ? 'The builder said' : j.status === 'failed' ? 'It got stuck' : 'It was stopped'}</small>${esc(j.summary)}</div>
        <div class="actions">
          <button class="btn small" data-do="again" data-id="${j.id}">↩ Ask again</button>
          ${play}
          ${j.steps ? `<button class="btn small" data-do="steps" data-id="${j.id}">👣 ${steps ? 'Hide' : 'Show'} the ${j.steps} steps</button>` : ''}
          ${j.startedAt && j.finishedAt ? `<span class="hint">Took ${took(j.finishedAt - j.startedAt)}</span>` : ''}
        </div>
        ${steps ? `<div class="feed mini">${stepsHtml(steps)}</div>` : ''}
      </div></details>`;
  }).join('');
  setHtml(box, `<div class="panel"><h2>📚 Earlier changes <span class="count">${past.length}</span></h2>
    <p class="sub">Tap one to open it.</p><div class="past">${items}</div></div>`);
}

function drawFeed(stick) {
  const feed = $('#feed');
  if (!feed) return;
  const nearEnd = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
  // The last "say" of a finished job is shown in the result box instead.
  const evs = shown.events.filter((e) => e.t !== 'end');
  const ended = shown.events.some((e) => e.t === 'end' && e.status === 'done');
  if (ended) { for (let i = evs.length - 1; i >= 0; i--) if (evs[i].t === 'say') { evs.splice(i, 1); break; } }
  feed.innerHTML = evs.map((e) => e.t === 'say'
    ? `<div class="say">${esc(e.text)}</div>`
    : `<div class="step"><i>${esc(e.icon || '•')}</i><span>${esc(e.text)}</span></div>`).join('');
  if (!stick || nearEnd) feed.scrollTop = feed.scrollHeight;
}

// ------------------------------------------------------------------ toasts

function showToast(t) {
  const el = document.createElement('div');
  el.className = `toast ${t.kind === 'oops' ? 'oops' : ''}`;
  const labels = { 'restart-game': '🔄 Restart to see new version', 'restart-app': '🔄 Restart to see new version', play: '▶ Play it' };
  const doWhat = { 'restart-game': 'restart', 'restart-app': 'restart-app', play: 'play' }[t.action];
  el.innerHTML = `<div class="ico">${t.kind === 'oops' ? '😵' : '🎉'}</div>
    <div class="txt"><b>${esc(t.title)}</b><span>${esc(t.text || '')}</span>
      ${t.action ? `<div><button class="btn small white" data-do="${doWhat}" data-id="${esc(t.gameId || '')}" data-close="1">${labels[t.action]}</button></div>`
        : t.gameId ? `<div><button class="btn small white" data-go="#/game/${esc(t.gameId)}/change" data-close="1">See what happened</button></div>` : ''}
    </div><button class="x" data-close="1" aria-label="Close">✕</button>`;
  $('#toasts').append(el);
  blip(t.kind === 'oops' ? [330, 247] : [660, 880, 1320]);
  // Toasts tidy themselves away, so a few builds finishing do not pile up.
  setTimeout(() => el.remove(), t.kind === 'oops' ? 20000 : 45000);
}

// ------------------------------------------------------------------ actions

async function sendRequest() {
  const ask = $('#ask'), send = $('#send');
  if (!ask || !send || send.disabled || sending) return;
  const t = send.dataset.target;
  $('#oops').textContent = '';
  sending = true;
  syncComposer();
  try {
    await api('jobs', { target: t, prompt: ask.value, shot: (drafts.get(t) || {}).shot || null, model: $('#model') ? $('#model').value : undefined });
    drafts.delete(t);
    if (target() === t) { ask.value = ''; drawThumb(); }
    blip([523, 784]);
  } catch (err) { $('#oops').textContent = err.message; }
  sending = false;
  syncComposer();
}

// Put some words in the ask box without throwing away what is already there.
function addToAsk(text) {
  const ask = $('#ask');
  if (!ask) return;
  ask.value = ask.value.trim() ? `${ask.value.replace(/\s+$/, '')}\n${text}` : text;
  syncComposer();
  ask.focus();
  ask.setSelectionRange(ask.value.length, ask.value.length);
  ask.scrollTop = ask.scrollHeight;
  $('#composer').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

document.addEventListener('click', async (e) => {
  const close = e.target.closest('[data-close]');
  const fill = e.target.closest('[data-fill]');
  const act = e.target.closest('[data-do]');
  const go = e.target.closest('[data-go]');
  const thumb = e.target.closest('[data-pic]');
  if (thumb && route.name === 'show') {   // look at another picture
    const g = game(route.id);
    pic = Number(thumb.dataset.pic);
    if (g && $('#s-big')) $('#s-big').src = `/art/${g.id}/shot/${pic}?v=${g.shots[pic]}`;
    for (const b of document.querySelectorAll('.thumbs button')) b.classList.toggle('on', b === thumb);
    return;
  }
  if (fill) return addToAsk(fill.dataset.fill);
  if (e.target.closest('#send')) return sendRequest();
  if (act) {
    e.stopPropagation();
    const id = act.dataset.id;
    try {
      switch (act.dataset.do) {
        case 'play': await api(`games/${id}/play`, {}); break;
        case 'stop': await api(`games/${id}/stop`, {}); break;
        case 'restart': await api(`games/${id}/restart`, {}); break;
        case 'icon': await api(`games/${id}/icon`, { on: act.dataset.on === '1' }); break;
        case 'usage-check': await api('usage/check', {}); break;
        case 'web-on': await api(`games/${id}/website`, { on: true, sha: act.dataset.sha || null }); break;
        case 'web-off': await api(`games/${id}/website`, { on: false }); break;
        case 'cancel': await api(`jobs/${id}/cancel`, {}); break;
        case 'restart-app':
          await api('app/restart', {});
          document.body.innerHTML = '<div class="empty" style="padding-top:30vh"><div class="spin" style="margin:0 auto 20px;width:54px;height:54px;border-width:7px"></div><h1>Restarting ABVGames…</h1></div>';
          break;
        case 'play-version':
          act.disabled = true;
          act.textContent = 'Getting it ready…';
          await api(`games/${id}/play`, { sha: act.dataset.sha });
          break;
        case 'again': {
          const j = state.jobs.find((x) => x.id === id);
          if (j) addToAsk(j.prompt);
          break;
        }
        case 'steps':
          if (hist.steps.has(id)) hist.steps.delete(id);
          else hist.steps.set(id, (await api(`jobs/${id}`)).events);
          drawBuilder();
          break;
        case 'snap': {
          const { shot } = await api(`games/${id}/snap`, {});
          drafts.set(target(), { ...(drafts.get(target()) || { text: '' }), shot });
          drawThumb();
          break;
        }
        case 'unsnap': drafts.set(target(), { ...(drafts.get(target()) || { text: '' }), shot: null }); drawThumb(); break;
      }
    } catch (err) {
      const oops = $('#oops');
      if (oops && act.dataset.do === 'snap') oops.textContent = err.message;
      else showToast({ kind: 'oops', title: 'Oops', text: err.message });
      if (act.dataset.do === 'play-version') { act.disabled = false; act.textContent = '▶ Play'; }
    }
  } else if (go) {
    location.hash = go.dataset.go;
  }
  if (close) close.closest('.toast')?.remove();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'ask') { e.preventDefault(); sendRequest(); }
  if (e.key === 'Escape' && route.name !== 'gallery') {
    // Esc while typing just leaves the box. Esc again goes back to the games.
    if (e.target.id === 'ask' && e.target.value.trim()) e.target.blur();
    else location.hash = route.name === 'game' ? `#/game/${route.id}` : '#/';   // from "Change it" back to the game's page
  }
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && route.name === 'show') {
    const all = [...document.querySelectorAll('.thumbs button')];
    if (all.length) all[(pic + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].click();
  }
});
document.addEventListener('input', (e) => { if (e.target.id === 'ask') { $('#oops').textContent = ''; syncComposer(); } });
window.addEventListener('resize', syncComposer);
// Remember which folded sections are open, so live updates do not close them.
document.addEventListener('toggle', (e) => {
  const d = e.target;
  if (d.id === 'vfold') vers.open = d.open;
  else if (d.dataset && d.dataset.job) { if (d.open) hist.open.add(d.dataset.job); else hist.open.delete(d.dataset.job); }
}, true);

window.addEventListener('hashchange', draw);
state = await api('state');
draw();
connect();
