import { touchUI, holdKey, tapKey, mouse, typing, clamp } from './common.js';

// On-screen controls for iPads and phones. They only show on a touch screen,
// and hide again as soon as somebody presses a key on a real keyboard.
//   left half of the screen: a thumb stick appears where your thumb lands
//   right half: drag to look around
//   buttons: Jump (hold it in the air to fly), Shoot, Aim and Pause
const $ = id => document.getElementById(id);
const STICK_R = 56;               // how far the knob can go from the middle, in CSS pixels
const LOOK_X = 1.9, LOOK_Y = 1.6; // a finger drag turns a bit faster than a mouse

export function createTouch({ onPause }) {
  const root = $('touch'), pad = $('tPad'), base = $('tStick'), knob = base.querySelector('i');
  let playing = false, aimOn = false;
  let stick = null, look = null;   // the finger on the stick, and the finger looking around

  function setOn(on) {
    touchUI.on = on;
    document.body.classList.toggle('touch', on);
    refresh();
  }
  function refresh() {
    const show = touchUI.on && playing;
    root.classList.toggle('hidden', !show);
    if (!show) letGo();
  }
  // Let go of everything, so nothing stays held down behind a menu.
  function letGo() {
    stick = look = null;
    touchUI.stickX = touchUI.stickY = 0;
    base.classList.remove('live');
    base.style.transform = knob.style.transform = '';
    holdKey('Space', false);
    setAim(false);
    $('tJump').classList.remove('on');
  }
  function setAim(on) {
    aimOn = on;
    holdKey('KeyQ', on);
    $('tAim').classList.toggle('on', on);
  }

  addEventListener('touchstart', () => { if (!touchUI.on) setOn(true); }, { capture: true, passive: true });
  addEventListener('keydown', e => { if (touchUI.on && !typing(e) && !e.repeat) setOn(false); }, true);

  // ---------- the stick and looking around ----------
  function moveStick(x, y) {
    let dx = x - stick.x, dy = y - stick.y;
    const d = Math.hypot(dx, dy);
    // drag past the edge and the whole stick follows your thumb
    if (d > STICK_R) { stick.x += dx * (1 - STICK_R / d); stick.y += dy * (1 - STICK_R / d); dx = x - stick.x; dy = y - stick.y; }
    const k = Math.hypot(dx, dy) < STICK_R * 0.15 ? 0 : 1 / STICK_R;   // a small dead zone in the middle
    touchUI.stickX = clamp(dx * k, -1, 1);
    touchUI.stickY = clamp(-dy * k, -1, 1);
    base.style.transform = `translate(${stick.x}px, ${stick.y}px)`;
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
  pad.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (e.clientX < innerWidth / 2 && !stick) {
      stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      base.classList.add('live');
      moveStick(e.clientX, e.clientY);
    } else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  pad.addEventListener('pointermove', e => {
    if (stick?.id === e.pointerId) moveStick(e.clientX, e.clientY);
    else if (look?.id === e.pointerId) {
      mouse.dx += (e.clientX - look.x) * LOOK_X;
      mouse.dy += (e.clientY - look.y) * LOOK_Y;
      look.x = e.clientX; look.y = e.clientY;
    }
  });
  const lift = e => {
    if (stick?.id === e.pointerId) {
      stick = null; touchUI.stickX = touchUI.stickY = 0;
      base.classList.remove('live');
      base.style.transform = knob.style.transform = '';
    }
    if (look?.id === e.pointerId) look = null;
  };
  pad.addEventListener('pointerup', lift);
  pad.addEventListener('pointercancel', lift);

  // ---------- the buttons ----------
  const press = (id, down, up) => {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); down(b); });
    if (up) for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => up(b));
  };
  press('tJump', b => { holdKey('Space', true); b.classList.add('on'); }, b => { holdKey('Space', false); b.classList.remove('on'); });
  press('tShoot', b => { tapKey('KeyF'); b.classList.add('on'); }, b => b.classList.remove('on'));
  press('tAim', () => setAim(!aimOn));   // tap once to look down the sights, tap again to stop
  $('tPause').addEventListener('click', () => onPause());
  for (const b of root.querySelectorAll('button')) b.addEventListener('contextmenu', e => e.preventDefault());

  setOn(touchUI.on);
  return {
    setOn,
    // Called every frame. Shoot and Aim only show while you have a shot.
    update(isPlaying, { armed = false, wings = false } = {}) {
      if (isPlaying !== playing) { playing = isPlaying; refresh(); }
      if (!playing || !touchUI.on) return;
      $('tShoot').classList.toggle('hidden', !armed);
      $('tAim').classList.toggle('hidden', !armed);
      if (!armed && aimOn) setAim(false);
      $('tJump').classList.toggle('wings', wings);
    },
  };
}
