// Every skin is just a set of colours. Add a new one here and it shows up in
// the crates and the skins shelf by itself. The first skin in each list is
// the one you start with.

export const PIGEON_SKINS = [
  { id: 'classic', name: 'City Pigeon', body: 0xa9b2c6, chest: 0xcfd5e2, head: 0x6c7691, wing: 0x7f89a3, tip: 0x474d66, neck: 0x2fa98c, collar: 0x8e5bd0, beak: 0xffa62b, legs: 0xff7a59, eye: 0xff8a1f },
  { id: 'snowy', name: 'Snowy Dove', body: 0xf4f6fb, chest: 0xffffff, head: 0xe6ebf6, wing: 0xdfe5f2, tip: 0xb4c0d8, neck: 0xcfe0ff, collar: 0x9fc2ff, beak: 0xffb347, legs: 0xff8f70, eye: 0x3aa0ff },
  { id: 'lava', name: 'Lava Bird', body: 0x3a2a2a, chest: 0xff7a1a, head: 0x2b2020, wing: 0x4a2f2a, tip: 0x1d1414, neck: 0xff9d2e, collar: 0xffd23f, beak: 0xffd23f, legs: 0xff7a1a, eye: 0xffe14d, glow: true },
  { id: 'parrot', name: 'Party Parrot', body: 0x3ccf5a, chest: 0xffd23f, head: 0xff4d4d, wing: 0x2a8fe8, tip: 0x1c5fb8, neck: 0xffd23f, collar: 0xff8a1f, beak: 0x3a3a44, legs: 0x8a8f9c, eye: 0xffffff },
  { id: 'flamingo', name: 'Flamingo', body: 0xff8fc0, chest: 0xffc2dc, head: 0xff6fae, wing: 0xff7ab5, tip: 0xe0468c, neck: 0xffb0d2, collar: 0xffffff, beak: 0x2b2b3c, legs: 0xff5d9e, eye: 0xffe14d },
  { id: 'ninja', name: 'Ninja', body: 0x2e3040, chest: 0x3d4054, head: 0x23242f, wing: 0x2a2c3a, tip: 0x15161d, neck: 0xe23b3b, collar: 0xe23b3b, beak: 0x8a8f9c, legs: 0x55586a, eye: 0xffffff },
  { id: 'robo', name: 'Robo Bird', body: 0xc3ccd6, chest: 0xe6edf2, head: 0x8f9aa6, wing: 0x9aa6b2, tip: 0x5b6570, neck: 0x28e0ff, collar: 0x28e0ff, beak: 0xffd23f, legs: 0x6d7782, eye: 0x28e0ff, glow: true },
  { id: 'bluejay', name: 'Blue Jay', body: 0x3f8cff, chest: 0xeaf3ff, head: 0x2a62d9, wing: 0x2f74ec, tip: 0x15306e, neck: 0xffffff, collar: 0x15306e, beak: 0x30323d, legs: 0x5d6475, eye: 0xffffff },
  { id: 'galaxy', name: 'Galaxy', body: 0x5b3fb5, chest: 0x8e5bd0, head: 0x33206e, wing: 0x4a2f9c, tip: 0x1f1447, neck: 0xff6fd8, collar: 0x46e0ff, beak: 0xffd23f, legs: 0xff9d4d, eye: 0x46e0ff, glow: true },
  // The owner's skin. It is never in a crate. The only way to get it is to
  // type the secret word in the lobby.
  { id: 'owner', name: 'Golden King', secret: true, crown: true, shine: true, sparkle: true, coinTrail: true,
    body: 0xffcc33, chest: 0xffe98a, head: 0xffb81c, wing: 0xf5ae14, tip: 0xc27c00, neck: 0xfff3c4, collar: 0xd92b3a, beak: 0xff7a1a, legs: 0xff7a1a, eye: 0xffffff },
];

// The owner's secret word. Type it on the lobby screen to unlock the Golden
// King and the Golden Blaster. Change it here to anything you like (small letters, no spaces).
export const OWNER_CODE = 'kingpigeon';

// shot is the colour of what the pistol fires. A skin can have shots (a
// list) instead, and then every shot is the next colour in the list.
// barrel and sight are optional extra colours.
export const PISTOL_SKINS = [
  { id: 'classic', name: 'Classic Blaster', body: 0xff6b2c, grip: 0x2b6fff, tip: 0xffd23f, shot: 0xffe14d },
  { id: 'bubblegum', name: 'Bubblegum', body: 0xff7ac0, grip: 0xffffff, tip: 0x7be0ff, shot: 0xff9ad0 },
  { id: 'lime', name: 'Lime Zap', body: 0x7be03a, grip: 0x22262e, tip: 0xe6ff5a, shot: 0xb6ff4d, glow: true },
  { id: 'ice', name: 'Ice Pop', body: 0xbfeaff, grip: 0x5aa9ff, tip: 0xffffff, shot: 0xaee6ff },
  { id: 'lava', name: 'Lava', body: 0xe23b3b, grip: 0x2b2020, tip: 0xff9d2e, shot: 0xff7a1a, glow: true },
  { id: 'galaxy', name: 'Galaxy', body: 0x6a3fd0, grip: 0x23204a, tip: 0x46e0ff, shot: 0xc18bff, glow: true },
  { id: 'banana', name: 'Banana', body: 0xffe14d, grip: 0x8a5a2b, tip: 0xfff7b0, shot: 0xffe14d },
  { id: 'melon', name: 'Watermelon', body: 0x3ccf5a, grip: 0xff5d7a, tip: 0x23262e, shot: 0xff7a95 },
  { id: 'rainbow', name: 'Rainbow Blaster', body: 0xff5d5d, grip: 0x46a6ff, barrel: 0x4cd97b, tip: 0xffd23f, sight: 0xa66bff, glow: true,
    shot: 0xff5d5d, shots: [0xff5d5d, 0xff9f43, 0xffd23f, 0x4cd97b, 0x46a6ff, 0xa66bff] },
  // The owner's pistol. Like the Golden King, it is never in a crate and
  // only comes from typing the secret word.
  { id: 'gold', name: 'Golden Blaster', secret: true, shine: true, glow: true, body: 0xffcc33, grip: 0xc27c00, tip: 0xfff3b0, shot: 0xfff3b0 },
];

export const CRATE_COST = 5;
export const skinById = (list, id) => list.find(s => s.id === id) ?? list[0];
