import { THREE, wasPressed, endFrame, disposeScene, sfx, clamp } from './common.js';
import { createHideSeek } from './hideseek.js';

const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const hud = { top: $('top'), banner: $('banner'), help: $('help') };
const menu = $('menu');
let game = null;

function stop() {
  if (game) disposeScene(game.scene);
  game = null;
  hud.top.innerHTML = ''; hud.banner.innerHTML = ''; hud.help.innerHTML = '';
  hud.banner.style.color = '#fff';
}
// mode is 'seek' (you are IT) or 'hide' (you hide)
function start(mode) {
  stop();
  game = createHideSeek({ hud, restart: () => start(mode) }, mode);
  menu.classList.add('hidden');
  resize();
  sfx(660, 0.1, 'triangle');
}
function toMenu() { stop(); menu.classList.remove('hidden'); }

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (game) { game.camera.aspect = innerWidth / innerHeight; game.camera.updateProjectionMatrix(); }
}
addEventListener('resize', resize);
resize();

for (const b of document.querySelectorAll('.card'))
  b.addEventListener('click', () => { b.blur(); start(b.dataset.game); });

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!game) {
    if (wasPressed('Digit1')) start('seek');
    else if (wasPressed('Digit2')) start('hide');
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

// handy for testing: index.html?game=seek|hide
const auto = new URLSearchParams(location.search).get('game');
if (['seek', 'hide'].includes(auto)) start(auto);
window.__hideseek = { get game() { return game; } };
