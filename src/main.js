import { THREE, wasPressed, endFrame, disposeScene, sfx, clamp } from './common.js';
import { createSoccer } from './soccer.js';
import { createHideSeek } from './hideseek.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const hud = { top: $('top'), banner: $('banner'), help: $('help'), boost: $('boost'), boostFill: $('boostFill'), arrow: $('arrow') };
const menu = $('menu');
let game = null, gameId = null;

function clearHud() {
  hud.top.innerHTML = ''; hud.banner.innerHTML = ''; hud.help.innerHTML = '';
  hud.boost.style.display = 'none'; hud.arrow.style.display = 'none';
  hud.banner.style.color = '#fff';
}
function stop() {
  if (game) disposeScene(game.scene);
  game = null;
  clearHud();
}
function start(id) {
  stop();
  gameId = id;
  const ctx = { hud, restart: () => start(id) };
  game = id === 'soccer' ? createSoccer(ctx) : createHideSeek(ctx, id);
  menu.classList.add('hidden');
  resize();
  sfx(660, 0.1, 'triangle');
}
function toMenu() { stop(); gameId = null; menu.classList.remove('hidden'); }

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (game) { game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);
resize();

for (const b of document.querySelectorAll('.card')) b.addEventListener('click', () => start(b.dataset.game));

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!game) {
    if (wasPressed('Digit1')) start('soccer');
    else if (wasPressed('Digit2')) start('seek');
    else if (wasPressed('Digit3')) start('hide');
  } else if (wasPressed('Escape')) {
    toMenu();
  } else {
    game.update(dt);
    if (game) renderer.render(game.scene, game.camera);
  }
  endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// handy for testing: index.html?game=soccer|seek|hide
const auto = new URLSearchParams(location.search).get('game');
if (['soccer', 'seek', 'hide'].includes(auto)) start(auto);
window.__carland = { get game() { return game; } };
