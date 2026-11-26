import { THREE, wasPressed, endFrame, disposeScene, sfx, clamp } from './common.js';
import { createSoccer } from './soccer.js';

const $ = id => document.getElementById(id);
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const hud = { top: $('top'), banner: $('banner'), help: $('help'), boost: $('boost'), boostFill: $('boostFill'), arrow: $('arrow') };
const menu = $('menu');
let game = null;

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
function start() {
  stop();
  game = createSoccer({ hud, restart: start });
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

$('play').addEventListener('click', e => { e.currentTarget.blur(); start(); });

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!game) {
    if (wasPressed('Enter') || wasPressed('Space') || wasPressed('Digit1')) start();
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

// handy for testing: index.html?play
if (new URLSearchParams(location.search).has('play')) start();
window.__carsoccer = { get game() { return game; } };
