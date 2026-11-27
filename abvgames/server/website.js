// The public website: games.abvstudio.net (the gallery) and play.abvstudio.net
// (the games themselves).
//
// The grown-up picks which games go on the website, and which version of each.
// "Publish" makes a folder of plain files from those versions (straight out of
// each game's git history, so work in progress never leaks out) and copies it
// to the web server with rsync over SSH. Without a website.json it only builds
// the folder, and ABVGames shows it at /site/ as a preview.
//
//   ~/.config/abvgames/website.json
//   {
//     "ssh": "abv@games.abvstudio.net",         where to copy the files (rsync over SSH; "local" for a folder on this computer)
//     "dir": "/srv/abvgames",                    folder on the server: games/ and play/ go inside
//     "games": "https://games.abvstudio.net/",   the gallery's address
//     "play": "https://play.abvstudio.net/",     where the games are served from
//     "server": "wss://games.abvstudio.net/ws"   the multiplayer server
//   }
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const KEEP_OUT = ['bin', 'test', 'tests', 'node_modules', '.gitignore', 'package.json', 'package-lock.json'];
const SHA_RE = /^[0-9a-f]{7,40}$/;

module.exports = function website({ ROOT, DATA, PORT, games, run, log, readJson, writeJson, gameVersions, pushState }) {
  const CONFIG_FILE = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'abvgames', 'website.json');
  const STATE_FILE = path.join(DATA, 'website.json');
  const OUT = path.join(DATA, 'site');
  const st = { games: {}, last: null, ...readJson(STATE_FILE, {}) };
  let busy = false, again = false;

  function config() {
    const c = readJson(CONFIG_FILE, null);
    const slash = (u) => (u.endsWith('/') ? u : u + '/');
    if (c && c.ssh && c.dir && c.games && c.play) {
      return { live: true, ssh: String(c.ssh), dir: String(c.dir).replace(/\/+$/, ''), games: slash(String(c.games)),
        play: slash(String(c.play)), server: String(c.server || '') };
    }
    return { live: false, games: `http://127.0.0.1:${PORT}/site/`, play: `http://127.0.0.1:${PORT}/site-play/`,
      server: 'ws://127.0.0.1:4790/ws' };
  }

  // What the ABVGames window shows about the website, and about each game on it.
  function view() {
    const c = config();
    return { live: c.live, url: c.games, busy, last: st.last };
  }
  function gameView(id) {
    const w = st.games[id];
    return w ? { sha: w.sha, version: w.version, at: w.at, url: config().play + id + '/' } : null;
  }

  async function setGame(id, on, sha) {
    const g = games.get(id);
    if (!g) throw new Error('No such game');
    if (!on) { delete st.games[id]; writeJson(STATE_FILE, st); publish(); return; }
    if (g.kind !== 'web') throw new Error('Only web games can go on the website. This one is a desktop app.');
    const list = await gameVersions(id);
    const v = sha ? list.find((x) => x.sha === sha) : list[0];
    if (!v) throw new Error(sha ? 'No such version' : 'This game has no saved versions yet.');
    st.games[id] = { sha: v.sha, version: v.version, at: Date.now() };
    writeJson(STATE_FILE, st);
    publish();
  }

  // Build and send, one at a time. A request that comes in while busy runs right after.
  function publish() {
    if (busy) { again = true; return; }
    busy = true;
    pushState();
    buildAndSend().then((r) => { st.last = r; }, (err) => { st.last = { ok: false, at: Date.now(), message: err.message }; })
      .finally(() => {
        writeJson(STATE_FILE, st);
        busy = false;
        log('website', st.last.ok ? 'ok' : 'failed', st.last.message);
        pushState();
        if (again) { again = false; publish(); }
      });
  }

  async function buildAndSend() {
    const c = config();
    const next = OUT + '.next';
    fs.rmSync(next, { recursive: true, force: true });
    fs.mkdirSync(path.join(next, 'games', 'art'), { recursive: true });
    fs.mkdirSync(path.join(next, 'play'), { recursive: true });
    fs.cpSync(path.join(ROOT, 'site'), path.join(next, 'games'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'app', 'abvgames.svg'), path.join(next, 'games', 'icon.svg'));

    const list = [], problems = [];
    for (const [id, w] of Object.entries(st.games)) {
      const g = games.get(id);
      if (!g || !SHA_RE.test(w.sha)) { problems.push(`${id}: not found`); continue; }
      const dir = path.join(next, 'play', id);
      fs.mkdirSync(dir, { recursive: true });
      const r = await run('/bin/sh', ['-c', 'git -C "$1" archive "$2" | tar -x -C "$3"', 'sh', g.dir, w.sha, dir], { timeout: 120000 });
      const index = path.join(dir, 'index.html');
      if (!r.ok || !fs.existsSync(index)) { problems.push(`${g.name}: could not get version ${w.version} out`); fs.rmSync(dir, { recursive: true, force: true }); continue; }
      const m = readJson(path.join(dir, 'abvgames.json'), {}) || {};
      for (const name of KEEP_OUT) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
      try { for (const f of fs.readdirSync(path.join(dir, 'app'))) if (f.endsWith('.desktop')) fs.rmSync(path.join(dir, 'app', f)); } catch { /* no app folder */ }

      // Tell the game where the multiplayer server is (abv-net.js reads this).
      let html = fs.readFileSync(index, 'utf8').replace(/<meta name="abv-server"[^>]*>\s*/g, '');
      html = html.replace(/<head([^>]*)>/i, `<head$1>\n<meta name="abv-server" content="${c.server.replace(/"/g, '')}">`);
      fs.writeFileSync(index, html);

      // Pictures for the gallery, from the published version.
      const art = path.join(next, 'games', 'art', id);
      fs.mkdirSync(art, { recursive: true });
      const inside = (rel) => { const f = typeof rel === 'string' && path.resolve(dir, rel); return f && f.startsWith(dir + path.sep) && fs.existsSync(f) ? f : null; };
      let icon = null;
      if (inside(m.icon)) { icon = `art/${id}/icon${path.extname(m.icon)}`; fs.copyFileSync(inside(m.icon), path.join(next, 'games', icon)); }
      const shots = [];
      for (const rel of [m.screenshot, ...(Array.isArray(m.screenshots) ? m.screenshots : [])]) {
        if (!inside(rel) || shots.length >= 8) continue;
        const name = `art/${id}/${shots.length}${path.extname(rel)}`;
        fs.copyFileSync(inside(rel), path.join(next, 'games', name));
        shots.push(name);
      }
      const text = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, max) : '');
      list.push({
        id, name: text(m.name || g.name, 60), tagline: text(m.tagline, 200), emoji: text(m.emoji, 8) || '🎮',
        color: /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '#6c5ce7', description: text(m.description, 1500),
        genre: text(m.genre, 30), players: text(m.players, 12), controls: text(m.controls, 40),
        online: m.online === true, sameScreen: m.sameScreen === true, touch: m.touch === true,
        icon, shots, play: c.play + id + '/', version: w.version,
      });
    }
    list.sort((a, b) => a.name.localeCompare(b.name));
    fs.writeFileSync(path.join(next, 'games', 'games.json'), JSON.stringify({
      made: new Date().toISOString(), live: c.live, games: list,
    }, null, 1));

    fs.rmSync(OUT, { recursive: true, force: true });
    fs.renameSync(next, OUT);
    const count = `${list.length} game${list.length === 1 ? '' : 's'}`;
    if (!c.live) return { ok: !problems.length, at: Date.now(), message: `Built the preview with ${count}.${problems.length ? ' Problems: ' + problems.join('; ') : ''}` };

    const local = c.ssh === 'local';
    const r = await run('rsync', ['-rlz', '--delete', '--delay-updates', '--chmod=D755,F644',
      ...(local ? [] : ['-e', 'ssh -o BatchMode=yes -o ConnectTimeout=20']),
      OUT + '/', local ? `${c.dir}/` : `${c.ssh}:${c.dir}/`], { timeout: 600000 });
    if (!r.ok) {
      const why = (r.stderr || r.stdout).trim().split('\n').slice(-3).join(' ');
      return { ok: false, at: Date.now(), message: `Could not send the website to ${c.ssh}: ${why || 'rsync failed'}` };
    }
    return { ok: !problems.length, at: Date.now(), message: `The website is up to date with ${count}.${problems.length ? ' Problems: ' + problems.join('; ') : ''}` };
  }

  // The preview, served by ABVGames itself: /site/ is the gallery, /site-play/ the games.
  function previewFile(p) {
    const m = p.match(/^\/(site|site-play)(\/.*)?$/);
    if (!m) return null;
    const base = path.join(OUT, m[1] === 'site' ? 'games' : 'play');
    const file = path.resolve(base, '.' + (m[2] || '/'));
    if (file !== base && !file.startsWith(base + path.sep)) return { status: 403 };
    let isDir = false;
    try { isDir = fs.statSync(file).isDirectory(); } catch { /* sendFile answers 404 */ }
    if (isDir && !p.endsWith('/')) return { redirect: p + '/' };
    return { file: isDir ? path.join(file, 'index.html') : file };
  }

  if (!fs.existsSync(path.join(OUT, 'games', 'index.html'))) setTimeout(publish, 2000);   // a first preview
  return { view, gameView, setGame, publish, previewFile, config };
};
