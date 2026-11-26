#!/usr/bin/env node
// The Level Robot: turns a description ("a spiral tower with lots of
// trampolines") into a Pigeon Parkour level by asking Claude.
//
// The game is a web page opened from file://, so it cannot run programs. The
// launcher (bin/pigeonparkour) starts this little helper next to the game.
// It listens only on 127.0.0.1, on a port the system picks, and every request
// needs a secret token. The port and token are written to .robot.js in the
// game folder, which only the game page loads, so other web pages cannot use
// it. Claude is run with no tools at all: it can only answer with text, and
// the game checks that text is a level before using it.
//
// No npm packages. It stops when the launcher stops it.
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const INFO = path.join(ROOT, '.robot.js');
const TOKEN = crypto.randomBytes(18).toString('hex');
const MAX_PROMPT = 600, MAX_RUNNING = 2, TIME_LIMIT = 4 * 60 * 1000;

const RULES = `You design levels for Pigeon Parkour, a friendly 3D game for kids. A pigeon hops across clouds in the sky to reach a golden nest while crows chase it.
The player describes the level they want. You answer with ONE JSON object and nothing else: no words before or after, no code fence.

{"name": "short fun name, 30 letters at most",
 "noFly": false,
 "wings": false,
 "clouds": [{"x":0,"y":0,"z":0,"r":5,"k":"n","i":""}, ...],
 "crows": [{"x":0,"y":6,"z":30}, ...]}

Clouds are round platforms. x and z say where it is, y is how high (-6 to 24), r is its radius (2 to 6).
The FIRST cloud is the start: put it at x 0, y 0, z 0 with r 5 and k "n". The level usually heads towards +z, but it can turn, spiral, zigzag or climb.
k is the kind of cloud:
  "n" normal
  "mx" slides side to side (2.2 each way along x)   "mz" slides forward and back (2.2 along z)   "my" goes up and down (1.4 each way)
  "v" a trap that vanishes the moment you touch it. Never put one on the only way through; always give a real cloud to use instead.
  "t" trampoline: bounces the pigeon about 3 times higher than a jump
  "s" speed cloud: the pigeon runs twice as fast for 4 seconds
  "f" checkpoint flag: put one every 7 to 9 clouds on long levels
  "g" the golden nest, the goal. Exactly ONE, at the end, with r 5.
i is what sits on the cloud: "" nothing, "p" a pigeon pistol (zaps crows), "b" a bread crumb (gives the pigeon one heart back).
Crows fly in a small loop around their spot. Put each one about 4.5 above a cloud. At most 12. Give the player a pistol before the first crows, and a bread crumb after a group of crows.

JUMPING RULES. The level must be possible, so check every hop on the way from the start to the nest:
  gap = (distance between the two cloud centres, using x and z) - r of one - r of the other.
  A normal jump: gap up to 4.5, and the next cloud at most 1.8 higher. Jumping down is always fine.
  From a trampoline "t": gap up to 8, and the next cloud up to 6 higher.
  From a speed cloud "s": gap up to 9, at most 1.8 higher.
  Clouds at nearly the same height must not overlap: keep the gap at least 1.
  A gap of 1.5 to 3 is easy, 3.5 to 4.5 is hard. Small clouds (r 2 to 2.5) are hard, big ones (r 4 to 5) are easy.

"noFly": true turns the pigeon's wings off in this level, for an extra challenge. Use true only if the player asks for no flying.
"wings": true means some hops are too far to jump and need the Wings upgrade (gap up to 20). Use true only if the player asks for a flying level, and never together with noFly.

Use 12 to 45 clouds (80 at the very most) depending on how big a level they ask for. Make what they describe: its shape, how hard it is, which special clouds and how many crows. Give it variety and a fun route, with optional side clouds holding pistols or bread crumbs.
Keep everything kid-friendly. If the description is not about a level, or is not kid-friendly, just make a cheerful level anyway.
Round numbers to one decimal place.`;

function findClaude() {
  const candidates = [process.env.PIGEON_CLAUDE];
  for (const dir of (process.env.PATH || '').split(':')) candidates.push(path.join(dir, 'claude'));
  candidates.push(
    path.join(os.homedir(), '.local/share/mise/command-wrappers/bin/claude'),
    path.join(os.homedir(), '.local/share/mise/shims/claude'),
    path.join(os.homedir(), '.local/bin/claude'),
    path.join(os.homedir(), '.claude/local/claude'),
    '/usr/bin/claude', '/usr/local/bin/claude');
  for (const c of candidates) {
    try { if (c) { fs.accessSync(c, fs.constants.X_OK); return c; } } catch { /* try the next one */ }
  }
  return null;
}
// Don't let the helper's Claude think it is a child of another Claude session.
function claudeEnv(claude) {
  const env = { ...process.env };
  for (const k of Object.keys(env)) {
    if (k === 'CLAUDECODE' || k === 'AI_AGENT' || k === 'CLAUDE_PID' || k === 'CLAUDE_EFFORT' ||
        /^CLAUDE_CODE_(CHILD|SESSION|MESSAGING|ENTRYPOINT|EXECPATH)/.test(k)) delete env[k];
  }
  const extra = path.dirname(claude);
  if (!(env.PATH || '').split(':').includes(extra)) env.PATH = `${extra}:${env.PATH || '/usr/bin'}`;
  return env;
}

// ---------- jobs ----------
const jobs = new Map();     // id -> { state: waiting | working | done | failed, level, error, prompt, noFly, child }
const running = () => [...jobs.values()].filter(j => j.state === 'working').length;

function pump() {
  for (const job of jobs.values()) {
    if (running() >= MAX_RUNNING) return;
    if (job.state === 'waiting') start(job);
  }
}
function finish(job, state, extra) {
  if (job.state !== 'working') return;
  clearTimeout(job.timer);
  Object.assign(job, { state, child: null }, extra);
  pump();
}
function start(job) {
  const claude = findClaude();
  job.state = 'working';
  if (!claude) return finish(job, 'failed', { error: 'no-claude' });
  const ask = `The player's description of the level:\n"""\n${job.prompt}\n"""\n`
    + (job.noFly ? 'The player switched flying OFF for this level, so set "noFly": true and make every hop jumpable.\n' : '')
    + 'Answer with the JSON object only.';
  // An empty folder to run in, so no project instructions get mixed in.
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'pigeon-robot-'));
  const child = spawn(claude, ['-p', '--tools', '', '--strict-mcp-config', '--no-session-persistence',
    '--model', process.env.PIGEON_MODEL || 'sonnet', '--system-prompt', RULES, '--output-format', 'text'],
  { cwd, env: claudeEnv(claude), stdio: ['pipe', 'pipe', 'pipe'] });
  job.child = child;
  let out = '', err = '';
  child.stdout.on('data', d => { if (out.length < 400000) out += d; });
  child.stderr.on('data', d => { if (err.length < 4000) err += d; });
  child.stdin.on('error', () => {});
  child.stdin.end(ask);
  job.timer = setTimeout(() => { child.kill(); finish(job, 'failed', { error: 'too-slow' }); }, TIME_LIMIT);
  child.on('error', () => finish(job, 'failed', { error: 'no-claude' }));
  child.on('close', code => {
    fs.rm(cwd, { recursive: true, force: true }, () => {});
    let level = null;
    try { level = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1)); } catch { /* not a level */ }
    if (level && Array.isArray(level.clouds) && level.clouds.length) return finish(job, 'done', { level });
    console.error(`[level-robot] no level (exit ${code}): ${(err || out).trim().slice(0, 300)}`);
    finish(job, 'failed', { error: 'no-level' });
  });
}

// ---------- the tiny web server ----------
function reply(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/hello') return reply(res, 200, { ok: true, game: 'pigeonparkour' });
  const given = Buffer.from(url.searchParams.get('t') || ''), want = Buffer.from(TOKEN);
  if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return reply(res, 403, { error: 'no' });
  const id = String(url.searchParams.get('id') || '').slice(0, 40);
  if (url.pathname === '/job') {
    const job = jobs.get(id);
    if (!job) return reply(res, 200, { state: 'unknown' });
    return reply(res, 200, { state: job.state === 'waiting' ? 'working' : job.state, level: job.level, error: job.error });
  }
  if (url.pathname === '/cancel') {
    const job = jobs.get(id);
    clearTimeout(job?.timer);
    job?.child?.kill();
    jobs.delete(id);
    pump();
    return reply(res, 200, { ok: true });
  }
  if (url.pathname === '/make' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 20000) req.destroy(); });
    req.on('end', () => {
      let ask = null;
      try { ask = JSON.parse(body); } catch { /* handled below */ }
      const prompt = String(ask?.prompt ?? '').trim().slice(0, MAX_PROMPT);
      if (!id || !prompt) return reply(res, 400, { error: 'bad' });
      if (!jobs.has(id)) {
        if (jobs.size > 60) for (const [k, j] of jobs) if (j.state === 'done' || j.state === 'failed') jobs.delete(k);
        jobs.set(id, { state: 'waiting', prompt, noFly: !!ask.noFly });
        pump();
      }
      reply(res, 200, { ok: true });
    });
    return;
  }
  reply(res, 404, { error: 'what' });
});

// ---------- starting and stopping ----------
function stop() {
  for (const job of jobs.values()) job.child?.kill();
  try { if (fs.readFileSync(INFO, 'utf8').includes(TOKEN)) fs.unlinkSync(INFO); } catch { /* already gone */ }
  process.exit(0);
}
function listen() {
  server.listen(0, '127.0.0.1', () => {
    const info = { port: server.address().port, token: TOKEN };
    fs.writeFileSync(INFO, `window.__pigeonRobot = ${JSON.stringify(info)};\n`, { mode: 0o600 });
    console.error(`[level-robot] ready on port ${info.port}`);
  });
}
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, stop);

// If the game is already open, its robot is already running. Leave it be.
let old = null;
try { old = JSON.parse(fs.readFileSync(INFO, 'utf8').replace(/^[^{]*/, '').replace(/;\s*$/, '')); } catch { /* no robot yet */ }
if (!old?.port) listen();
else {
  const ping = http.get({ host: '127.0.0.1', port: old.port, path: '/hello', timeout: 1500 }, res => {
    let body = '';
    res.on('data', d => { body += d; });
    res.on('end', () => { if (body.includes('pigeonparkour')) process.exit(0); else listen(); });
  });
  ping.on('timeout', () => ping.destroy());
  ping.on('error', listen);
}
