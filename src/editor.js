import { THREE, TOUCH_DEVICE, keys, clamp, mulberry, typing, fromTouch } from './common.js';
import { flat, cloudGeometry, makePigeon, posePigeon, makeCrow, makePistol, makeBread, makeNest, makeFlag, makeTrampoline, makeSpeedPad, makeSky, SKY_LOW } from './models.js';
import { LIMITS, KIND_NAMES, CROW_UP, hop, reach } from './levels.js';

const CLOUD_COLOR = { normal: 0xf6f9ff, moving: 0xd9c4ff, vanish: 0xf6f9ff, bounce: 0xa8f0d2, speed: 0x8fdcff, checkpoint: 0xffefb8, goal: 0xffdf8a };
const RING_COLOR = { fly: 0xff9d2e, none: 0xe23b3b };

// The Level Maker. You look down at the sky from above. Click empty sky to
// drop a cloud, drag clouds and crows around, and use the buttons to change them.
export function createEditor({ canvas, onChange, onSelect }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY_LOW.getHex(), 120, 420);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 900);
  const sky = makeSky();
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7fa2e0, 1.4));
  const sun = new THREE.DirectionalLight(0xfffaf0, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(TOUCH_DEVICE ? 1024 : 2048);   // iPads and phones get a lighter shadow
  Object.assign(sun.shadow.camera, { left: -80, right: 80, top: 80, bottom: -80, near: 1, far: 320 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);
  const sea = new THREE.Mesh(new THREE.CircleGeometry(700, 28), flat(0xb9d6fb));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -38;
  scene.add(sea);

  // A faint grid at the height new clouds will be made at.
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = gridCanvas.height = 64;
  const gx = gridCanvas.getContext('2d');
  gx.strokeStyle = '#2a62d9'; gx.lineWidth = 3; gx.strokeRect(0, 0, 64, 64);
  const gridTex = new THREE.CanvasTexture(gridCanvas);
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.repeat.set(120, 120);
  gridTex.colorSpace = THREE.SRGBColorSpace;
  gridTex.anisotropy = 8;
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(480, 480),
    new THREE.MeshBasicMaterial({ map: gridTex, transparent: true, opacity: 0.3, depthWrite: false }));
  grid.rotation.x = -Math.PI / 2;
  scene.add(grid);

  // Green bridges join clouds you can jump between.
  const MAX_LINKS = 600;
  const links = new THREE.InstancedMesh(new THREE.BoxGeometry(0.35, 0.06, 1),
    new THREE.MeshBasicMaterial({ color: 0x23c552, transparent: true, opacity: 0.75, depthWrite: false }), MAX_LINKS);
  links.frustumCulled = false;
  links.count = 0;
  scene.add(links);
  const pick = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 5, 32), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
  pick.rotation.x = Math.PI / 2;
  pick.visible = false;
  scene.add(pick);

  const view = { x: 0, z: 12, dist: 46 };
  const nodes = [];            // one bunch of 3D stuff per cloud
  const crowNodes = [];        // and one per crow
  const undo = [];
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  let level = null, sel = -1, selCrow = -1, buildY = 0, drag = null, pan = null, active = false, T = 0, note = '';

  // ---------- drawing the level ----------
  function clearNode(n) {
    scene.remove(n.group);
    n.group.traverse(o => { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => m?.dispose?.()); });
  }
  function makeNode(i) {
    const c = level.clouds[i], group = new THREE.Group(), kind = KIND_NAMES[c.k];
    const mesh = new THREE.Mesh(cloudGeometry(c.r, mulberry(i * 131 + 7)), flat(CLOUD_COLOR[kind]));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.index = i;
    group.add(mesh);
    if (i === 0) {                       // the pigeon shows where you start
      const p = makePigeon();
      posePigeon(p, {});
      group.add(p);
    }
    if (c.k === 'f') group.add(makeFlag());
    if (c.k === 'v') {                   // pink dots, only in the Level Maker, so you know which clouds are traps
      const dot = new THREE.BoxGeometry(0.5, 0.2, 0.5), pink = new THREE.MeshBasicMaterial({ color: 0xff5fa8 });
      const n = Math.round(c.r * 4);
      for (let j = 0; j < n; j++) {
        const m = new THREE.Mesh(dot, pink), a = j / n * Math.PI * 2;
        m.position.set(Math.cos(a) * (c.r + 0.2), 0.2, Math.sin(a) * (c.r + 0.2));
        m.rotation.y = -a;
        group.add(m);
      }
    }
    if (c.k === 't') group.add(makeTrampoline(c.r));
    if (c.k === 's') group.add(makeSpeedPad(c.r));
    if (c.k === 'g') group.add(makeNest());
    if (c.i) {
      const item = c.i === 'p' ? makePistol() : makeBread();
      item.scale.setScalar(c.i === 'p' ? 2.3 : 1.5);
      item.position.set(c.k === 'f' ? 1.2 : 0, 1.5, 0);
      group.add(item);
    }
    if (kind === 'moving') {             // arrows show which way it moves
      const arrows = new THREE.Group(), purple = new THREE.MeshBasicMaterial({ color: 0x8e5bd0 });
      for (const s of [-1, 1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 6), purple);
        cone.position.y = s * 1.1;
        if (s < 0) cone.rotation.x = Math.PI;
        arrows.add(cone);
      }
      arrows.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 0.2), purple));
      if (c.k === 'mx') arrows.rotation.z = Math.PI / 2;
      if (c.k === 'mz') arrows.rotation.x = Math.PI / 2;
      arrows.position.y = c.k === 'my' ? 2.6 : 1.6;
      group.add(arrows);
    }
    // an orange ring = you need wings to get here, a red ring = you can't get here
    const ring = new THREE.Mesh(new THREE.TorusGeometry(c.r + 0.9, 0.16, 5, 28), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.3;
    ring.visible = false;
    group.add(ring);
    group.position.set(c.x, c.y, c.z);
    scene.add(group);
    return { group, mesh, ring };
  }
  // A crow floats on a thin pin, so you can see what spot it is over.
  function makeCrowNode(i) {
    const k = level.crows[i], group = new THREE.Group(), dark = new THREE.MeshBasicMaterial({ color: 0x23233a, transparent: true, opacity: 0.55 });
    const crow = makeCrow();
    crow.scale.setScalar(1.5);
    crow.rotation.y = i * 2.1;
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.1, CROW_UP, 0.1), dark);
    pin.position.y = -CROW_UP / 2;
    const foot = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), dark);
    foot.rotation.x = -Math.PI / 2;
    foot.position.y = -CROW_UP + 0.2;
    // an invisible ball that is easier to grab than a small crow
    const grab = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    grab.userData.index = i;
    group.add(crow, pin, foot, grab);
    group.position.set(k.x, k.y, k.z);
    scene.add(group);
    return { group, crow, grab };
  }
  function redrawCrows() {
    crowNodes.forEach(clearNode);
    crowNodes.length = 0;
    level.crows.forEach((_, i) => crowNodes.push(makeCrowNode(i)));
  }
  function redraw(i) {
    if (nodes[i]) clearNode(nodes[i]);
    nodes[i] = makeNode(i);
  }
  function redrawAll() {
    nodes.forEach(clearNode);
    nodes.length = 0;
    level.clouds.forEach((_, i) => nodes.push(makeNode(i)));
    redrawCrows();
    refresh();
  }

  // Work out the bridges, the warning rings and the status line.
  function refresh() {
    const cs = level.clouds;
    let n = 0;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length && n < MAX_LINKS; b++) {
      if (cs[a].k === 'v' || cs[b].k === 'v') continue;   // no bridges to a trap
      if (hop(cs[a], cs[b]) !== 'jump' && hop(cs[b], cs[a]) !== 'jump') continue;
      const dx = cs[b].x - cs[a].x, dz = cs[b].z - cs[a].z, d = Math.hypot(dx, dz) || 1;
      const ax = cs[a].x + dx / d * cs[a].r * 0.8, az = cs[a].z + dz / d * cs[a].r * 0.8;
      const bx = cs[b].x - dx / d * cs[b].r * 0.8, bz = cs[b].z - dz / d * cs[b].r * 0.8;
      dummy.position.set((ax + bx) / 2, (cs[a].y + cs[b].y) / 2 + 0.25, (az + bz) / 2);
      dummy.lookAt(bx, cs[b].y + 0.25, bz);
      dummy.scale.set(1, 1, Math.hypot(bx - ax, cs[b].y - cs[a].y, bz - az));
      dummy.updateMatrix();
      links.setMatrixAt(n++, dummy.matrix);
    }
    links.count = n;
    links.instanceMatrix.needsUpdate = true;
    const how = reach(cs, level.noFly);
    how.forEach((h, i) => {
      const ring = nodes[i]?.ring;
      if (!ring) return;
      ring.visible = h !== 'jump';
      ring.material.color.setHex(h === 'fly' ? RING_COLOR.fly : RING_COLOR.none);
    });
    const nest = cs.findIndex(c => c.k === 'g');
    status.nest = nest < 0 ? 'none' : how[nest] ?? 'stuck';
    status.clouds = cs.length;
    status.crows = level.crows.length;
    showPick();
    onSelect?.();
  }
  const status = { nest: 'none', clouds: 0, crows: 0 };

  function showPick() {
    const c = level?.clouds[sel], k = level?.crows[selCrow];
    pick.visible = !!(c || k);
    if (c) {
      pick.position.set(c.x, c.y + 0.15, c.z);
      pick.scale.set(c.r + 0.5, c.r + 0.5, 1);
    } else if (k) {
      pick.position.set(k.x, k.y, k.z);
      pick.scale.set(2, 2, 1);
    }
  }

  // ---------- changing the level ----------
  const snapshot = () => JSON.stringify({ clouds: level.clouds, crows: level.crows, noFly: !!level.noFly });
  function remember(before = snapshot()) {
    undo.push(before);
    if (undo.length > 60) undo.shift();
  }
  function changed(i) {
    level.won = false;                    // a changed level has to be beaten again
    if (i === undefined) redrawAll(); else { if (i >= 0) redraw(i); refresh(); }   // -1 = only crows changed
    onChange?.();
  }
  function select(i) {
    sel = i; selCrow = -1;
    if (level.clouds[i]) buildY = level.clouds[i].y;
    showPick();
    onSelect?.();
  }
  function selectCrow(i) {
    selCrow = i; sel = -1;
    showPick();
    onSelect?.();
  }
  const round1 = v => Math.round(v * 10) / 10;
  const api = {
    scene, camera, status,
    get level() { return level; },
    get selected() { return level?.clouds[sel] ?? null; },
    get selectedIndex() { return sel; },
    get selectedCrow() { return level?.crows[selCrow] ?? null; },
    get note() { return note; },
    get canUndo() { return undo.length > 0; },
    set active(v) { active = v; drag = pan = null; fingers.clear(); tap = pinch = null; },
    open(lv) {
      level = lv; sel = selCrow = -1; buildY = 0; undo.length = 0; note = '';
      const s = lv.clouds[0];
      view.x = s.x; view.z = s.z + 12; view.dist = 46;
      redrawAll();
    },
    undo() {
      if (!undo.length) return;
      const old = JSON.parse(undo.pop());
      level.clouds = old.clouds; level.crows = old.crows; level.noFly = !!old.noFly;
      sel = Math.min(sel, level.clouds.length - 1);
      if (selCrow >= level.crows.length) selCrow = -1;
      changed();
    },
    // Switch flying off (or back on) for this level.
    toggleFly() {
      remember();
      level.noFly = !level.noFly;
      changed(-1);
    },
    raise(d) {
      const k = api.selectedCrow;
      if (k) {
        remember();
        k.y = round1(clamp(k.y + d, LIMITS.yMin, LIMITS.crowYMax));
        crowNodes[selCrow].group.position.y = k.y;
        return changed(-1);
      }
      const c = api.selected; if (!c) return;
      remember();
      c.y = Math.round(clamp(c.y + d, LIMITS.yMin, LIMITS.yMax) * 10) / 10;
      buildY = c.y;
      changed(sel);
    },
    grow(d) {
      const c = api.selected; if (!c) return;
      remember();
      c.r = Math.round(clamp(c.r + d, c.k === 'g' ? 4.5 : LIMITS.rMin, LIMITS.rMax) * 10) / 10;
      changed(sel);
    },
    setKind(k) {
      const c = api.selected; if (!c || sel === 0 || !KIND_NAMES[k]) return;
      remember();
      if (k === 'g') {                    // only one nest: the old one turns back into a cloud
        level.clouds.forEach(o => { if (o.k === 'g') o.k = 'n'; });
        c.i = '';
        c.r = Math.max(c.r, 4.5);
      }
      c.k = k;
      changed();
    },
    setItem(i) {
      const c = api.selected; if (!c || c.k === 'g') return;
      remember();
      c.i = i;
      changed(sel);
    },
    // A new crow lands above the picked cloud, next to the picked crow, or in the middle of the view.
    addCrow() {
      if (level.crows.length >= LIMITS.crows) return;
      remember();
      const c = api.selected, k = api.selectedCrow, n = level.crows.length;
      const spot = c ? { x: c.x + Math.cos(n * 2.1) * 1.5, y: c.y + CROW_UP, z: c.z + Math.sin(n * 2.1) * 1.5 }
        : k ? { x: k.x - 3.5, y: k.y, z: k.z }
        : { x: view.x, y: buildY + CROW_UP, z: view.z };
      // don't drop it right on top of another crow
      while (level.crows.some(o => Math.hypot(o.x - spot.x, o.y - spot.y, o.z - spot.z) < 2.5)) spot.x -= 3.5;
      level.crows.push({
        x: round1(clamp(spot.x, -LIMITS.far, LIMITS.far)), y: round1(clamp(spot.y, LIMITS.yMin, LIMITS.crowYMax)),
        z: round1(clamp(spot.z, -LIMITS.far, LIMITS.far)),
      });
      crowNodes.push(makeCrowNode(n));
      selCrow = n; sel = -1;
      changed(-1);
    },
    remove() {
      if (api.selectedCrow) {
        remember();
        level.crows.splice(selCrow, 1);
        selCrow = -1;
        redrawCrows();
        return changed(-1);
      }
      if (sel <= 0) return;               // the start cloud stays
      remember();
      level.clouds.splice(sel, 1);
      sel = -1;
      changed();
    },
  };

  // ---------- pointing at things ----------
  function aim(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function onPlane(y) {
    plane.set(new THREE.Vector3(0, 1, 0), -y);
    return ray.ray.intersectPlane(plane, hit);
  }
  // Pick the crow or cloud under the pointer and start dragging it. False if there is only sky.
  function grab(e) {
    aim(e);
    // if the pointer is over a few crows at once, take the one it is nearest the middle of
    const near = o => ray.ray.distanceSqToPoint(o.object.parent.position);
    const bird = ray.intersectObjects(crowNodes.map(n => n.grab), false).sort((a, b) => near(a) - near(b))[0];
    const found = bird ? null : ray.intersectObjects(nodes.map(n => n.mesh), false)[0];
    if (bird) {
      const i = bird.object.userData.index, k = level.crows[i];
      selectCrow(i);
      if (onPlane(k.y)) drag = { crow: true, i, ox: k.x - hit.x, oz: k.z - hit.z, moved: false, before: snapshot() };
    } else if (found) {
      const i = found.object.userData.index, c = level.clouds[i];
      select(i);
      if (onPlane(c.y)) drag = { i, ox: c.x - hit.x, oz: c.z - hit.z, moved: false, before: snapshot() };
    }
    return !!(bird || found);
  }
  // Drop a new cloud where the pointer is. With follow, it keeps moving with the mouse until you let go.
  function placeCloud(follow) {
    if (level.clouds.length >= LIMITS.clouds) {
      note = `That's the most clouds a level can have (${LIMITS.clouds}).`;
      onSelect?.();
    } else if (onPlane(buildY)) {
      remember();
      level.clouds.push({ x: round1(hit.x), y: buildY, z: round1(hit.z), r: 3.2, k: 'n', i: '' });
      const i = level.clouds.length - 1;
      nodes.push(makeNode(i));
      select(i);
      level.won = false;
      refresh();
      onChange?.();
      if (follow) drag = { i, ox: 0, oz: 0, moved: true, before: null };
    }
  }
  function panTo(x, y) {
    const k = view.dist / innerHeight * 1.15;
    view.x += (x - pan.x) * k; view.z += (y - pan.y) * k * 1.3;
    pan.x = x; pan.y = y;
  }
  function dragTo(e) {
    aim(e);
    const c = (drag.crow ? level.crows : level.clouds)[drag.i];
    if (!onPlane(c.y)) return;
    const x = Math.round(clamp(hit.x + drag.ox, -LIMITS.far, LIMITS.far) * 10) / 10;
    const z = Math.round(clamp(hit.z + drag.oz, -LIMITS.far, LIMITS.far) * 10) / 10;
    if (x === c.x && z === c.z) return;
    c.x = x; c.z = z; drag.moved = true;
    (drag.crow ? crowNodes : nodes)[drag.i].group.position.set(c.x, c.y, c.z);
    if (drag.crow) showPick(); else refresh();
  }
  function letGo() {
    if (drag?.moved) {
      if (drag.before) remember(drag.before);
      level.won = false;
      onChange?.();
      onSelect?.();
    }
    drag = pan = null;
  }

  // ---------- mouse ----------
  canvas.addEventListener('mousedown', e => {
    if (!active || !level || fromTouch()) return;
    if (e.button !== 0) { pan = { x: e.clientX, y: e.clientY }; return; }
    note = '';
    if (!grab(e)) placeCloud(true);
  });
  addEventListener('mousemove', e => {
    if (!active || !level || fromTouch()) return;
    if (pan) panTo(e.clientX, e.clientY);
    else if (drag) dragTo(e);
  });
  addEventListener('mouseup', () => { if (!fromTouch()) letGo(); });

  // ---------- fingers ----------
  // One finger: tap empty sky for a new cloud, drag a cloud or crow to move it,
  // drag the sky to move the view. Two fingers: pinch to zoom, and move the view.
  const fingers = new Map();
  let tap = null, pinch = null;
  const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  const middle = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  canvas.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch' || !active || !level) return;
    e.preventDefault();
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 1) {
      note = '';
      tap = null;
      if (!grab(e)) { tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; onSelect?.(); }
    } else if (fingers.size === 2) {
      letGo(); tap = null;
      const m = middle();
      pinch = { d: spread(), dist: view.dist, x: m.x, y: m.y };
    }
  });
  addEventListener('pointermove', e => {
    const f = fingers.get(e.pointerId);
    if (!f || !active) return;
    f.x = e.clientX; f.y = e.clientY;
    if (pinch && fingers.size >= 2) {
      view.dist = clamp(pinch.dist * pinch.d / spread(), 16, 150);
      const m = middle();
      pan = { x: pinch.x, y: pinch.y }; panTo(m.x, m.y); pan = null;
      pinch.x = m.x; pinch.y = m.y;
    } else if (tap?.id === e.pointerId) {
      if (!pan && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 12) pan = { x: tap.x, y: tap.y };
      if (pan) panTo(e.clientX, e.clientY);
    } else if (drag && !pinch) dragTo(e);
  });
  const lift = e => {
    if (!fingers.delete(e.pointerId)) return;
    if (active && level && e.type === 'pointerup' && tap?.id === e.pointerId && !pan) { aim(e); placeCloud(false); }
    if (tap?.id === e.pointerId) tap = null;
    if (!fingers.size) { letGo(); tap = pinch = null; }
  };
  addEventListener('pointerup', lift);
  addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', e => {
    if (!active) return;
    e.preventDefault();
    view.dist = clamp(view.dist * (e.deltaY > 0 ? 1.12 : 0.89), 16, 150);
  }, { passive: false });
  addEventListener('keydown', e => {
    if (!active || !level || typing(e)) return;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); api.undo(); }
    else if (e.code === 'KeyR') api.raise(0.5);
    else if (e.code === 'KeyF') api.raise(-0.5);
    else if (e.code === 'KeyE') api.grow(0.2);
    else if (e.code === 'KeyQ') api.grow(-0.2);
    else if (e.code === 'Delete' || e.code === 'Backspace' || e.code === 'KeyX') api.remove();
  });

  // ---------- every frame ----------
  api.update = dt => {
    T += dt;
    if (!typingNow()) {
      const sp = view.dist * 0.9 * dt;
      const ix = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      const iz = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      view.x -= ix * sp; view.z += iz * sp;   // looking "north", right on screen is -x
    }
    view.x = clamp(view.x, -LIMITS.far, LIMITS.far); view.z = clamp(view.z, -LIMITS.far, LIMITS.far);
    camera.position.set(view.x, buildY + view.dist * 0.8, view.z - view.dist * 0.62);
    camera.lookAt(view.x, buildY, view.z);
    sky.position.copy(camera.position);
    sea.position.x = view.x; sea.position.z = view.z;
    grid.position.set(Math.round(view.x / 4) * 4, buildY - 0.05, Math.round(view.z / 4) * 4);
    sun.target.position.set(view.x, buildY, view.z);
    sun.position.set(view.x + 40, buildY + 110, view.z + 30);
    pick.material.color.setHex(Math.sin(T * 6) > 0 ? 0xffd23f : 0xfff3b0);
    crowNodes.forEach((n, i) => {          // the crows flap and bob a little
      n.crow.position.y = Math.sin(T * 2.4 + i) * 0.25;
      const f = Math.sin(T * 9 + i * 1.3) * 0.6;
      for (const w of n.crow.userData.wings) w.pivot.rotation.z = w.s * f;
    });
  };
  const typingNow = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
  // Slide the picture up a bit, so the middle of the view is not hidden under the buttons.
  api.layout = (w, h) => { camera.aspect = w / h; camera.setViewOffset(w, h, 0, h * 0.13, w, h); camera.updateProjectionMatrix(); };
  return api;
}
