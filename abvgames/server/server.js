#!/usr/bin/env node
// ABVGames: a game gallery and game builder for the kids' game workshop.
//
// One small Node server (no npm packages) that
//   - lists every game in ../ that has an abvgames.json,
//   - launches, stops and restarts games,
//   - runs Claude Code sessions that build new games or change existing ones,
//   - tells the window when a new version is ready.
// The window itself is Chromium in --app mode pointed at this server.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const WORK = process.env.ABV_WORK || path.resolve(ROOT, '..');
const PORT = Number(process.env.ABV_PORT || 4783);
const XDG_DATA = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local/share');
const DATA = process.env.ABV_DATA || path.join(XDG_DATA, 'abvgames');
const NO_WINDOW = process.env.ABV_NO_WINDOW === '1';
const WEB = path.join(ROOT, 'web');
const WM_CLASS = 'chrome-127.0.0.1__-Default';   // what Chromium calls an --app window for this address

for (const d of ['', 'jobs', 'logs', 'shots', 'versions']) fs.mkdirSync(path.join(DATA, d), { recursive: true });

// ---------------------------------------------------------------- helpers

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function run(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 15000, maxBuffer: 8 << 20, ...opts }, (err, stdout, stderr) =>
      resolve({ ok: !err, stdout: String(stdout || ''), stderr: String(stderr || ''), code: err ? err.code : 0 }));
  });
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJson(file, value) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

// A secret shared with the window, so no other web page can drive the builder.
const TOKEN_FILE = path.join(DATA, 'token');
function loadToken() {
  try {
    const t = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
    if (t.length >= 32) return t;
  } catch {}
  const t = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(TOKEN_FILE, t, { mode: 0o600 });
  return t;
}
const TOKEN = loadToken();

function findClaude() {
  const candidates = [process.env.ABV_CLAUDE];
  for (const dir of (process.env.PATH || '').split(':')) candidates.push(path.join(dir, 'claude'));
  candidates.push(
    path.join(os.homedir(), '.local/share/mise/command-wrappers/bin/claude'),
    path.join(os.homedir(), '.local/share/mise/shims/claude'),
    path.join(os.homedir(), '.local/bin/claude'),
    path.join(os.homedir(), '.claude/local/claude'),
    '/usr/bin/claude', '/usr/local/bin/claude');
  for (const c of candidates) {
    try { if (c) { fs.accessSync(c, fs.constants.X_OK); return c; } } catch {}
  }
  return null;
}

// Environment for child Claude Code sessions: drop anything that would make
// them think they are a child of another Claude session.
function claudeEnv() {
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (k === 'CLAUDECODE' || k === 'AI_AGENT' || k === 'CLAUDE_PID' || k === 'CLAUDE_EFFORT' ||
        /^CLAUDE_CODE_(CHILD|SESSION|MESSAGING|ENTRYPOINT|EXECPATH)/.test(k)) delete env[k];
  }
  const extra = path.dirname(findClaude() || '/usr/bin/claude');
  if (!(env.PATH || '').split(':').includes(extra)) env.PATH = `${extra}:${env.PATH || '/usr/bin'}`;
  return env;
}

// A game's "version" is how many commits its repo has. Git is only asked again
// when the repo's commit log file has changed.
const gitCache = new Map();
async function gitInfo(dir) {
  let stamp;
  try { stamp = fs.statSync(path.join(dir, '.git/logs/HEAD')).mtimeMs; } catch { return { head: null, version: 0 }; }
  const hit = gitCache.get(dir);
  if (hit && hit.stamp === stamp) return hit.info;
  const r = await run('git', ['-C', dir, 'rev-list', '--count', 'HEAD']);
  const h = await run('git', ['-C', dir, 'rev-parse', '--short', 'HEAD']);
  const info = { head: h.ok ? h.stdout.trim() : null, version: r.ok ? Number(r.stdout.trim()) || 0 : 0 };
  gitCache.set(dir, { stamp, info });
  return info;
}

function notify(title, body) {
  run('notify-send', ['-a', 'ABVGames', '-i', path.join(ROOT, 'app/abvgames.svg'), title, body || '']);
}

// ------------------------------------------------------------------ games

const games = new Map();   // id -> game
const procs = new Map();   // id -> { child, head, startedAt }
const ID_RE = /^[a-z0-9][a-z0-9_-]{0,40}$/;

function appsIconState(id) {
  if (fs.existsSync(`/usr/share/applications/${id}.desktop`)) return 'system';
  if (fs.existsSync(path.join(XDG_DATA, 'applications', `${id}.desktop`))) return 'on';
  return 'off';
}

async function scanGames() {
  let changed = false;
  const seen = new Set();
  let entries = [];
  try { entries = fs.readdirSync(WORK, { withFileTypes: true }); } catch {}
  for (const e of entries) {
    if (!e.isDirectory() || !ID_RE.test(e.name)) continue;
    const dir = path.join(WORK, e.name);
    const mfile = path.join(dir, 'abvgames.json');
    let mstat;
    try { mstat = fs.statSync(mfile); } catch { continue; }
    const m = readJson(mfile, null);
    if (!m || !m.name || !Array.isArray(m.launch) || !m.launch.length) continue;
    seen.add(e.name);
    const git = await gitInfo(dir);
    const shotFile = m.screenshot ? path.join(dir, m.screenshot) : null;
    let shotStamp = 0;
    try { if (shotFile) shotStamp = Math.floor(fs.statSync(shotFile).mtimeMs); } catch {}
    // Extra pictures for the game's page. The main screenshot always comes first.
    const shots = [];
    for (const rel of [m.screenshot, ...(Array.isArray(m.screenshots) ? m.screenshots : [])]) {
      if (typeof rel !== 'string' || shots.some((s) => s.rel === rel) || shots.length >= 8) continue;
      const file = path.resolve(dir, rel);
      if (!file.startsWith(dir + path.sep)) continue;
      try { shots.push({ rel, stamp: Math.floor(fs.statSync(file).mtimeMs) }); } catch {}
    }
    const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '');
    const next = {
      id: e.name, dir, shots,
      description: text(m.description, 1500), genre: text(m.genre, 30), players: text(m.players, 12),
      controls: text(m.controls, 40), online: m.online === true, sameScreen: m.sameScreen === true,
      name: String(m.name), tagline: String(m.tagline || ''), emoji: String(m.emoji || '🎮'),
      color: /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '#6c5ce7',
      kind: m.kind === 'native' ? 'native' : 'web',
      launch: m.launch.map(String), icon: m.icon ? String(m.icon) : null,
      screenshot: shotStamp ? String(m.screenshot) : null, shotStamp,
      // A web game's window class comes from where its index.html is (Chromium names --app windows that way),
      // so a copy of the workshop in another folder still works. Native games say theirs in the manifest.
      wmClass: (m.kind !== 'native' && fs.existsSync(path.join(dir, 'index.html')))
        ? 'chrome-_' + path.join(dir, 'index.html').replace(/\//g, '_') + '-Default' : m.wmClass ? String(m.wmClass) : null,
      touch: m.touch === true,
      keywords: Array.isArray(m.keywords) ? m.keywords.map(String) : [],
      head: git.head, version: git.version, manifestStamp: Math.floor(mstat.mtimeMs),
      appsIcon: appsIconState(e.name),
    };
    const prev = games.get(e.name);
    if (!prev) {
      next.changed = false;        // changed by a builder since it was launched
      games.set(e.name, next); changed = true;
    } else {
      const before = JSON.stringify({ ...prev, changed: 0 });
      Object.assign(prev, next);
      if (before !== JSON.stringify({ ...prev, changed: 0 })) changed = true;
    }
  }
  for (const id of [...games.keys()]) if (!seen.has(id)) { games.delete(id); changed = true; }
  return changed;
}

function gameBusy(id) {
  return jobs.some((j) => j.gameId === id && (j.status === 'running' || j.status === 'queued'));
}

// 'running' while a builder is changing the game, 'queued' while one waits its turn.
function gameBuild(id) {
  const mine = jobs.filter((j) => j.gameId === id && j.kind === 'edit');
  return mine.some((j) => j.status === 'running') ? 'running' : mine.some((j) => j.status === 'queued') ? 'queued' : null;
}

function gameView(g) {
  const p = procs.get(g.id);
  const running = !!p;
  const busy = gameBusy(g.id);
  return {
    id: g.id, name: g.name, tagline: g.tagline, emoji: g.emoji, color: g.color, kind: g.kind,
    version: g.version, hasScreenshot: !!g.screenshot, hasIcon: !!g.icon, stamp: g.shotStamp,
    website: site ? site.gameView(g.id) : null, touch: g.touch,
    description: g.description, genre: g.genre, players: g.players, controls: g.controls, online: g.online, sameScreen: g.sameScreen,
    shots: g.shots.map((s) => s.stamp),   // one entry per picture on the game's page
    appsIcon: g.appsIcon, running, busy, build: gameBuild(g.id),
    playing: running && p.old ? p.old.version : null,   // set while an old version is being played
    newVersion: running && !p.old && !busy && (g.changed || (p.head && g.head && p.head !== g.head)),
    canSnap: !!g.wmClass,
  };
}

// Start a game. With `old` (from prepareVersion) it starts that old version
// from its own folder instead of the newest one.
function launchGame(id, old = null) {
  const g = games.get(id);
  if (!g) throw new Error('No such game');
  if (procs.has(id)) return;
  const dir = old ? old.dir : g.dir;
  const launch = old ? old.launch : g.launch;
  const exe = path.resolve(dir, launch[0]);
  if (!exe.startsWith(dir + path.sep) && !launch[0].match(/^[a-z0-9_-]+$/i)) throw new Error('Bad launch command');
  const cmd = fs.existsSync(exe) ? exe : launch[0];
  const logFile = path.join(DATA, 'logs', `${id}.log`);
  const out = fs.openSync(logFile, 'w');
  const child = spawn(cmd, launch.slice(1), { cwd: dir, env: old ? old.env : process.env, detached: true, stdio: ['ignore', out, out] });
  fs.closeSync(out);
  const rec = { child, head: g.head, startedAt: Date.now(), old: old ? { sha: old.sha, version: old.version } : null };
  procs.set(id, rec);
  if (!old) g.changed = false;
  g.lastExit = null;
  child.on('error', (err) => {
    fs.appendFileSync(logFile, `\n[abvgames] could not start: ${err.message}\n`);
    if (procs.get(id) === rec) procs.delete(id);
    if (!old) g.lastExit = { code: -1, at: Date.now() };
    pushState();
  });
  child.on('exit', (code, signal) => {
    fs.appendFileSync(logFile, `\n[abvgames] exited code=${code} signal=${signal}\n`);
    if (procs.get(id) === rec) procs.delete(id);
    if (!old) g.lastExit = { code, signal, at: Date.now(), stopped: !!rec.stopping };
    pushState();
    maybeQuit();
  });
  log('launched', id, old ? `old version ${old.version}` : '', child.pid);
}

// ---------------------------------------------------------- old versions
// Every commit in a game's repo is a version. An old one is played from a
// copy of the game as it was then, kept in the app's data folder, so the
// real game folder is never touched.

// id is a game's id, or '@app' for ABVGames itself.
async function gameVersions(id) {
  const g = id === '@app' ? { dir: ROOT, version: appNow.version } : games.get(id);
  if (!g) throw new Error('No such game');
  const r = await run('git', ['-C', g.dir, 'log', '-n', '80', '--format=%h%x1f%ct%x1f%s']);
  if (!r.ok) return [];
  const mine = jobs.filter((j) => (id === '@app' ? j.kind === 'app' : j.gameId === id) && j.startedAt);
  return r.stdout.split('\n').filter(Boolean).map((line, i) => {
    const [sha, ct, subject] = line.split('\x1f');
    const at = Number(ct) * 1000;
    // A commit made while a request was being built belongs to that request.
    const job = mine.find((j) => at >= j.startedAt - 1000 && at <= (j.finishedAt || Date.now()) + 5000);
    return { sha, at, subject, version: g.version - i, jobId: job ? job.id : null, newest: i === 0 };
  });
}

const preparing = new Map();   // "id:sha" -> promise, so two clicks share one copy
function prepareVersion(id, sha) {
  const key = `${id}:${sha}`;
  if (!preparing.has(key)) preparing.set(key, prepareVersionNow(id, sha).finally(() => preparing.delete(key)));
  return preparing.get(key);
}

async function prepareVersionNow(id, sha) {
  const g = games.get(id);
  if (!g) throw new Error('No such game');
  if (!/^[0-9a-f]{7,40}$/.test(String(sha))) throw new Error('No such version');
  const list = await gameVersions(id);
  const v = list.find((x) => x.sha === sha);
  if (!v) throw new Error('No such version');
  const base = path.join(DATA, 'versions', id);
  const dir = path.join(base, sha);
  const ready = path.join(dir, '.abv-ready');
  if (!fs.existsSync(ready)) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const r = await run('/bin/sh', ['-c', 'git -C "$1" archive "$2" | tar -x -C "$3"', 'sh', g.dir, sha, dir], { timeout: 60000 });
    if (!r.ok) { fs.rmSync(dir, { recursive: true, force: true }); throw new Error('Could not get that version out of the time machine.'); }
    fs.writeFileSync(ready, '');
    // Keep only the few most recently made copies.
    const others = fs.readdirSync(base, { withFileTypes: true })
      .filter((e) => e.isDirectory() && /^[0-9a-f]{7,40}$/.test(e.name) && e.name !== sha)
      .map((e) => ({ name: e.name, at: fs.statSync(path.join(base, e.name)).mtimeMs })).sort((a, b) => b.at - a.at);
    for (const o of others.slice(5)) {
      if ([...procs.values()].some((p) => p.old && p.old.sha === o.name)) continue;
      fs.rmSync(path.join(base, o.name), { recursive: true, force: true });
    }
  }
  // The version's own manifest says how it was launched back then.
  const m = readJson(path.join(dir, 'abvgames.json'), null);
  let launch = m && Array.isArray(m.launch) && m.launch.length ? m.launch.map(String) : g.launch.slice();
  const kind = m && m.kind ? (m.kind === 'native' ? 'native' : 'web') : g.kind;
  if (kind === 'native' && !fs.existsSync(path.resolve(dir, launch[0])) && fs.existsSync(path.join(dir, 'bin/build'))) {
    const b = await run(path.join(dir, 'bin/build'), [], { cwd: dir, timeout: 600000, maxBuffer: 64 << 20 });
    if (!b.ok || !fs.existsSync(path.resolve(dir, launch[0]))) throw new Error('That old version could not be put back together.');
  }
  // Old versions keep their saved games apart from the real ones, so an old
  // version can never spoil a newer save. Fonts still come from the real place.
  const home = path.join(base, 'home');
  fs.mkdirSync(home, { recursive: true });
  const fonts = path.join(XDG_DATA, 'fonts');
  if (fs.existsSync(fonts) && !fs.existsSync(path.join(home, 'fonts'))) { try { fs.symlinkSync(fonts, path.join(home, 'fonts')); } catch {} }
  // Web launchers hand extra arguments to the browser. A brand new browser
  // profile would otherwise open an extension's welcome page.
  if (kind === 'web') launch = [...launch, '--disable-extensions'];
  return { dir, launch, sha, version: v.version, env: { ...process.env, XDG_DATA_HOME: home } };
}

function stopGame(id) {
  const rec = procs.get(id);
  if (!rec) return Promise.resolve();
  rec.stopping = true;
  return new Promise((resolve) => {
    const done = () => { clearTimeout(hard); resolve(); };
    rec.child.once('exit', done);
    const kill = (sig) => { try { process.kill(-rec.child.pid, sig); } catch { try { rec.child.kill(sig); } catch {} } };
    kill('SIGTERM');
    const hard = setTimeout(() => { kill('SIGKILL'); setTimeout(resolve, 300); }, 4000);
  });
}

// "Add icon to Apps": write a desktop entry for the game from its manifest.
async function setAppsIcon(id, on) {
  const g = games.get(id);
  if (!g) throw new Error('No such game');
  if (g.appsIcon === 'system') return;
  const appsDir = path.join(XDG_DATA, 'applications');
  const iconDir = path.join(XDG_DATA, 'icons/hicolor/scalable/apps');
  const desktop = path.join(appsDir, `${id}.desktop`);
  if (on) {
    fs.mkdirSync(appsDir, { recursive: true });
    let icon = path.join(ROOT, 'app/abvgames.svg');
    if (g.icon && fs.existsSync(path.join(g.dir, g.icon))) {
      icon = path.join(g.dir, g.icon);
      if (g.icon.endsWith('.svg')) {
        fs.mkdirSync(iconDir, { recursive: true });
        fs.copyFileSync(icon, path.join(iconDir, `${id}.svg`));
        icon = id;
      }
    }
    const q = (s) => (/[\s"'\\$`]/.test(s) ? `"${s.replace(/(["\\$`])/g, '\\$1')}"` : s);
    const exe = path.resolve(g.dir, g.launch[0]);
    const exec = [fs.existsSync(exe) ? exe : g.launch[0], ...g.launch.slice(1)].map(q).join(' ');
    const clean = (s) => String(s).replace(/[\r\n]+/g, ' ');
    const lines = [
      '[Desktop Entry]', 'Type=Application', `Name=${clean(g.name)}`, `Comment=${clean(g.tagline)}`,
      `Exec=${exec}`, `Icon=${icon}`, 'Terminal=false', 'Categories=Game;',
    ];
    if (g.keywords.length) lines.push(`Keywords=${g.keywords.map(clean).join(';')};`);
    if (g.wmClass) lines.push(`StartupWMClass=${clean(g.wmClass)}`);
    lines.push('X-ABVGames=true', '');
    fs.writeFileSync(desktop, lines.join('\n'));
  } else {
    for (const f of [desktop, path.join(iconDir, `${id}.svg`)]) { try { fs.unlinkSync(f); } catch {} }
  }
  await run('update-desktop-database', [appsDir]);
  g.appsIcon = appsIconState(id);
}

// Take a picture of the game's window, to attach to a request.
async function snapGame(id) {
  const g = games.get(id);
  if (!g || !g.wmClass) throw new Error('This game cannot be photographed yet.');
  const r = await run('hyprctl', ['clients', '-j']);
  let clients = [];
  try { clients = JSON.parse(r.stdout); } catch {}
  const mine = clients.filter((c) => c.mapped && (c.class === g.wmClass || c.initialClass === g.wmClass));
  if (!mine.length) throw new Error('Start the game first, then take a picture.');
  const win = mine.find((c) => c.visible) || mine[0];
  const file = path.join(DATA, 'shots', `${id}-${Date.now()}.png`);
  // Capturing a window directly can hang while the window is off screen, so
  // it gets a short time limit.
  let shot = { ok: false };
  if (win.stableId) shot = await run('grim', ['-T', win.stableId, file], { timeout: 3000, killSignal: 'SIGKILL' });
  if (!shot.ok || !fs.existsSync(file)) {
    try { fs.unlinkSync(file); } catch {}
    if (!win.visible) throw new Error('I can only take a picture when the game is on screen. Put it next to ABVGames and try again.');
    shot = await run('grim', ['-g', `${win.at[0]},${win.at[1]} ${win.size[0]}x${win.size[1]}`, file], { timeout: 5000 });
  }
  if (!shot.ok || !fs.existsSync(file)) throw new Error('Could not take the picture.');
  return path.basename(file);
}

// ------------------------------------------------------------------- jobs

const JOBS_FILE = path.join(DATA, 'jobs.json');
let jobs = readJson(JOBS_FILE, []);
for (const j of jobs) {
  if (j.status === 'running' || j.status === 'queued') { j.status = 'failed'; j.summary = 'The app was closed before this finished.'; }
}
const jobProcs = new Map();  // job id -> child
const saveJobs = () => writeJson(JOBS_FILE, jobs.slice(-200));
const jobEventsFile = (id) => path.join(DATA, 'jobs', `${id}.jsonl`);

function jobView(j) {
  return {
    id: j.id, kind: j.kind, gameId: j.gameId, prompt: j.prompt, shot: j.shot || null, status: j.status,
    summary: j.summary || '', createdAt: j.createdAt, startedAt: j.startedAt || null,
    finishedAt: j.finishedAt || null, steps: j.steps || 0, lastStep: j.lastStep || '',
    wait: j.status === 'queued' ? waitReason(j) : null,
    model: j.model ? MODELS[j.model].name : null,
  };
}

function addJobEvent(job, ev) {
  ev.at = Date.now();
  fs.appendFileSync(jobEventsFile(job.id), JSON.stringify(ev) + '\n');
  if (ev.t === 'step') { job.steps = (job.steps || 0) + 1; job.lastStep = ev.text; }
  broadcast('jobev', { id: job.id, ev });
}

const MANIFEST_HELP = `Every game has an abvgames.json file in its folder. ABVGames reads it to show and launch the game:
{
  "name": "Carland",                      // the game's display name
  "tagline": "One short sentence a kid would get excited by",
  "emoji": "🚗",                          // one emoji that fits the game
  "color": "#ff8a3d",                     // a bright accent colour for its card
  "kind": "web",                          // "web" (three.js) or "native" (Qt/C++)
  "launch": ["bin/carland"],              // command that starts the game, relative to the game folder
  "icon": "app/carland.svg",              // square SVG icon
  "screenshot": "screenshot.png",         // a real screenshot of the game being played
  "wmClass": "chrome-__home_satoshi_Games_carland_index.html-Default",  // the window class of the game window
  "keywords": ["car", "soccer"],
  "description": "Two or three short paragraphs for the game's own page: what you do, how you win, what is fun about it.",
  "genre": "Sports",                      // one or two words: Platformer, Board game, Sandbox, Racing...
  "players": "1-4",                       // "1", or a range like "1-4"
  "online": true,                         // only when friends can play from other devices (through the ABV server)
  "sameScreen": true,                     // only when two or more can play on this one screen
  "controls": "Keyboard",                 // a few words: Keyboard, Mouse, Keyboard and mouse, Mouse or touch
  "screenshots": ["shots/goal.png"]       // optional extra real screenshots for the game's page, besides "screenshot"
}
(Real JSON has no comments. Keep description, genre, players, online, sameScreen and controls true to the game whenever it changes.)`;

const COMMON_RULES = `How to work:
- A kid asked for this through the ABVGames app. Nobody can answer questions during this session, so never ask one. Make every choice yourself and finish the job.
- Follow ${path.join(WORK, 'CLAUDE.md')} (quality bar, tech choices, housekeeping), with one change: do NOT run bin/install and do NOT add the game to the Apps menu yourself. ABVGames is the launcher, and it has its own "Add icon to Apps" switch that builds the menu entry from abvgames.json.
- Never use sudo. For a Qt/C++ game, rebuild with bin/build; ABVGames launches the binary straight from build/.
- Test before you finish: launch the game, screenshot it with grim, look at the picture, and fix what is wrong. The kid may be using the laptop right now, so close every window and stop every process you started as soon as you have checked it. Never close windows you did not open. Whenever you start chromium yourself, always pass --disable-extensions: without it a fresh browser profile installs the system's Claude extension, which pops up a claude.ai sign-in window on the kid's screen.
- Other builders may be working on other games at the same moment. Only change files in your own game's folder. Stop only the exact processes you started (by their process id, never with a broad pkill or killall), and screenshot only your own game's window (find it with hyprctl clients -j and give grim its position and size), since other windows may be open next to it.
- Keep abvgames.json correct. Update screenshot.png when the game looks clearly different.
- Commit your work in the game's own git repo when it works (local only, never push).
- Keep everything kid-friendly.
- Your very last message is shown to the kid inside the app. Make it 2 to 4 short, friendly sentences in plain text (no markdown, no file names, no code): what is new, how to try it, and one fun idea they could ask for next.`;

function recentRequests(gameId, skipId) {
  const past = jobs.filter((j) => j.gameId === gameId && j.id !== skipId && j.status === 'done').slice(-3);
  if (!past.length) return '';
  return '\nEarlier requests for this game (oldest first), in case this one refers back to them:\n' +
    past.map((j) => `- Asked: ${JSON.stringify(j.prompt.slice(0, 300))}\n  You answered: ${JSON.stringify((j.summary || '').slice(0, 300))}`).join('\n') + '\n';
}

function buildPrompt(job) {
  const ask = `The request:\n"""\n${job.prompt}\n"""\n`;
  const shot = job.shot ? `\nThe kid attached a picture of the game window: ${path.join(DATA, 'shots', job.shot)}\nRead that image first. It shows what they are talking about.\n` : '';
  if (job.kind === 'new') {
    return `You are the game builder inside ABVGames, a game gallery and game builder app for kids. Build a brand new game.

${ask}
Where: make a new folder for it inside ${WORK} (a short lowercase name with only letters and digits, not already used). Look at the other game folders there for how games are put together, especially carland/ and pigeonparkour/.

${MANIFEST_HELP}

The new game must have: abvgames.json, a launcher script, a square SVG icon, a README.md, a screenshot.png taken from the real running game, and its own git repo with your work committed. It shows up in the ABVGames gallery the moment abvgames.json exists, so write that file last, once the game really works.

${COMMON_RULES}`;
  }
  if (job.kind === 'app') {
    return `You are working on ABVGames itself: the game gallery and game builder app in ${ROOT}. Read its README.md and git log first.

${ask}${shot}
How to work:
- This request came through the app's own "Make ABVGames better" box. Nobody can answer questions during this session, so never ask one. Make every choice yourself and finish the job.
- The copy of ABVGames that is running you listens on port ${PORT}. Never stop, restart or kill it, and never touch its data in ${DATA}. To test your changes, start a second copy with ABV_PORT=4799 ABV_DATA=<a temp folder> ABV_NO_WINDOW=1 node server/server.js, and stop it when you are done.
- Close every window and stop every process you started. Never use sudo.
- Commit your work in ${ROOT} when it works (local only, never push). The app notices the new commit and offers a "Restart to see the new version" button.
- Your very last message is shown inside the app. Make it 2 to 4 short, friendly sentences in plain text (no markdown, no file names, no code): what is new and how to try it after restarting.`;
  }
  const g = games.get(job.gameId);
  const logFile = path.join(DATA, 'logs', `${g.id}.log`);
  let runLog = '';
  if (fs.existsSync(logFile)) {
    const exit = g.lastExit && !g.lastExit.stopped && g.lastExit.code ? ` The last run ended with exit code ${g.lastExit.code}, so it may have crashed.` : '';
    runLog = `\nWhat the game printed the last time it ran from ABVGames is in ${logFile}.${exit} Look at it if the request is about a bug or a crash.\n`;
  }
  return `You are the game builder inside ABVGames, a game gallery and game builder app for kids. Change an existing game.

Game: ${g.name} (${g.kind === 'native' ? 'Qt/C++' : 'three.js web'} game) in ${g.dir}. Read its git log and README.md first.

${ask}${shot}${runLog}${recentRequests(g.id, job.id)}
Do what was asked and keep everything else in the game working.

${MANIFEST_HELP}

${COMMON_RULES}`;
}

function describeTool(name, input = {}) {
  const base = (p) => (p ? path.basename(String(p)) : 'a file');
  const cut = (s, n = 70) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  switch (name) {
    case 'Write': return ['✏️', `Writing ${base(input.file_path)}`];
    case 'Edit': case 'NotebookEdit': return ['✏️', `Changing ${base(input.file_path || input.notebook_path)}`];
    case 'Read': return /\.(png|jpe?g|webp)$/i.test(input.file_path || '') ? ['👀', 'Looking at a picture of the game'] : ['📖', `Reading ${base(input.file_path)}`];
    case 'Bash': return ['⚙️', cut(input.description || input.command)];
    case 'Task': case 'Agent': return ['🤝', `Calling a helper: ${cut(input.description || 'extra hands')}`];
    case 'WebSearch': return ['🔎', `Looking up: ${cut(input.query)}`];
    case 'Skill': return ['📘', `Opening the ${cut(input.skill, 30)} guide`];
    case 'Grep': case 'Glob': return ['🔎', 'Searching the game files'];
    case 'ToolSearch': case 'TodoWrite': return null;
    default: return ['🔧', cut(name.replace(/^mcp__/, '').replace(/_/g, ' '), 40)];
  }
}

// ---------------------------------------------------------- models and usage
// The grown-up picks the model for each request. "auto" means Fable, and Opus
// whenever Fable is used up. Usage comes from the rate_limit_event lines that
// Claude Code prints while it works (and from "Check now", a tiny request).
const MODELS = {
  fable: { id: 'claude-fable-5-2', name: 'Fable 5.2' },
  opus: { id: 'claude-opus-5-5', name: 'Opus 5.5' },
  sonnet: { id: 'claude-sonnet-5-5', name: 'Sonnet 5.5' },
};
const CHOICES = ['auto', ...Object.keys(MODELS)];
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const settings = { model: 'auto', ...readJson(SETTINGS_FILE, {}) };
const USAGE_FILE = path.join(DATA, 'usage.json');
const usage = { windows: {}, out: {}, at: 0, ...readJson(USAGE_FILE, {}) };
let checkingUsage = false;

const outUntil = (key) => (usage.out[key] && usage.out[key] > Date.now() ? usage.out[key] : 0);
function noteUsage(key, info) {
  if (!info || typeof info !== 'object') return;
  for (const [name, w] of Object.entries(info.unifiedWindows || {})) {
    if (w && typeof w === 'object') usage.windows[name] = { utilization: Number(w.utilization) || 0, resetsAt: Number(w.resetsAt) * 1000 || 0, status: String(w.status || '') };
  }
  if (info.status === 'rejected') usage.out[key] = (Number(info.resetsAt) * 1000) || Date.now() + 3600e3;
  else if (info.status === 'allowed' && usage.out[key] && !info.unifiedWindows?.[info.rateLimitType]?.surpassedThreshold) delete usage.out[key];
  usage.at = Date.now();
  writeJson(USAGE_FILE, usage);
  pushStateSoon();
}
function usageView() {
  const now = Date.now();
  const windows = Object.entries(usage.windows).filter(([, w]) => !w.resetsAt || w.resetsAt > now)
    .map(([name, w]) => ({ name, ...w }));
  const models = Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, { name: m.name, outUntil: outUntil(k) || null }]));
  return { windows, models, at: usage.at || null, checking: checkingUsage, choice: settings.model, choices: CHOICES };
}
// Pick the model for a job: the request's choice, or "auto".
function pickModel(choice) {
  if (MODELS[choice]) return choice;
  return outUntil('fable') ? 'opus' : 'fable';
}
const when = (ms) => new Date(ms).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' });

// A tiny request to Fable, just to read the usage numbers. When Fable is used
// up it costs nothing; otherwise it costs one very short answer.
function checkUsage() {
  const claude = findClaude();
  if (!claude || checkingUsage) return;
  checkingUsage = true;
  pushState();
  const child = spawn(claude, ['-p', 'Reply with the single word: ok', '--model', MODELS.fable.id, '--effort', 'low',
    '--max-turns', '1', '--output-format', 'stream-json', '--verbose', '--tools', ''], { cwd: DATA, env: claudeEnv(), stdio: ['ignore', 'pipe', 'ignore'] });
  let buf = '';
  child.stdout.on('data', (c) => {
    buf += c;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
      try { const m = JSON.parse(line); if (m.type === 'rate_limit_event') noteUsage('fable', m.rate_limit_info); } catch {}
    }
  });
  const done = () => { checkingUsage = false; usage.at = Date.now(); writeJson(USAGE_FILE, usage); pushState(); };
  child.on('close', done);
  child.on('error', done);
  setTimeout(() => { try { child.kill(); } catch {} }, 90000).unref();
}

function startJob(job) {
  const claude = findClaude();
  job.status = 'running';
  job.startedAt = Date.now();
  job.gamesBefore = [...games.keys()];
  const g = job.gameId ? games.get(job.gameId) : null;
  job.headBefore = g ? g.head : null;
  saveJobs();
  if (!claude) return finishJob(job, 'failed', 'I could not find Claude Code on this computer.');
  if (job.kind === 'edit' && !g) return finishJob(job, 'failed', 'That game is not here any more.');
  const cwd = job.kind === 'new' ? WORK : job.kind === 'app' ? ROOT : g.dir;
  const title = job.kind === 'new' ? 'new game' : job.kind === 'app' ? 'the app' : g.name;
  if (!job.model) {
    job.model = pickModel(job.choice);
    if (job.choice === 'auto' && job.model !== 'fable') addJobEvent(job, { t: 'step', icon: '🔋', text: `Fable is used up until ${when(outUntil('fable'))}, so ${MODELS[job.model].name} is building this` });
  }
  job.limitHit = false;
  const args = ['-p', buildPrompt(job), '--output-format', 'stream-json', '--verbose',
    '--permission-mode', 'auto', '--name', `ABVGames: ${title}`,
    '--model', MODELS[job.model].id, '--effort', 'high'];
  const child = spawn(claude, args, { cwd, env: claudeEnv(), detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  jobProcs.set(job.id, child);
  addJobEvent(job, { t: 'step', icon: '🚀', text: `The builder is waking up (${MODELS[job.model].name})` });
  pushState();
  log('job', job.id, job.kind, job.gameId || '', 'pid', child.pid);

  let buf = '', result = null, lastText = '', errTail = '';
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
      if (!line.trim()) continue;
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      if (msg.type === 'system' && msg.subtype === 'init') { job.sessionId = msg.session_id; }
      else if (msg.type === 'rate_limit_event') {
        noteUsage(job.model, msg.rate_limit_info);
        if (msg.rate_limit_info && msg.rate_limit_info.status === 'rejected') job.limitHit = true;
      }
      else if (msg.type === 'assistant' && msg.message && Array.isArray(msg.message.content)) {
        for (const block of msg.message.content) {
          if (block.type === 'text' && block.text && block.text.trim() && !msg.parent_tool_use_id) {
            lastText = block.text.trim();
            addJobEvent(job, { t: 'say', text: lastText });
          } else if (block.type === 'tool_use') {
            const d = describeTool(block.name, block.input);
            if (d) { addJobEvent(job, { t: 'step', icon: d[0], text: d[1] }); pushStateSoon(); }
          }
        }
      } else if (msg.type === 'result') { result = msg; }
    }
  });
  child.stderr.on('data', (c) => { errTail = (errTail + c).slice(-2000); });
  child.on('error', (err) => { errTail += `\n${err.message}`; });
  child.on('close', (code) => {
    jobProcs.delete(job.id);
    if (job.status === 'cancelled') return finishJob(job, 'cancelled', 'Stopped. Nothing else will change.');
    const text = String((result && result.result) || lastText || '');
    if (job.limitHit || /hit your .{0,30}limit/i.test(text)) {
      const name = MODELS[job.model].name, until = outUntil(job.model);
      if (!until) usage.out[job.model] = Date.now() + 3600e3;
      if (job.choice === 'auto' && job.model === 'fable') {   // try again with Opus
        addJobEvent(job, { t: 'step', icon: '🔋', text: `Fable is used up until ${when(outUntil('fable'))}. Opus takes over.` });
        job.model = 'opus';
        return startJob(job);
      }
      return finishJob(job, 'failed', `${name} is used up until ${when(outUntil(job.model))}. Pick another model under the ask box and send it again.`);
    }
    if (result && !result.is_error) {
      job.cost = result.total_cost_usd;
      return finishJob(job, 'done', String(result.result || lastText || 'All done!').trim());
    }
    const why = (result && (result.result || result.subtype)) || errTail.trim().split('\n').pop() || `The builder stopped (code ${code}).`;
    finishJob(job, 'failed', `Something went wrong, and it is not your fault. ${String(why).slice(0, 400)}`);
  });
}

async function finishJob(job, status, summary) {
  job.status = status;
  job.summary = summary;
  job.finishedAt = Date.now();
  await scanGames();
  if (job.kind === 'new') {
    const made = [...games.keys()].filter((id) => !(job.gamesBefore || []).includes(id));
    if (made.length) job.gameId = made[0];
  }
  delete job.gamesBefore;
  saveJobs();
  addJobEvent(job, { t: 'end', status, text: summary });
  const g = job.gameId ? games.get(job.gameId) : null;
  if (status === 'done') {
    if (job.kind === 'app') {
      await checkAppVersion();
      toast({ kind: 'app', title: 'ABVGames has a new version!', text: 'Restart to see the new version.', action: 'restart-app' });
      notify('ABVGames has a new version', 'Restart to see the new version.');
    } else if (g) {
      const running = procs.has(g.id);
      if (running) g.changed = true;
      if (job.kind === 'new') {
        toast({ kind: 'game', gameId: g.id, title: `${g.name} is ready!`, text: 'Your new game is in the gallery.', action: 'play' });
        notify(`${g.name} is ready!`, 'Your new game is in ABVGames.');
      } else {
        toast({ kind: 'game', gameId: g.id, title: `New version of ${g.name}!`, text: running ? 'Restart to see the new version.' : 'Play it to see what is new.', action: running ? 'restart-game' : 'play' });
        notify(`New version of ${g.name}`, running ? 'Restart to see the new version.' : 'Open ABVGames to play it.');
      }
    }
  } else if (status === 'failed') {
    toast({ kind: 'oops', gameId: g ? g.id : null, title: 'The builder got stuck', text: 'Open it to see what happened, then try again.' });
  }
  pushState();
  pumpQueue();
  maybeQuit();
}

// A few builders can work at once, each on a different thing. This laptop
// does not have much memory, so the rest wait in line. Two builders never
// work in the same folder: a second request for the same game waits for the
// first, and only one brand new game is built at a time (that is how a new
// game is matched to the request that made it).
const MAX_BUILDERS = Math.max(1, Number(process.env.ABV_MAX_BUILDERS) || 3);
const lane = (j) => (j.kind === 'new' ? '@new' : j.kind === 'app' ? '@app' : j.gameId);

function pumpQueue() {
  const busy = new Set(jobs.filter((j) => j.status === 'running').map(lane));
  let room = MAX_BUILDERS - busy.size;
  for (const j of jobs) {
    if (room <= 0) break;
    if (j.status !== 'queued' || busy.has(lane(j))) continue;
    busy.add(lane(j));
    room--;
    startJob(j);
  }
}

// Why a queued request is still waiting: 'same' (an earlier request for the
// same thing goes first) or 'full' (every builder is busy).
function waitReason(job) {
  const ahead = jobs.slice(0, jobs.indexOf(job));
  return ahead.some((j) => (j.status === 'running' || j.status === 'queued') && lane(j) === lane(job)) ? 'same' : 'full';
}

function createJob({ target, prompt, shot, model }) {
  prompt = String(prompt || '').trim().slice(0, 4000);
  if (prompt.length < 3) throw new Error('Tell me a bit more about what you want.');
  let kind = 'edit', gameId = null;
  if (target === '@new') kind = 'new';
  else if (target === '@app') kind = 'app';
  else if (games.has(target)) gameId = target;
  else throw new Error('No such game');
  if (shot && !/^[a-z0-9_-]+\.png$/i.test(shot)) shot = null;
  if (shot && !fs.existsSync(path.join(DATA, 'shots', shot))) shot = null;
  const mine = kind === 'edit' ? gameId : `@${kind}`;
  if (jobs.filter((j) => j.status === 'queued' && lane(j) === mine).length >= 5) throw new Error('That is a lot of ideas waiting already! Let one finish first.');
  const choice = CHOICES.includes(model) ? model : settings.model;
  if (choice !== settings.model) { settings.model = choice; writeJson(SETTINGS_FILE, settings); }   // remember it for next time
  const job = { id: crypto.randomBytes(5).toString('hex'), kind, gameId, prompt, shot: shot || null, status: 'queued', createdAt: Date.now(), choice };
  jobs.push(job);
  saveJobs();
  pushState();
  pumpQueue();
  return job;
}

function cancelJob(id) {
  const job = jobs.find((j) => j.id === id);
  if (!job) return;
  if (job.status === 'queued') return finishJob(job, 'cancelled', 'Stopped before it started.');
  if (job.status !== 'running') return;
  job.status = 'cancelled';
  const child = jobProcs.get(id);
  if (child) { try { process.kill(-child.pid, 'SIGTERM'); } catch { try { child.kill('SIGTERM'); } catch {} } }
}

// ------------------------------------------------- app version and window

let appStart = { head: null, version: 0 };
let appNow = { head: null, version: 0 };
// The public website (see website.js). Made once the functions it needs exist.
let site = null;
async function checkAppVersion() { appNow = await gitInfo(ROOT); }

let windowProc = null;
let quitting = false;

function openWindow() {
  if (NO_WINDOW) return;
  if (windowProc) {
    // Already open: ask Hyprland to bring it to the front.
    // Newer Hyprland (Lua config) takes the first form, older takes the second.
    run('hyprctl', ['dispatch', `hl.dsp.focus({ window = "class:${WM_CLASS}" })`]).then((r) => {
      if (!r.ok || /error/i.test(r.stdout + r.stderr)) run('hyprctl', ['dispatch', 'focuswindow', `class:${WM_CLASS}`]);
    });
    return;
  }
  const profile = path.join(DATA, 'browser');
  fs.mkdirSync(profile, { recursive: true });
  windowProc = spawn('chromium', [`--user-data-dir=${profile}`, '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-features=Translate', `--app=http://127.0.0.1:${PORT}/`],
    { stdio: 'ignore' });
  windowProc.on('exit', () => { windowProc = null; maybeQuit(); });
  windowProc.on('error', (err) => { log('window failed', err.message); windowProc = null; });
}

// When the window is closed, quit, but let a running builder finish first.
function maybeQuit() {
  if (NO_WINDOW || windowProc || quitting) return;
  if (jobs.some((j) => j.status === 'running' || j.status === 'queued')) return;
  quitting = true;
  log('window closed, nothing building: bye');
  process.exit(0);
}

async function restartApp() {
  if (jobs.some((j) => j.status === 'running' || j.status === 'queued')) throw new Error('A builder is still working. Wait for it to finish first.');
  quitting = true;
  log('restarting');
  const child = spawn('/bin/sh', ['-c', `sleep 1; exec "${path.join(ROOT, 'bin/abvgames')}"`], { detached: true, stdio: 'ignore' });
  child.unref();
  if (windowProc) { try { windowProc.kill('SIGTERM'); } catch {} }
  setTimeout(() => process.exit(0), 300);
}

// ------------------------------------------------------------ live updates

const streams = new Set();
function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of streams) res.write(payload);
}

function stateView() {
  return {
    games: [...games.values()].sort((a, b) => a.name.localeCompare(b.name)).map(gameView),
    jobs: jobs.slice(-60).map(jobView), maxBuilders: MAX_BUILDERS, website: site ? site.view() : null, usage: usageView(),
    app: { version: appNow.version, newVersion: !!(appStart.head && appNow.head && appStart.head !== appNow.head) && !jobs.some((j) => j.kind === 'app' && (j.status === 'running' || j.status === 'queued')) },
  };
}
let lastState = '';
function pushState() {
  const s = JSON.stringify(stateView());
  if (s === lastState) return;
  lastState = s;
  broadcast('state', JSON.parse(s));
}
let soon = null;
function pushStateSoon() { if (!soon) soon = setTimeout(() => { soon = null; pushState(); }, 400); }
function toast(t) { broadcast('toast', { id: crypto.randomBytes(4).toString('hex'), ...t }); }

const announced = new Set();   // "new version" toasts already shown, by game+head
async function tick() {
  await scanGames();
  await checkAppVersion();
  for (const g of games.values()) {
    const v = gameView(g);
    const key = `${g.id}:${g.head}`;
    if (v.newVersion && !g.changed && !announced.has(key)) {
      announced.add(key);
      toast({ kind: 'game', gameId: g.id, title: `New version of ${g.name}!`, text: 'Restart to see the new version.', action: 'restart-game' });
    }
  }
  pushState();
}

// ------------------------------------------------------------------- http

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.gif': 'image/gif', '.ico': 'image/x-icon' };

function send(res, code, body, type = 'application/json') {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(data);
}

function sendFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, { error: 'Not found' });
    send(res, 200, data, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) { reject(new Error('Too big')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch { reject(new Error('Bad JSON')); } });
    req.on('error', reject);
  });
}

async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean).slice(1);   // after "api"
  const token = req.headers['x-abv-token'] || url.searchParams.get('token');
  if (token !== TOKEN) return send(res, 403, { error: 'Not allowed' });
  const method = req.method;

  if (method === 'GET' && parts[0] === 'events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(`event: state\ndata: ${JSON.stringify(stateView())}\n\n`);
    streams.add(res);
    req.on('close', () => streams.delete(res));
    return;
  }
  if (method === 'GET' && parts[0] === 'state') return send(res, 200, stateView());
  if (method === 'GET' && parts[0] === 'app' && parts[1] === 'versions') return send(res, 200, { versions: await gameVersions('@app') });
  if (method === 'GET' && parts[0] === 'games' && parts[2] === 'versions' && games.has(parts[1])) {
    return send(res, 200, { versions: await gameVersions(parts[1]) });
  }
  if (method === 'GET' && parts[0] === 'jobs' && parts[1]) {
    const job = jobs.find((j) => j.id === parts[1]);
    if (!job) return send(res, 404, { error: 'No such job' });
    let events = [];
    try {
      events = fs.readFileSync(jobEventsFile(job.id), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    } catch {}
    return send(res, 200, { job: jobView(job), events });
  }
  if (method !== 'POST') return send(res, 405, { error: 'Nope' });
  const body = await readBody(req);

  if (parts[0] === 'show') { openWindow(); return send(res, 200, { ok: true }); }
  if (parts[0] === 'games' && parts[1] && games.has(parts[1])) {
    const id = parts[1];
    if (parts[2] === 'play' && body.sha) {
      const old = await prepareVersion(id, String(body.sha));
      await stopGame(id);
      launchGame(id, old);
    } else if (parts[2] === 'play') launchGame(id);
    else if (parts[2] === 'stop') await stopGame(id);
    else if (parts[2] === 'restart') { await stopGame(id); await scanGames(); launchGame(id); }
    else if (parts[2] === 'icon') await setAppsIcon(id, !!body.on);
    else if (parts[2] === 'website') await site.setGame(id, !!body.on, body.sha ? String(body.sha) : null);
    else if (parts[2] === 'snap') return send(res, 200, { shot: await snapGame(id) });
    else return send(res, 404, { error: 'Not found' });
    pushState();
    return send(res, 200, { ok: true });
  }
  if (parts[0] === 'jobs' && !parts[1]) return send(res, 200, { job: jobView(createJob(body)) });
  if (parts[0] === 'jobs' && parts[2] === 'cancel') { cancelJob(parts[1]); return send(res, 200, { ok: true }); }
  if (parts[0] === 'usage' && parts[1] === 'check') { checkUsage(); return send(res, 200, { ok: true }); }
  if (parts[0] === 'website' && parts[1] === 'publish') { site.publish(); return send(res, 200, { ok: true }); }
  if (parts[0] === 'app' && parts[1] === 'restart') { await restartApp(); return send(res, 200, { ok: true }); }
  return send(res, 404, { error: 'Not found' });
}

site = require('./website.js')({ ROOT, DATA, PORT, games, run, log, readJson, writeJson, gameVersions, pushState });

const server = http.createServer(async (req, res) => {
  try {
    // Only this computer, and only by its own address (stops other sites reaching in).
    const host = (req.headers.host || '').toLowerCase();
    if (host !== `127.0.0.1:${PORT}` && host !== `localhost:${PORT}`) return send(res, 403, { error: 'Not allowed' });
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    const p = decodeURIComponent(url.pathname);

    if (p.startsWith('/api/')) return await api(req, res, url);
    if (req.method !== 'GET') return send(res, 405, { error: 'Nope' });
    if (p === '/' || p === '/index.html') {
      const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').replace('__ABV_TOKEN__', TOKEN);
      return send(res, 200, html, MIME['.html']);
    }
    if (p === '/app-icon.svg') return sendFile(res, path.join(ROOT, 'app/abvgames.svg'));
    const pre = site.previewFile(p);   // the website preview: /site/ and /site-play/
    if (pre) {
      if (pre.status) return send(res, pre.status, { error: 'Not allowed' });
      if (pre.redirect) { res.writeHead(302, { Location: pre.redirect }); return res.end(); }
      return sendFile(res, pre.file);
    }
    if (p.startsWith('/static/')) {
      const file = path.join(WEB, p.slice('/static/'.length));
      if (!file.startsWith(WEB + path.sep)) return send(res, 403, { error: 'Not allowed' });
      return sendFile(res, file);
    }
    const art = p.match(/^\/art\/([a-z0-9_-]+)\/(screenshot|icon)$/);
    if (art && games.has(art[1])) {
      const g = games.get(art[1]);
      const rel = art[2] === 'screenshot' ? g.screenshot : g.icon;
      const file = rel ? path.resolve(g.dir, rel) : '';
      if (!rel || !file.startsWith(g.dir + path.sep)) return send(res, 404, { error: 'Not found' });
      return sendFile(res, file);
    }
    const pic = p.match(/^\/art\/([a-z0-9_-]+)\/shot\/(\d)$/);
    if (pic && games.has(pic[1])) {
      const g = games.get(pic[1]), s = g.shots[Number(pic[2])];
      if (!s) return send(res, 404, { error: 'Not found' });
      return sendFile(res, path.resolve(g.dir, s.rel));
    }
    const shot = p.match(/^\/shots\/([a-z0-9_-]+\.png)$/i);
    if (shot) return sendFile(res, path.join(DATA, 'shots', shot[1]));
    send(res, 404, { error: 'Not found' });
  } catch (err) {
    send(res, 400, { error: err.message || 'Something went wrong' });
  }
});

// If ABVGames is already running, just bring its window up and leave.
server.on('error', (err) => {
  if (err.code !== 'EADDRINUSE') throw err;
  const req = http.request({ host: '127.0.0.1', port: PORT, path: '/api/show', method: 'POST',
    headers: { 'x-abv-token': TOKEN, 'content-type': 'application/json' } }, (res) => { res.resume(); res.on('end', () => process.exit(0)); });
  req.on('error', () => { console.error(`Port ${PORT} is busy and it is not ABVGames.`); process.exit(1); });
  req.end('{}');
});

server.listen(PORT, '127.0.0.1', async () => {
  appStart = await gitInfo(ROOT);
  appNow = appStart;
  await scanGames();
  log(`ABVGames on http://127.0.0.1:${PORT}/  (${games.size} games, work folder ${WORK})`);
  openWindow();
  setInterval(() => tick().catch((e) => log('tick', e.message)), 4000);
  setInterval(() => broadcast('ping', {}), 25000);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const child of jobProcs.values()) { try { process.kill(-child.pid, 'SIGTERM'); } catch {} }
    if (windowProc) { try { windowProc.kill('SIGTERM'); } catch {} }
    process.exit(0);
  });
}
