// Card art. Every face and the card back are painted on a canvas here, so the
// game needs no picture files. The suits are drawn as shapes (not font
// letters), so they look the same on every computer.
import { THREE, canvasTexture } from './common.js';
import { rankOf, suitOf } from './rules.js';

export const CARD_W = 1, CARD_H = 1.4;
export const RED = '#e02d3c', BLACK = '#1b2233';
export const suitColor = suit => (suit === 'H' || suit === 'D' ? RED : BLACK);
const FONT = '"Baloo 2", "Fredoka", "Nunito", "Arial Rounded MT Bold", "Arial Black", "DejaVu Sans", Arial, sans-serif';

/** Traces a suit shape, s pixels tall, centred on cx, cy. Fill it afterwards. */
export function suitPath(ctx, suit, cx, cy, s) {
  ctx.beginPath();
  if (suit === 'H') {
    ctx.moveTo(cx, cy + s * 0.5);
    ctx.bezierCurveTo(cx - s * 0.8, cy + s * 0.02, cx - s * 0.52, cy - s * 0.62, cx, cy - s * 0.22);
    ctx.bezierCurveTo(cx + s * 0.52, cy - s * 0.62, cx + s * 0.8, cy + s * 0.02, cx, cy + s * 0.5);
  } else if (suit === 'D') {
    const w = s * 0.42, h = s * 0.54, k = 0.38;
    ctx.moveTo(cx, cy - h);
    ctx.quadraticCurveTo(cx + w * k, cy - h * k, cx + w, cy);
    ctx.quadraticCurveTo(cx + w * k, cy + h * k, cx, cy + h);
    ctx.quadraticCurveTo(cx - w * k, cy + h * k, cx - w, cy);
    ctx.quadraticCurveTo(cx - w * k, cy - h * k, cx, cy - h);
  } else if (suit === 'S') {
    ctx.moveTo(cx, cy - s * 0.52);
    ctx.bezierCurveTo(cx + s * 0.8, cy - s * 0.02, cx + s * 0.5, cy + s * 0.55, cx + s * 0.05, cy + s * 0.2);
    ctx.lineTo(cx + s * 0.2, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.2, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.05, cy + s * 0.2);
    ctx.bezierCurveTo(cx - s * 0.5, cy + s * 0.55, cx - s * 0.8, cy - s * 0.02, cx, cy - s * 0.52);
  } else {   // clubs: three balls and a stem
    const r = s * 0.235;
    const ball = (x, y) => { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); };
    ball(cx, cy - s * 0.25);
    ball(cx - s * 0.25, cy + s * 0.08);
    ball(cx + s * 0.25, cy + s * 0.08);
    ctx.moveTo(cx - s * 0.1, cy - s * 0.05);
    ctx.rect(cx - s * 0.1, cy - s * 0.1, s * 0.2, s * 0.3);
    ctx.moveTo(cx, cy + s * 0.05);
    ctx.lineTo(cx + s * 0.2, cy + s * 0.5);
    ctx.lineTo(cx - s * 0.2, cy + s * 0.5);
    ctx.closePath();
  }
}
function suit(ctx, s, cx, cy, size, color = suitColor(s)) {
  suitPath(ctx, s, cx, cy, size);
  ctx.fillStyle = color;
  ctx.fill();
}

/** A small picture of a suit for buttons and labels (a canvas element). */
export function suitIcon(s, size = 64, color) {
  const c = document.createElement('canvas');
  c.width = c.height = size * 2;
  c.style.width = c.style.height = size + 'px';
  suit(c.getContext('2d'), s, size, size, size * 1.7, color);
  return c;
}

function text(ctx, str, x, y, px, color, { stroke, squeeze = 1, weight = 900 } = {}) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squeeze, 1);
  ctx.font = `${weight} ${px}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = stroke.width; ctx.strokeStyle = stroke.color; ctx.strokeText(str, 0, 0); }
  ctx.fillStyle = color;
  ctx.fillText(str, 0, 0);
  ctx.restore();
}
function crown(ctx, cx, cy, w, points) {
  const h = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy - h * 0.3);
  for (let i = 0; i < points; i++) {
    const x0 = cx - w / 2 + (w / points) * i, x1 = x0 + w / points;
    ctx.lineTo((x0 + x1) / 2 - w / points * 0.25, cy + h * 0.05);
    ctx.lineTo((x0 + x1) / 2, cy - h / 2 - (i === (points - 1) / 2 ? h * 0.2 : 0));
    ctx.lineTo((x0 + x1) / 2 + w / points * 0.25, cy + h * 0.05);
  }
  ctx.lineTo(cx + w / 2, cy - h * 0.3);
  ctx.lineTo(cx + w / 2, cy + h / 2);
  ctx.closePath();
  ctx.fillStyle = '#ffc928';
  ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#b97a00'; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.fillStyle = '#ff5fa2';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(cx + (i - 1) * w * 0.27, cy + h * 0.25, w * 0.05, 0, 7); ctx.fill(); }
}

const W = 300, H = 420;
function paintFace(ctx, card) {
  const r = rankOf(card), s = suitOf(card), col = suitColor(s);
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(0, 0, W, H);
  ctx.lineWidth = 6; ctx.strokeStyle = '#d9d2c0';
  ctx.strokeRect(3, 3, W - 6, H - 6);

  const corner = () => {
    text(ctx, r, 47, 52, 78, col, { squeeze: r === '10' ? 0.72 : 1 });
    suit(ctx, s, 47, 122, 54);
  };
  corner();
  ctx.save(); ctx.translate(W, H); ctx.rotate(Math.PI); corner(); ctx.restore();

  const cx = W / 2 + 22, cy = H / 2;
  if (r === '8') {
    // The wild card: a rainbow sun behind a giant 8.
    const rays = ['#ff5a5a', '#ff9d2e', '#ffd23f', '#3ddc84', '#3db8ff', '#8a6bff', '#ff5fa2', '#ffd23f'];
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 118, (i / 16) * Math.PI * 2, ((i + 1) / 16) * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = rays[i % rays.length];
      ctx.globalAlpha = i % 2 ? 0.95 : 0.6;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(cx, cy, 82, 0, 7); ctx.fillStyle = '#fffdf4'; ctx.fill();
    text(ctx, '8', cx, cy + 6, 170, col, { stroke: { width: 12, color: '#fff' } });
    text(ctx, 'WILD', cx, cy + 150, 34, '#8a6bff', { weight: 800 });
  } else if (r === 'J' || r === 'Q' || r === 'K') {
    ctx.fillStyle = s === 'H' || s === 'D' ? '#ffe3e0' : '#dfe6f5';
    ctx.beginPath(); ctx.roundRect(cx - 88, cy - 132, 176, 264, 22); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = col; ctx.stroke();
    crown(ctx, cx, cy - 86, r === 'J' ? 86 : 120, r === 'J' ? 1 : r === 'Q' ? 3 : 5);
    text(ctx, r, cx, cy + 4, 150, col);
    suit(ctx, s, cx, cy + 96, 50);
  } else {
    suit(ctx, s, cx, cy, r === 'A' ? 230 : 200);
    if (r !== 'A') text(ctx, r, cx, cy + (s === 'H' ? -8 : s === 'S' ? 16 : s === 'C' ? 4 : 2), s === 'D' ? 84 : 104, '#fff',
      { squeeze: r === '10' ? 0.74 : 1, stroke: { width: 10, color: col } });
  }
}

function paintBack(ctx) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#7a4bff'); g.addColorStop(1, '#2f7bff');
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(16, 16, W - 32, H - 32, 20); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(16, 16, W - 32, H - 32, 20); ctx.clip();
  // polka dots and little stars
  for (let y = 0; y < 12; y++) for (let x = 0; x < 9; x++) {
    const px = 30 + x * 34 + (y % 2) * 17, py = 30 + y * 34;
    ctx.fillStyle = (x + y) % 3 ? '#ffffff30' : '#ffd23f90';
    ctx.beginPath(); ctx.arc(px, py, (x + y) % 3 ? 6 : 8, 0, 7); ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffffffd0';
  ctx.beginPath(); ctx.roundRect(28, 28, W - 56, H - 56, 14); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 74, 0, 7); ctx.fillStyle = '#ffd23f'; ctx.fill();
  ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke();
  // a sideways-safe badge: the 8 reads the same upside down
  text(ctx, '8', W / 2, H / 2 + 4, 118, '#e02d3c', { stroke: { width: 10, color: '#fff' } });
}

let geo, backMat, glowMat;
function shared() {
  if (geo) return;
  const w = CARD_W / 2, h = CARD_H / 2, r = 0.085;
  const sh = new THREE.Shape();
  sh.moveTo(-w + r, -h);
  sh.lineTo(w - r, -h); sh.quadraticCurveTo(w, -h, w, -h + r);
  sh.lineTo(w, h - r); sh.quadraticCurveTo(w, h, w - r, h);
  sh.lineTo(-w + r, h); sh.quadraticCurveTo(-w, h, -w, h - r);
  sh.lineTo(-w, -h + r); sh.quadraticCurveTo(-w, -h, -w + r, -h);
  geo = new THREE.ShapeGeometry(sh, 5);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / CARD_W + 0.5, pos.getY(i) / CARD_H + 0.5);
  backMat = new THREE.MeshLambertMaterial({ map: canvasTexture(W, H, paintBack) });
  glowMat = new THREE.MeshBasicMaterial({ color: 0xffe14d });
}

/**
 * One card: a group with a face, a back and a yellow glow rim (hidden until
 * the card is playable). The face points along +Z.
 */
export function createCard(card) {
  shared();
  const group = new THREE.Group();
  const frontMat = new THREE.MeshLambertMaterial({ map: canvasTexture(W, H, ctx => paintFace(ctx, card)) });
  const front = new THREE.Mesh(geo, frontMat);
  front.position.z = 0.006;
  const back = new THREE.Mesh(geo, backMat);
  back.position.z = -0.006;
  back.rotation.y = Math.PI;
  const glow = new THREE.Mesh(geo, glowMat);
  glow.scale.set(1.1, 1.075, 1);
  glow.visible = false;
  front.castShadow = back.castShadow = true;
  front.userData.card = back.userData.card = card;
  group.add(front, back, glow);
  return { id: card, group, front, back, glow, frontMat };
}
