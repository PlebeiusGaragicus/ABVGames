// ABVGames window: gallery, game pages and the builder feed.
// Plain JavaScript, no libraries. The server pushes live updates over
// /api/events, and this file redraws the parts of the page that changed.

const TOKEN = window.ABV_TOKEN;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let state = { games: [], jobs: [], app: { version: 0, newVersion: false } };
let route = { name: 'gallery' };
let shown = { jobId: null, events: [] };   // the builder feed on screen
let draft = { shot: null };                // picture attached to the next request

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
  if (g.newVersion) return `<button class="btn sun${s}" data-do="restart" data-id="${g.id}">🔄 Restart to see new version</button>`;
  if (g.running) return `<button class="btn stop${s}" data-do="stop" data-id="${g.id}">⏹ Stop</button>`;
  return `<button class="btn play${s}" data-do="play" data-id="${g.id}">▶ Play</button>`;
}

// ------------------------------------------------------------------ gallery

function galleryHtml() {
  const building = state.jobs.filter((j) => j.kind === 'new' && active(j));
  const cards = state.games.map((g) => {
    const ribbon = g.busy ? '<span class="ribbon build">🔨 Building…</span>'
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
          <button class="btn small" data-go="#/game/${g.id}">✏️ Change it</button>
        </div>
      </div>
    </div>`;
  }).join('');
  const maker = building.length
    ? `<div class="card newgame" data-go="#/new">
        <div class="spin" style="width:54px;height:54px;border-width:7px"></div>
        <h3>Building your new game…</h3>
        <p>${esc(building[0].lastStep || 'Getting ready')}</p>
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
    <textarea id="ask" placeholder="${esc(placeholder)}"></textarea>
    <div id="thumb"></div>
    <div class="chips">${ideas.map(([label, text]) => `<button class="chip" data-fill="${esc(text)}">${label}</button>`).join('')}</div>
    <div class="send">
      <button class="btn magic" id="send" data-target="${esc(target)}">✨ Build it</button>
      <span id="snapslot"></span>
      <span class="grow"></span>
      <span class="hint" id="sendhint">Ctrl + Enter sends it</span>
    </div>
    <div class="oops" id="oops"></div>
  </div>
  <div id="builder"></div>
  <div id="past"></div>`;
}

function gameHtml(g) {
  return `<a class="back" href="#/">← All games</a>
  <div class="cols">
    <div class="side">
      ${art(g, true)}
      <h1>${esc(g.emoji)} ${esc(g.name)}</h1>
      <p class="tag">${esc(g.tagline)}</p>
      <div id="g-actions"></div>
      <div class="panel" style="margin-top:22px" id="g-settings"></div>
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
  <div style="max-width:760px;margin:0 auto">
    ${composerHtml('@app', '🛠️ Make ABVGames better', `This app can change itself too. You are on version ${state.app.version}.`,
      'Like: "Add a search box" or "Show my newest game first"', IDEAS.app)}
  </div>`;
}

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'game' && b) return { name: 'game', id: b };
  if (a === 'new') return { name: 'new' };
  if (a === 'app') return { name: 'app' };
  return { name: 'gallery' };
}

const target = () => (route.name === 'game' ? route.id : route.name === 'new' ? '@new' : route.name === 'app' ? '@app' : null);

// Draw the whole page (when moving between pages).
function draw() {
  route = parseRoute();
  shown = { jobId: null, events: [] };
  draft = { shot: null };
  const page = $('#page');
  if (route.name === 'game') {
    const g = game(route.id);
    if (!g) { page.innerHTML = '<div class="empty">Looking for that game…</div>'; return; }
    page.innerHTML = gameHtml(g);
  } else if (route.name === 'new') page.innerHTML = newHtml();
  else if (route.name === 'app') page.innerHTML = appHtml();
  else page.innerHTML = '';
  page.dataset.route = route.name + (route.id || '');
  window.scrollTo(0, 0);
  update();
  const ask = $('#ask');
  if (ask) ask.focus();
}

// Refresh the live parts of the page (when the server says something changed).
function update() {
  drawTop();
  if (route.name === 'gallery') { $('#page').innerHTML = galleryHtml(); return; }
  if (route.name === 'game') {
    const g = game(route.id);
    if (!g) return;
    if (!$('#composer')) return draw();   // the game just appeared
    $('#g-actions').innerHTML = `<div class="actions">${playButton(g, false)}
      ${g.running && g.newVersion ? `<button class="btn stop" data-do="stop" data-id="${g.id}">⏹ Stop</button>` : ''}
      ${g.version ? `<span class="hint">Version ${g.version}</span>` : ''}</div>`;
    $('#g-settings').innerHTML = `<div class="setting">
      <div class="txt"><b>Add icon to Apps</b><span>${g.appsIcon === 'system' ? 'This game is already in the Apps menu.' : 'Put this game in the Apps menu, like a real app.'}</span></div>
      <button class="switch ${g.appsIcon !== 'off' ? 'on' : ''}" data-do="icon" data-id="${g.id}" data-on="${g.appsIcon === 'off' ? 1 : 0}" ${g.appsIcon === 'system' ? 'disabled' : ''} aria-label="Add icon to Apps"></button>
    </div>`;
    $('#snapslot').innerHTML = g.running && g.canSnap ? `<button class="btn small" data-do="snap" data-id="${g.id}">📸 Add a picture of the game</button>` : '';
  }
  drawBuilder();
}

function drawTop() {
  const running = state.jobs.filter(active);
  const j = running.find((x) => x.status === 'running') || running[0];
  let pill = '';
  if (j) {
    const what = j.kind === 'new' ? 'a new game' : j.kind === 'app' ? 'ABVGames' : (game(j.gameId) || {}).name || 'a game';
    const link = j.kind === 'new' ? '#/new' : j.kind === 'app' ? '#/app' : `#/game/${j.gameId}`;
    pill = `<a class="busy-pill" href="${link}"><div class="spin"></div><span>Building ${esc(what)}${running.length > 1 ? ` (+${running.length - 1} waiting)` : ''}</span></a>`;
  }
  $('#busy').innerHTML = pill;
  $('#appbar').innerHTML = state.app.newVersion
    ? `<div class="banner">✨ ABVGames has a new version! <button class="btn small white" data-do="restart-app">🔄 Restart to see new version</button></div>` : '';
}

// The builder panel: the request being worked on (or the last one) and its feed.
async function drawBuilder() {
  const t = target();
  const box = $('#builder');
  if (!t || !box) return;
  const all = jobsFor(t);
  const job = all.filter(active).pop() || all[all.length - 1];
  const send = $('#send');
  const busy = !!(job && active(job));
  if (send) {
    send.disabled = busy;
    $('#sendhint').textContent = busy ? 'The builder is busy with your last idea.' : 'Ctrl + Enter sends it';
  }

  // Older requests
  const past = all.filter((j) => j !== job && j.status === 'done').slice(-5).reverse();
  $('#past').innerHTML = past.length ? `<div class="panel" style="margin-top:20px"><h2>Earlier changes</h2><p class="sub"></p><div class="past">
    ${past.map((j) => `<div class="item"><b>“${esc(j.prompt)}”</b><span>${esc(j.summary)}</span></div>`).join('')}</div></div>` : '';

  if (!job) { box.innerHTML = ''; shown = { jobId: null, events: [] }; return; }
  if (shown.jobId !== job.id) {
    shown = { jobId: job.id, events: [] };
    box.innerHTML = `<div class="panel" style="margin-top:20px"><div id="jobhead"></div>
      <div class="asked"><small>You asked</small>${esc(job.prompt)}${job.shot ? `<div class="thumb"><img src="/shots/${esc(job.shot)}" alt=""></div>` : ''}</div>
      <div class="feed" id="feed"></div><div id="result"></div></div>`;
    const id = job.id;
    try {
      const data = await api(`jobs/${id}`);
      if (shown.jobId === id) { shown.events = data.events; drawFeed(false); }
    } catch {}
  }
  const head = $('#jobhead');
  if (head) {
    head.innerHTML = active(job)
      ? `<div class="job-head"><div class="spin"></div>
          <div class="what"><b>${job.status === 'queued' ? 'Waiting in line…' : 'The builder is working…'}</b>
          <span>${job.status === 'queued' ? 'It starts when the other build is done.' : esc(job.lastStep || 'Getting ready')}</span></div>
          <button class="btn small stop" data-do="cancel" data-id="${job.id}">Stop</button></div>`
      : '';
  }
  const res = $('#result');
  if (res && !active(job)) {
    const g = job.gameId ? game(job.gameId) : null;
    let buttons = '';
    if (job.status === 'done' && job.kind === 'app') buttons = state.app.newVersion ? '<button class="btn sun" data-do="restart-app">🔄 Restart to see new version</button>' : '';
    else if (job.status === 'done' && g) buttons = playButton(g, false) + (route.name === 'new' ? ` <button class="btn" data-go="#/game/${g.id}">✏️ Change it</button>` : '');
    res.innerHTML = `<div class="result ${job.status}">${job.status === 'done' ? '🎉 ' : job.status === 'failed' ? '😵 ' : ''}${esc(job.summary)}
      ${buttons ? `<div class="actions">${buttons}</div>` : ''}</div>`;
  } else if (res) res.innerHTML = '';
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
        : t.gameId ? `<div><button class="btn small white" data-go="#/game/${esc(t.gameId)}" data-close="1">See what happened</button></div>` : ''}
    </div><button class="x" data-close="1" aria-label="Close">✕</button>`;
  $('#toasts').append(el);
  blip(t.kind === 'oops' ? [330, 247] : [660, 880, 1320]);
  if (t.kind === 'oops') setTimeout(() => el.remove(), 20000);
}

// ------------------------------------------------------------------ actions

async function sendRequest() {
  const ask = $('#ask'), send = $('#send');
  if (!ask || !send || send.disabled) return;
  $('#oops').textContent = '';
  try {
    await api('jobs', { target: send.dataset.target, prompt: ask.value, shot: draft.shot });
    ask.value = '';
    draft.shot = null;
    $('#thumb').innerHTML = '';
    blip([523, 784]);
  } catch (err) { $('#oops').textContent = err.message; }
}

document.addEventListener('click', async (e) => {
  const close = e.target.closest('[data-close]');
  const fill = e.target.closest('[data-fill]');
  const act = e.target.closest('[data-do]');
  const go = e.target.closest('[data-go]');
  if (fill) {
    const ask = $('#ask');
    ask.value = fill.dataset.fill;
    ask.focus();
    ask.setSelectionRange(ask.value.length, ask.value.length);
    return;
  }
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
        case 'cancel': await api(`jobs/${id}/cancel`, {}); break;
        case 'restart-app':
          await api('app/restart', {});
          document.body.innerHTML = '<div class="empty" style="padding-top:30vh"><div class="spin" style="margin:0 auto 20px;width:54px;height:54px;border-width:7px"></div><h1>Restarting ABVGames…</h1></div>';
          break;
        case 'snap': {
          const { shot } = await api(`games/${id}/snap`, {});
          draft.shot = shot;
          $('#thumb').innerHTML = `<div class="thumb"><img src="/shots/${esc(shot)}" alt="Picture of the game"><button data-do="unsnap" aria-label="Remove picture">✕</button></div>`;
          break;
        }
        case 'unsnap': draft.shot = null; $('#thumb').innerHTML = ''; break;
      }
    } catch (err) {
      const oops = $('#oops');
      if (oops) oops.textContent = err.message; else showToast({ kind: 'oops', title: 'Oops', text: err.message });
    }
  } else if (go) {
    location.hash = go.dataset.go;
  }
  if (close) close.closest('.toast')?.remove();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'ask') { e.preventDefault(); sendRequest(); }
  if (e.key === 'Escape' && route.name !== 'gallery') location.hash = '#/';
});

window.addEventListener('hashchange', draw);
state = await api('state');
draw();
connect();
