import { THREE, wasPressed, endFrame, disposeScene, sfx, clamp, IS_PHONE } from './common.js';
import { createHideSeek } from './hideseek.js';
import { setupTouch } from './touch.js';

const $ = id => document.getElementById(id);
const renderer = new THREE.WebGLRenderer({ canvas: $('c'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_PHONE ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const hud = { top: $('top'), banner: $('banner'), help: $('help') };
const menu = $('menu');
let game = null;
const touch = setupTouch();

function stop() {
  if (game) disposeScene(game.scene);
  game = null;
  touch.reset();
  document.body.classList.remove('playing');
  hud.top.innerHTML = ''; hud.banner.innerHTML = ''; hud.help.innerHTML = '';
  hud.banner.style.color = '#fff';
}
// mode is 'seek' (you are IT) or 'hide' (you hide)
function start(mode) {
  stop();
  game = createHideSeek({ hud, restart: () => start(mode) }, mode);
  menu.classList.add('hidden');
  document.body.classList.add('playing');
  resize();
  sfx(660, 0.1, 'triangle');
}
let menuAt = 0;
function toMenu() { stop(); menu.classList.remove('hidden'); menuAt = performance.now(); }

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (game) {
    const cam = game.camera, aspect = innerWidth / innerHeight;
    cam.aspect = aspect;
    // tall screens (phones and iPads held upright) widen the view so you still see the rooms beside you
    cam.fov = aspect < 1 ? Math.min(80, 2 * Math.atan(Math.tan(25 * Math.PI / 180) / aspect) * 180 / Math.PI) : 50;
    cam.updateProjectionMatrix();
  }
}
addEventListener('resize', resize);
resize();

for (const b of document.querySelectorAll('.card'))
  b.addEventListener('click', () => { if (performance.now() - menuAt < 400) return; b.blur(); start(b.dataset.game); });   // ignore the tap that opened the menu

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
