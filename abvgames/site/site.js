// The public gallery. Plain JavaScript, no libraries. ABVGames writes
// games.json next to this file whenever the grown-up publishes.

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let data = { games: [] };
let pic = 0;

function badges(g, small = false) {
  const list = [];
  if (g.genre && !small) list.push(['🎲', g.genre]);
  if (g.players) list.push(g.players === '1' ? ['👤', '1 player'] : ['👥', `${g.players.replace('-', ' to ')} players`]);
  if (g.online) list.push(['🌍', small ? 'Online' : 'Play friends online']);
  if (g.sameScreen && !small) list.push(['🛋️', 'Share one screen']);
  if (g.touch) list.push(['📱', small ? 'Touch' : 'iPad and phones']);
  else if (small) list.push(['⌨️', 'Keyboard']);   // the game's page says it in a yellow note instead
  if (g.controls && !small) list.push(['🎮', g.controls]);
  return list.map(([icon, label]) => `<span class="badge"><i>${icon}</i>${esc(label)}</span>`).join('');
}

function art(g) {
  if (g.shots.length) return `<img class="shot" src="${esc(g.shots[0])}" alt="" loading="lazy">`;
  if (g.icon) return `<img class="icon" src="${esc(g.icon)}" alt="">`;
  return `<span class="emoji">${esc(g.emoji)}</span>`;
}

function galleryHtml() {
  if (!data.games.length) return '<div class="empty">No games here yet. Come back soon!</div>';
  return `<section class="hello">
      <h1>Games made by kids</h1>
      <p>Pick one and play. No sign-up needed. Playing with friends online needs an invite.</p>
    </section>
    <div class="grid">${data.games.map((g) => `
      <a class="card" href="#/${esc(g.id)}" style="--accent:${esc(g.color)}">
        <div class="art">${art(g)}</div>
        <div class="body">
          <h3>${esc(g.emoji)} ${esc(g.name)}</h3>
          <p>${esc(g.tagline)}</p>
          <div class="badges small">${badges(g, true)}</div>
        </div>
      </a>`).join('')}
    </div>`;
}

function gameHtml(g) {
  pic = Math.min(pic, Math.max(0, g.shots.length - 1));
  const stage = g.shots.length ? `<img class="shot" id="big" src="${esc(g.shots[pic])}" alt="">`
    : g.icon ? `<img class="icon" src="${esc(g.icon)}" alt="">` : `<span class="emoji">${esc(g.emoji)}</span>`;
  const thumbs = g.shots.length > 1 ? `<div class="thumbs">${g.shots.map((s, i) =>
    `<button class="${i === pic ? 'on' : ''}" data-pic="${i}" aria-label="Picture ${i + 1}"><img src="${esc(s)}" alt=""></button>`).join('')}</div>` : '';
  const warn = g.touch ? '' : '<p class="warn">⌨️ This game needs a keyboard, so it is best on a computer.</p>';
  return `<a class="back" href="#/">← All games</a>
  <div class="show" style="--accent:${esc(g.color)}">
    <div class="stage">${stage}</div>
    ${thumbs}
    <div class="head">
      <div class="title">
        <h1>${g.icon ? `<img src="${esc(g.icon)}" alt="">` : esc(g.emoji)} ${esc(g.name)}</h1>
        <p>${esc(g.tagline)}</p>
      </div>
      <a class="play" href="${esc(g.play)}">▶ Play</a>
    </div>
    ${warn}
    <div class="badges">${badges(g)}</div>
    ${g.description ? `<div class="about"><h2>About this game</h2>${g.description.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
  </div>`;
}

function draw() {
  const id = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const g = id && data.games.find((x) => x.id === id);
  const page = $('#page');
  if (g) {
    if (page.dataset.id !== g.id) pic = 0;
    page.innerHTML = gameHtml(g);
    document.title = `${g.name} · ABV Games`;
  } else {
    page.innerHTML = galleryHtml();
    document.title = 'ABV Games';
  }
  page.dataset.id = g ? g.id : '';
  window.scrollTo(0, 0);
}

function showPic(i) {
  const id = $('#page').dataset.id, g = data.games.find((x) => x.id === id);
  if (!g || !g.shots.length) return;
  pic = (i + g.shots.length) % g.shots.length;
  $('#big').src = g.shots[pic];
  document.querySelectorAll('.thumbs button').forEach((b, n) => b.classList.toggle('on', n === pic));
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('[data-pic]');
  if (t) showPic(Number(t.dataset.pic));
});
document.addEventListener('keydown', (e) => {
  if (!$('#page').dataset.id) return;
  if (e.key === 'ArrowRight') showPic(pic + 1);
  if (e.key === 'ArrowLeft') showPic(pic - 1);
  if (e.key === 'Escape') location.hash = '#/';
});
// Swipe the big picture to see the next one.
let swipe = null;
document.addEventListener('touchstart', (e) => { if (e.target.closest('.stage')) swipe = e.touches[0].clientX; }, { passive: true });
document.addEventListener('touchend', (e) => {
  if (swipe == null) return;
  const dx = e.changedTouches[0].clientX - swipe;
  swipe = null;
  if (Math.abs(dx) > 40) showPic(pic + (dx < 0 ? 1 : -1));
});
window.addEventListener('hashchange', draw);

try {
  data = await (await fetch('games.json', { cache: 'no-cache' })).json();
} catch {
  data = { games: [] };
}
$('#grownups').hidden = !data.live;   // the admin page only exists on the real website
draw();
