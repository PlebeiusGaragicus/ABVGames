import { THREE, keys, clamp, mulberry, typing } from './common.js';
import { flat, cloudGeometry, makePigeon, posePigeon, makeCrow, makePistol, makeBread, makeNest, makeFlag, makeSky, SKY_LOW } from './models.js';
import { LIMITS, KIND_NAMES, hop, reach } from './levels.js';

const CLOUD_COLOR = { normal: 0xf6f9ff, moving: 0xd9c4ff, checkpoint: 0xffefb8, goal: 0xffdf8a };
const RING_COLOR = { fly: 0xff9d2e, none: 0xe23b3b };

// The Level Maker. You look down at the sky from above. Click empty sky to
// drop a cloud, drag clouds around, and use the buttons to change them.
export function createEditor({ canvas, onChange, onSelect }) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY_LOW.getHex(), 120, 420);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 900);
  const sky = makeSky();
  scene.add(sky);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x7fa2e0, 1.4));
  const sun = new THREE.DirectionalLight(0xfffaf0, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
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
  const undo = [];
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  let level = null, sel = -1, buildY = 0, drag = null, pan = null, active = false, T = 0, note = '';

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
    if (c.k === 'g') group.add(makeNest());
    if (c.i) {
      const item = c.i === 'p' ? makePistol() : makeBread();
      item.scale.setScalar(c.i === 'p' ? 2.3 : 1.5);
      item.position.set(c.k === 'f' ? 1.2 : 0, 1.5, 0);
      group.add(item);
    }
    for (let n = 0; n < c.c; n++) {
      const crow = makeCrow();
      const a = n * 2.1 + i;
      crow.position.set(Math.cos(a) * 1.6, 4 + n * 0.5, Math.sin(a) * 1.6);
      crow.rotation.y = a;
      group.add(crow);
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
  function redraw(i) {
    if (nodes[i]) clearNode(nodes[i]);
    nodes[i] = makeNode(i);
  }
  function redrawAll() {
    nodes.forEach(clearNode);
    nodes.length = 0;
    level.clouds.forEach((_, i) => nodes.push(makeNode(i)));
    refresh();
  }

  // Work out the bridges, the warning rings and the status line.
  function refresh() {
    const cs = level.clouds;
    let n = 0;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length && n < MAX_LINKS; b++) {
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
    const how = reach(cs);
    how.forEach((h, i) => {
      const ring = nodes[i]?.ring;
      if (!ring) return;
      ring.visible = h !== 'jump';
      ring.material.color.setHex(h === 'fly' ? RING_COLOR.fly : RING_COLOR.none);
    });
    const nest = cs.findIndex(c => c.k === 'g');
    status.nest = nest < 0 ? 'none' : how[nest] ?? 'stuck';
    status.clouds = cs.length;
    status.crows = cs.reduce((s, c) => s + c.c, 0);
    showPick();
    onSelect?.();
  }
  const status = { nest: 'none', clouds: 0, crows: 0 };

  function showPick() {
    const c = level?.clouds[sel];
    pick.visible = !!c;
    if (!c) return;
    pick.position.set(c.x, c.y + 0.15, c.z);
    pick.scale.set(c.r + 0.5, c.r + 0.5, 1);
  }

  // ---------- changing the level ----------
  function remember() {
    undo.push(JSON.stringify(level.clouds));
    if (undo.length > 60) undo.shift();
  }
  function changed(i) {
    level.won = false;                    // a changed level has to be beaten again
    if (i === undefined) redrawAll(); else { redraw(i); refresh(); }
    onChange?.();
  }
  function select(i) {
    sel = i;
    if (level.clouds[i]) buildY = level.clouds[i].y;
    showPick();
    onSelect?.();
  }
  const api = {
    scene, camera, status,
    get level() { return level; },
    get selected() { return level?.clouds[sel] ?? null; },
    get selectedIndex() { return sel; },
    get note() { return note; },
    get canUndo() { return undo.length > 0; },
    set active(v) { active = v; drag = pan = null; },
    open(lv) {
      level = lv; sel = -1; buildY = 0; undo.length = 0; note = '';
      const s = lv.clouds[0];
      view.x = s.x; view.z = s.z + 12; view.dist = 46;
      redrawAll();
    },
    undo() {
      if (!undo.length) return;
      level.clouds = JSON.parse(undo.pop());
      sel = Math.min(sel, level.clouds.length - 1);
      changed();
    },
    raise(d) {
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
    addCrow(d) {
      const c = api.selected; if (!c || sel === 0) return;
      if (d > 0 && (status.crows >= LIMITS.crows || c.c >= LIMITS.crowsPerCloud)) return;
      if (d < 0 && c.c <= 0) return;
      remember();
      c.c += d;
      changed(sel);
    },
    remove() {
      if (sel <= 0) return;               // the start cloud stays
      remember();
      level.clouds.splice(sel, 1);
      sel = -1;
      changed();
    },
  };

  // ---------- mouse ----------
  function aim(e) {
    ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  }
  function onPlane(y) {
    plane.set(new THREE.Vector3(0, 1, 0), -y);
    return ray.ray.intersectPlane(plane, hit);
  }
  canvas.addEventListener('mousedown', e => {
    if (!active || !level) return;
    if (e.button !== 0) { pan = { x: e.clientX, y: e.clientY }; return; }
    aim(e);
    const found = ray.intersectObjects(nodes.map(n => n.mesh), false)[0];
    note = '';
    if (found) {
      const i = found.object.userData.index, c = level.clouds[i];
      select(i);
      if (onPlane(c.y)) drag = { i, ox: c.x - hit.x, oz: c.z - hit.z, moved: false, before: JSON.stringify(level.clouds) };
    } else if (level.clouds.length >= LIMITS.clouds) {
      note = `That's the most clouds a level can have (${LIMITS.clouds}).`;
      onSelect?.();
    } else if (onPlane(buildY)) {
      remember();
      level.clouds.push({ x: Math.round(hit.x * 10) / 10, y: buildY, z: Math.round(hit.z * 10) / 10, r: 3.2, k: 'n', i: '', c: 0 });
      const i = level.clouds.length - 1;
      nodes.push(makeNode(i));
      select(i);
      level.won = false;
      refresh();
      onChange?.();
      drag = { i, ox: 0, oz: 0, moved: true, before: null };
    }
  });
  addEventListener('mousemove', e => {
    if (!active || !level) return;
    if (pan) {
      const k = view.dist / innerHeight * 1.15;
      view.x += (e.clientX - pan.x) * k; view.z += (e.clientY - pan.y) * k * 1.3;
      pan.x = e.clientX; pan.y = e.clientY;
    } else if (drag) {
      aim(e);
      const c = level.clouds[drag.i];
      if (!onPlane(c.y)) return;
      const x = Math.round(clamp(hit.x + drag.ox, -LIMITS.far, LIMITS.far) * 10) / 10;
      const z = Math.round(clamp(hit.z + drag.oz, -LIMITS.far, LIMITS.far) * 10) / 10;
      if (x === c.x && z === c.z) return;
      c.x = x; c.z = z; drag.moved = true;
      nodes[drag.i].group.position.set(c.x, c.y, c.z);
      refresh();
    }
  });
  addEventListener('mouseup', () => {
    if (drag?.moved) {
      if (drag.before) { undo.push(drag.before); if (undo.length > 60) undo.shift(); }
      level.won = false;
      onChange?.();
      onSelect?.();
    }
    drag = pan = null;
  });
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
  };
  const typingNow = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? '');
  // Slide the picture up a bit, so the middle of the view is not hidden under the buttons.
  api.layout = (w, h) => { camera.aspect = w / h; camera.setViewOffset(w, h, 0, h * 0.13, w, h); camera.updateProjectionMatrix(); };
  return api;
}
