// The villagers' map: every spot they can stand on, and which spots are joined by a clear straight walk.
// To get anywhere, a villager follows the joins from spot to spot, so nobody ever cuts through a wall.
// (index.html#navtest checks every join against every wall, fence and tree.)
export const NODES = {
  // the street, west to east (z = 11 keeps clear of the bollards, the geese and the peddler's cart)
  sw3: [-98, 10.3], sw2: [-72, 10.3], mw2: [-64.5, 10.3], mw: [-56, 10.3], sw1: [-46, 10.6], s0: [-37, 11], s1: [-24, 11], s2: [-12, 11.6], s3: [2.2, 11], s4: [10.3, 11],
  s5: [21, 11], s6: [31.9, 11], s7: [35.2, 10.5],
  // doorsteps and work spots on the north side of the street
  dH: [-31.4, 7.4], dG: [-23.7, 7.4], dD: [-12.4, 7.6], dC: [2.2, 7.6], dI: [21, 7.6], dS: [31.9, 7.8], bn: [16.5, 7.9],
  sweep: [-23.6, 6.9], gossip: [-21.9, 7.8], jug1: [7.2, 6.9], bh: [18.9, 7.3], b1: [16.0, 6.25], b2: [17.1, 6.25], fish: [-26, 14.72], ws: [22.6, 12.6], wash: [21.5, 15.05],
  // the bridge and the far quay
  bs: [-12, 22.6], q0: [-38, 22.6], q1: [-25, 22.6], q3: [4, 22.6], q4: [17, 22.6], q5: [29.5, 22.6], qm: [34.5, 21.0], qa: [32.2, 24.6], jug3: [-6, 23.1],
  f0: [-34.2, 23.5], f1: [-26.1, 23.5], f2: [-18.6, 23.5], f3: [-10.5, 23.5], f4: [-2.7, 23.5], f5: [5.2, 23.5], f6: [12.9, 23.5], f7: [20.8, 23.5], f8: [28.5, 23.5],
  // the market square
  mw_: [38.5, 10.5], mnw: [40, 3.4], mn1: [43.5, 3.4], mn: [47, 3.4], mne: [54, 3.4], me: [55.2, 10.5], mse: [55.2, 18.5], ms: [47, 18.8], msw: [38.5, 19],
  church: [43.6, -1.3], well: [47, 12.4], jug2: [43.2, 14.2], sG: [40, 2.2], sB: [47, 2.2], sF: [54, 2.2], sT: [56.2, 4.5], sK: [56.2, 10.5], sA: [56.2, 16.5],
  me2: [60.2, 7.5], me2b: [56.6, 7.5], od: [63.2, 5.7], me3: [56.3, 13.4], md: [63.2, 14], gd: [48.8, 22.6], cd: [40.1, 22.6],
  // north-east: the herb woman's house, the kitchen gardens and the beehives
  mne2: [57.2, 1.6], men: [62.9, -2.6], ne1: [63.8, -5.5], hd: [57.5, -5.3], ne3: [64.8, -12], ne4: [64.8, -19.2], gd3: [64, -23], gd2: [70, -27], gd1: [60, -36], g1: [62, -41],
  ne2: [78.5, -6.6], hvn: [87.2, -9], hv2: [87.2, -16], hv1: [87.2, -26],
  // the arena lane
  a1: [-37, -9], a2: [-41, -10.2], a3: [-44, -13], rc: [-44, -28], aw1: [-38.8, -14], aw2: [-38.8, -16.6],
  // the stable lane, the paddock and the road north
  l2: [10.3, -9.4], st: [13.4, -9.4], sy: [17.5, -9.8], thome: [17.3, -12.2], hayp: [22.4, -10.2], l3: [10.3, -21.5], n1: [10.3, -36], nx: [10.3, -46], nn: [10.3, -94], gN: [10.3, -97.4],
  pg: [14.2, -36], pi: [18, -36], pd2: [28, -37], hf2: [-9.4, -35.5], hf1: [-24.6, -35.5],
  // the north road of the ring, and the fields beyond it
  rnw2: [-72, -46], rnw1: [-44, -46], rh1: [-24.6, -46], rh2: [-9.4, -46], rne0: [36, -46], rne1: [62, -46], rne2: [86, -46], rne3: [93, -46],
  sg: [-44, -50.6], si: [-44, -58], sh1: [-52, -70], sh2: [-34, -78], nap: [-27.6, -57.4], whome: [-28, -87.2], hg: [36, -50.6], hi: [36, -58], hp2: [30, -68], m2: [86, -54.4], wf: [-6, -60],
  // west: the mill, the miller's cabbage field, the woodcutter's camp
  wn: [-72, -20], mn_: [-64.5, -12.5], cb1: [-60, -19], cb2: [-54, -26], ml: [-56, 5.2], gW: [-101.4, 10.3],
  c1: [-78, -51.7], c2: [-84, -58.7], chop: [-87.4, -58.2], lhome: [-91, -60.2], fire: [-88.6, -56.4],
  // south-west: the plank bridge and Teun's farm
  wbs: [-72, 22.3], qw2: [-64.5, 22.3], qw1: [-48.5, 22.3], qw0: [-41, 22.5], fd: [-48.5, 24.3], pgn: [-64.5, 28.4], fe1: [-41, 31], hens: [-42.2, 32.6], fe2: [-41, 46],
  // the south road of the ring, and the pastures beyond it
  sws: [-72, 46], rs1: [-30, 46], rsx: [32.2, 46], rs2: [62, 46], rs2b: [75.2, 46], rs3: [93, 46], apples: [-36.4, 42.2],
  rg: [-30, 48.9], ri: [-30, 55], rd2: [-40, 66], flute: [-11.4, 55.4], cg: [62, 48.9], ci: [62, 55], mk1: [56, 62], mk2: [48, 70], f2d: [75.2, 43.4], churn: [70.5, 43.4],
  al: [32.2, 38], ss2: [32.2, 88], ss: [32.2, 94], gS: [32.2, 97.4], m3: [21.6, 88], e0: [62, 21.5], e1: [62, 38],
  // the east road of the ring, and the orchard
  re1: [93, 20], re2: [93, -6.6], or1: [89.6, 19.7], or2: [89.6, 7.3],
};
// Chains of spots, each joined to the next.
const CHAINS = [
  'gW-sw3-sw2-mw2-mw-sw1-s0-s1-s2-s3-s4-s5-s6-s7-mw_', 'dH-s0', 'dG-s1', 'dD-s2', 'dC-s3', 'dI-s5', 'dS-s6', 'bn-s5', 'bn-s4', 'sweep-dG', 'gossip-dG', 'jug1-dC', 'bh-bn', 'b1-bn', 'b2-bn',
  'fish-s1', 'wash-ws-s5', 's2-bs', 'q0-q1-bs-q3-q4-q5-qa', 'qm-msw', 'qm-qa', 'jug3-bs', 'f0-q0', 'f1-q1', 'f2-q1', 'f3-bs', 'f4-q3', 'f5-q3', 'f6-q4', 'f7-q4', 'f8-q5',
  'mw_-mnw-mn1-mn-mne-me-mse-ms-msw-mw_', 'church-mn1', 'well-ms', 'well-mw_', 'jug2-mw_', 'sG-mnw', 'sB-mn', 'sF-mne', 'sT-me', 'sK-me', 'sA-mse', 'od-me2-me2b-me', 'md-me3-me', 'gd-ms', 'cd-msw',
  'mne-mne2-men-ne1-ne2-re2', 'hd-ne1', 'ne1-ne3-ne4-gd3-gd1-g1-rne1', 'gd2-gd3', 'ne2-hvn-hv2-hv1',
  's0-a1-a2-a3-rc-rnw1', 'a2-aw1-aw2', 's4-l2-st-sy', 'thome-sy', 'hayp-sy', 'l2-l3-n1-nx-nn-gN', 'n1-pg-pi-pd2', 'n1-hf2', 'rh1-hf1', 'rh2-hf2',
  'rnw2-rnw1-rh1-rh2-nx-rne0-rne1-rne2-rne3', 'rnw1-sg-si-sh1-sh2-whome', 'si-sh2', 'si-nap', 'rne0-hg-hi-hp2', 'rne2-m2', 'rh2-wf',
  'sw2-wn-rnw2', 'mw2-mn_-cb1-cb2', 'ml-mw', 'rnw2-c1-c2-chop', 'chop-lhome', 'c2-fire',
  'sw2-wbs-sws', 'q0-qw0-qw1-qw2-wbs', 'fd-qw1', 'pgn-qw2', 'qw0-fe1-fe2', 'hens-fe1',
  'sws-fe2-rs1-rsx-rs2-rs2b-rs3', 'apples-fe2', 'rs1-rg-ri-rd2', 'ri-flute', 'rs2-cg-ci-mk1-mk2', 'rs2b-f2d-churn',
  'qa-al-rsx-ss2-ss-gS', 'ss2-m3', 'mse-e0-e1-rs2', 'rs3-re1-re2-rne3', 're1-or1-or2',
];
// Spots that are not plain standing-on-the-ground: sitting on a bench or the quay, kneeling at the water.
// `y` sinks you down, `rot` is the way you face, and `through` means the last step goes past a wall on purpose.
export const SPOT = {
  b1: { y: -0.25, rot: 0, through: 1 }, b2: { y: -0.25, rot: 0, through: 1 }, fish: { y: -0.62, rot: 0, through: 1 }, wash: { y: -0.92, rot: 0, through: 1 },
  sweep: { rot: 0.4 }, bh: { rot: Math.PI - 0.5 }, chop: { rot: Math.PI }, fire: { y: -0.3, rot: Math.PI }, church: { rot: 0 }, nap: { y: -0.3, rot: -1.2 }, flute: { y: -0.3, rot: 2.6 },
  hv1: { rot: -Math.PI / 2 }, hv2: { rot: -Math.PI / 2 }, sG: { rot: Math.PI }, sB: { rot: Math.PI }, sF: { rot: Math.PI }, sT: { rot: Math.PI / 2 }, sK: { rot: Math.PI / 2 }, sA: { rot: Math.PI / 2 },
  aw1: { rot: Math.PI / 2 }, aw2: { rot: Math.PI / 2 }, churn: { rot: 0 }, hens: { rot: -1 }, pgn: { rot: 0 }, gW: { rot: -Math.PI / 2 }, gN: { rot: Math.PI }, gS: { rot: 0 },
  jug1: { rot: 0.3 }, jug2: { rot: -0.6 }, jug3: { rot: Math.PI }, ml: { rot: Math.PI }, m2: { rot: Math.PI }, m3: { rot: -Math.PI / 2 },
};

export const LINKS = {};           // name -> [[other, distance], …]
export const EDGES = [];           // [a, b] once each
for (const chain of CHAINS) {
  const names = chain.split('-');
  for (let i = 1; i < names.length; i++) {
    const a = names[i - 1], b = names[i];
    if (!NODES[a] || !NODES[b]) throw new Error('nav: no such spot ' + a + ' or ' + b);
    const d = Math.hypot(NODES[a][0] - NODES[b][0], NODES[a][1] - NODES[b][1]);
    (LINKS[a] ??= []).push([b, d]); (LINKS[b] ??= []).push([a, d]); EDGES.push([a, b]);
  }
}
// The shortest way from one spot to another, as a list of spot names (without the first one).
const memo = new Map();
export function route(from, to) {
  if (from === to) return [];
  const key = from + '>' + to;
  if (memo.has(key)) return memo.get(key);
  const dist = { [from]: 0 }, prev = {}, open = new Set([from]);
  while (open.size) {
    let best = null;
    for (const n of open) if (best === null || dist[n] < dist[best]) best = n;
    if (best === to) break;
    open.delete(best);
    for (const [n, d] of LINKS[best] ?? []) if (dist[n] === undefined || dist[best] + d < dist[n]) { dist[n] = dist[best] + d; prev[n] = best; open.add(n); }
  }
  const path = [];
  if (prev[to] !== undefined) for (let n = to; n !== from; n = prev[n]) path.unshift(n);
  memo.set(key, path);
  return path;
}
export function pathLength(from, to) {
  let d = 0, at = from;
  for (const n of route(from, to)) { d += Math.hypot(NODES[n][0] - NODES[at][0], NODES[n][1] - NODES[at][1]); at = n; }
  return d;
}
