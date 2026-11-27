// Every job in the village: who does it, where their shop stands, what they make and how.
// This file is only facts and numbers. shops.js builds the buildings, game.js runs the day.

export const DYES = { brown: 0x8b5a2b, black: 0x2e2a28, red: 0xb5332b, green: 0x3f7d3a, blue: 0x2f5fa8 };
const css = c => '#' + c.toString(16).padStart(6, '0');
export const UP_Y = 3.15;            // how high the upstairs floor of the inn is

// Everything you can own. `food` goes in the pantry, `gift` is for giving away.
export const ITEM = {
  leather: { n: 'Leather', p: 4 }, thread: { n: 'Thread', p: 1 }, nails: { n: 'Nails', p: 1 }, wax: { n: 'Wax', p: 2 },
  dye: { n: 'Dye', p: 3 }, buckle: { n: 'Buckles', p: 4 }, cloth: { n: 'Cloth', p: 3 }, iron: { n: 'Iron', p: 3 },
  coal: { n: 'Charcoal', p: 1 }, hay: { n: 'Hay', p: 1 }, horseshoe: { n: 'Horseshoes', p: 5 }, cider: { n: 'Cider', p: 1 },
  water: { n: 'Water', p: 0 },
  knife: { n: 'Kitchen knives', p: 6, keep: 1 }, sword: { n: 'Swords', p: 30, keep: 1 },   // `keep` things are yours for good
  bread: { n: 'Bread', p: 1, food: 1 }, cheese: { n: 'Cheese', p: 2, food: 1 }, egg: { n: 'Eggs', p: 1, food: 1 },
  cabbage: { n: 'Cabbage', p: 1, food: 1 }, apple: { n: 'Apples', p: 1, food: 1 }, milk: { n: 'Milk', p: 1, food: 1 }, honey: { n: 'Honey', p: 3, food: 1 },
  flowers: { n: 'Flowers', p: 2, gift: 1 }, ribbon: { n: 'Ribbons', p: 3, gift: 1 }, toy: { n: 'Wooden toys', p: 4, gift: 1 },
};
// What you can eat at your table, best first.
export const FOOD = { meal: { n: 'a hot meal', v: 70 }, cheese: { n: 'cheese', v: 45 }, bread: { n: 'bread', v: 32 }, honey: { n: 'bread and honey', v: 30 },
  broth: { n: 'thin broth', v: 26 }, milk: { n: 'a mug of milk', v: 22 }, apple: { n: 'an apple', v: 18 } };
// Market stalls sell produce and gifts. The peddler sells whatever your own trade needs, at double price.
export const STALL = {
  grocer: { who: 'the greengrocer', items: ['apple', 'cabbage'] }, bee: { who: 'the beekeeper', items: ['honey', 'wax'] },
  flowers: { who: 'the flower seller', items: ['flowers'] }, gifts: { who: 'the toymaker', items: ['toy', 'ribbon'] },
  baker: { who: 'the baker', items: ['bread'] }, farmer: { who: 'the farmer', items: ['cheese', 'egg', 'milk'] },
  peddler: { who: 'the peddler', items: [], mult: 2 },
};

const HELP = {
  steer: what => `Steer the ${what} with <kbd>A</kbd> <kbd>D</kbd> or the mouse. Stay on the white chalk line!`,
  dip: 'Hold <kbd>Space</kbd> to dip it in. Let go when you think it matches the colour on the card. Too long and it goes black!',
  seam: 'Keep the needle on the seam with <kbd>W</kbd> <kbd>S</kbd> or the mouse. Press <kbd>Space</kbd> as it passes each hole!',
  strike: what => `Aim the hammer at the glowing ${what} with <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> when the power is in the green. Not too hard!`,
  rub: 'Tap <kbd>A</kbd> and <kbd>D</kbd> in turn, or wiggle the mouse. Keep your speed in the green!',
  pot: 'Move your hand with <kbd>A</kbd> <kbd>D</kbd> or the mouse. Press <kbd>Space</kbd> to drop each thing into the swinging pot. Miss, and it falls in the fire!',
  pour: 'Hold <kbd>Space</kbd> to open the tap. Let go when the mug is full up to the green line. Too much and it spills!',
};

// A step: where it is done, which little game it is, what it uses up, and what clumsy work wastes.
//   mats(order) -> { item: howMany }      cfg(order, hard) -> settings for the little game
export const JOBS = {
  // ------------------------------------------------------------------ the cobbler
  cobbler: {
    name: 'Joost', title: 'cobbler', emoji: '👞', icon: '👞', shop: 'shop', sign: 'COBBLER',
    blurb: 'Make shoes and boots for the whole village.',
    look: { tunic: 0x4f7a4a, legs: 0x5a4632, hair: 0x6b3f1c, apron: 0x8a5a33, hat: 'cap', hatColor: 0x7a3b2e },
    box: [-5, -8, 5, 6], start: [-2.6, -5.4],
    P: { bed: [-3.2, -6.7], bedAt: [-4.2, -6.7], table: [2.2, -3.8], door: [2.2, 6], counter: [3.75, 3.2], shelf: [3.6, 0], rack: [-3.6, 0],
      queue: [[3.75, 4.4], [2.5, 4.9], [1.3, 4.5]], dust: [[-2.6, 1.4], [0.4, 3.9], [2.2, 1.6], [1.0, 5.0]],
      barrel: [4.3, -7.2], hearth: [-0.8, -6.4], well: [-4, -13], chop: [5, -13], coop: [1.5, -16.2] },
    path: [[2.2, 8.4], [2.2, 5.2]], npc: { pos: [3.75, 2.4], rot: 0, talk: [3.75, 3.2] },
    hello: 'Good day! Sore feet? My shoes are the best in the village.',
    stock: { leather: 4, thread: 6, nails: 6, wax: 2, dye: 1, buckle: 0 }, food: { bread: 3 },
    show: ['leather', 'thread', 'nails', 'wax', 'dye', 'buckle'], peddler: ['leather', 'thread', 'nails', 'wax'],
    chores: [['water', 'Fetch water'], ['fire', 'Light the fire'], ['eggs', 'Collect the eggs'], ['eat', 'Eat breakfast'], ['sweep', 'Sweep the shop']],
    raw: 'leather', rackName: 'Leather rack', buyHint: 'Marieke the dressmaker sells leather, thread and dye. Bram the blacksmith sells nails and buckles.',
    words: { things: 'shoes', greet: 'Good morrow, cobbler!', put: 'Put the shoes on the shelf', shelfIdle: 'Order shelf. Finished shoes wait here for their owners.',
      finished: 'These shoes are finished. Put them on the shelf.', work: 'Make shoes for customers', dust: 'Sweep up the dust', sweeping: 'Sweeping…', clean: 'The shop is clean!',
      master: 'The Shoemakers\' Guild has made you a <b>Master</b>. Everyone in town wears your shoes!', lost: 'Too many customers went home unhappy, and nobody comes to your shop any more.',
      intro: 'Your shop is at the front of your house, under the big pointed gable, and you live in the kitchen at the back.<br><br>Do your <b>morning chores</b>, then <b>open the shop</b>. Make shoes for your customers with your tools. You will need <b>leather</b> from the dress shop and <b>nails</b> from the blacksmith.' },
    first: 'shoes', pool: [['repair', 0, 2], ['shoes', 0, 3], ['boots', 45, 2], ['fancy', 60, 3]],
    kinds: {
      repair: { name: 'Shoe repair', steps: ['stitch', 'sole'], price: 6, brought: 'worn shoes to mend', quick: 1, ask: 'My old shoes have a hole in them. Can you mend them?' },
      shoes: { name: 'Simple shoes', steps: ['cut', 'stitch', 'sole'], price: 14, raw: 1, ask: 'I need a pair of simple shoes.' },
      boots: { name: 'Tall boots', steps: ['cut', 'stitch', 'sole', 'polish'], price: 24, raw: 2, ask: 'I need a pair of tall boots for riding.' },
      fancy: { name: 'buckle shoes', colored: 1, steps: ['cut', 'dye', 'stitch', 'sole', 'polish'], price: 36, raw: 1, ask: c => `I want fine <b>${c}</b> shoes with shiny buckles!` },
    },
    steps: {
      cut: { pos: [-4.0, 2.4], place: 'cutting table', verb: 'Cut the leather', title: '🔪 Cut along the chalk line', game: 'steer', help: HELP.steer('knife'),
        cfg: (o, hard, k) => ({ len: 560 + (k.raw ?? 1) * 130, speed: 96 * hard }), waste: ['leather', 'You ruined the leather and had to cut a fresh piece!', 'The cut is a mess, and there is no more leather. These will be ugly shoes!'] },
      dye: { pos: [-1.2, 0.8], place: 'dye tub', verb: 'Dye the leather', title: '🎨 Dip it in the dye', game: 'dip', help: HELP.dip, mats: () => ({ dye: 1, water: 1 }),
        cfg: (o, hard) => ({ color: css(DYES[o.color]), speed: hard, chip: DYES[o.color] }), waste: ['dye', 'Far too dark! You had to mix fresh dye and start again.'] },
      stitch: { pos: [-3, 5.1], place: 'stitching bench', verb: 'Stitch the shoes', title: '🧵 Stitch it together', game: 'seam', help: HELP.seam, mats: o => ({ thread: o.kind === 'boots' ? 2 : 1 }),
        cfg: (o, hard) => ({ n: o.kind === 'repair' ? 4 : o.kind === 'boots' ? 8 : 6, speed: (o.kind === 'repair' ? 66 : 78) * hard }), waste: ['thread', 'The thread got in a tangle!'] },
      sole: { pos: [-0.6, 5.1], place: 'hammer stump', verb: 'Hammer on the soles', title: '🔨 Nail on the sole', game: 'strike', help: HELP.strike('nail'), mats: () => ({ nails: 1 }),
        cfg: (o, hard) => ({ art: 'sole', n: o.kind === 'repair' ? 3 : 5, band: [0.45, 0.8], sweet: [0.57, 0.7], speed: 1.15 * hard, wob: 9, chip: 0xd0d0d0 }), waste: ['nails', 'You bent some nails!'] },
      polish: { pos: [-1.6, 2.6], place: 'polishing table', verb: 'Wax and polish', title: '✨ Wax and polish', game: 'rub', help: HELP.rub, mats: o => o.kind === 'fancy' ? { wax: 1, buckle: 1 } : { wax: 1 },
        cfg: (o, hard, k, col) => ({ color: css(col), time: 8 }), waste: ['wax', 'You smeared the wax all over!'] },
    },
  },

  // ------------------------------------------------------------------ the dressmaker
  dress: {
    name: 'Marieke', title: 'dressmaker', emoji: '👗', icon: '👗', shop: 'dress shop', sign: 'DRESSES',
    blurb: 'Cut, dye and sew aprons, dresses and fine gowns.',
    look: { tunic: 0xb04a6a, legs: 0x3b3024, hair: 0x8a4a1c, skirt: true, hat: 'coif', apron: 0xf4efe2, skin: 0xf3c9a0 },
    box: [-17.2, -4.4, -10.2, 5.6], start: [-14.4, -2.4],
    P: { bed: [-15.3, -3.2], bedAt: [-16.4, -3.2], table: [-12.0, -2.6], door: [-12.4, 5.6], counter: [-11.5, 2.9], shelf: [-11.5, 0.1], rack: [-15.6, 0.1],
      queue: [[-11.5, 4.1], [-12.7, 4.7], [-13.8, 4.7]], dust: [[-15.3, 1.2], [-13.0, 1.6], [-12.6, 3.9], [-15.2, 3.6]], chest: [-13.6, -3.7] },
    path: [[-12.4, 8.4], [-12.4, 5.2]], npc: { pos: [-11.5, 2.1], rot: 0, talk: [-11.5, 2.9] },
    sells: ['leather', 'thread', 'dye', 'cloth'], hello: 'Welcome to my shop! I have fine leather, thread, dye and cloth.',
    stock: { cloth: 4, thread: 6, dye: 2, buckle: 0 }, food: { bread: 3, cheese: 1 },
    show: ['cloth', 'thread', 'dye', 'buckle'], peddler: ['cloth', 'thread', 'dye'], supplies: ['cloth', 'thread', 'dye'],
    chores: [['eat', 'Eat breakfast'], ['sweep', 'Sweep the shop']],
    raw: 'cloth', rackName: 'Cloth shelf', buyHint: 'Order cloth, thread and dye at your supply chest. Bram the blacksmith sells buckles.',
    words: { things: 'clothes', greet: 'Good morrow, Marieke!', put: 'Put the clothes on the shelf', shelfIdle: 'Order shelf. Finished clothes wait here for their owners.',
      finished: 'This is finished. Put it on the shelf.', work: 'Sew clothes for customers', dust: 'Sweep up the threads', sweeping: 'Sweeping…', clean: 'The shop is clean!',
      master: 'The Tailors\' Guild has made you a <b>Master</b>. Even the Lady of the manor wears your gowns!', lost: 'Too many customers went home unhappy, and nobody comes to your shop any more.',
      intro: 'Your dress shop is on the street by the canal, and you live in the room at the back.<br><br>Eat your breakfast, sweep up, then <b>open the shop</b>. Cut, dye and sew clothes for your customers. Order more cloth at your <b>supply chest</b>.' },
    first: 'apron', pool: [['mend', 0, 2], ['apron', 0, 3], ['dress', 45, 2], ['gown', 60, 3]],
    kinds: {
      mend: { name: 'Mending', steps: ['stitch'], price: 5, brought: 'torn shirt to mend', quick: 1, ask: 'I tore my best shirt on a nail. Can you mend it?' },
      apron: { name: 'Linen apron', steps: ['cut', 'stitch'], price: 12, raw: 1, ask: 'I need a strong linen apron.' },
      dress: { name: 'wool dress', colored: 1, steps: ['cut', 'dye', 'stitch', 'press'], price: 26, raw: 2, ask: c => `I would like a warm <b>${c}</b> wool dress.` },
      gown: { name: 'fine gown', colored: 1, steps: ['cut', 'dye', 'stitch', 'press'], price: 40, raw: 3, ask: c => `I am going to the fair! I want a fine <b>${c}</b> gown with a silver clasp.` },
    },
    steps: {
      cut: { pos: [-16.5, 2.0], place: 'cutting table', verb: 'Cut the cloth', title: '✂️ Cut along the chalk line', game: 'steer', help: HELP.steer('shears'),
        cfg: (o, hard, k) => ({ len: 520 + (k.raw ?? 1) * 120, speed: 92 * hard, bg: '#c9c0a8', what: 'cloth', chip: 0xe8e0c8 }), waste: ['cloth', 'You ruined the cloth and had to cut a fresh piece!', 'The cut is a mess, and there is no more cloth. This will look odd!'] },
      dye: { pos: [-14.2, 1.1], place: 'dye tub', verb: 'Dye the cloth', title: '🎨 Dip it in the dye', game: 'dip', help: HELP.dip, mats: () => ({ dye: 1 }),
        cfg: (o, hard) => ({ color: css(DYES[o.color]), speed: hard, base: '#e8e0c8', chip: DYES[o.color] }), waste: ['dye', 'Far too dark! You had to mix fresh dye and start again.'] },
      stitch: { pos: [-15.3, 4.9], place: 'sewing bench', verb: 'Sew it together', title: '🧵 Sew the seams', game: 'seam', help: HELP.seam, mats: o => ({ thread: o.kind === 'gown' ? 2 : 1 }),
        cfg: (o, hard, k, col) => ({ n: o.kind === 'mend' ? 4 : o.kind === 'gown' ? 8 : 6, speed: (o.kind === 'mend' ? 66 : 78) * hard, cloth: css(col) }), waste: ['thread', 'The thread got in a tangle!'] },
      press: { pos: [-13.9, 3.0], place: 'pressing table', verb: 'Press it smooth', title: '✨ Press out the creases', game: 'rub', help: HELP.rub, mats: o => o.kind === 'gown' ? { buckle: 1 } : {},
        cfg: (o, hard, k, col) => ({ color: css(col), time: 8, art: 'cloth', label: 'SMOOTH', win: 'Not one crease left!', ok: 'Nice and smooth.', bad: 'Still rather crumpled…', wild: 'Too wild! You made new creases!' }) },
    },
  },

  // ------------------------------------------------------------------ the blacksmith
  smith: {
    name: 'Bram', title: 'blacksmith', emoji: '⚒️', icon: '⚒️', shop: 'smithy', sign: 'SMITHY',
    blurb: 'Heat iron in the forge and hammer it into nails, tools and swords.',
    look: { tunic: 0x6e5a48, legs: 0x3a3028, hair: 0x2a1a10, apron: 0x3a2a1c, skin: 0xe5b48a },
    // The smithy is a shop with a big workshop behind it. Bram lives in the little house next door.
    box: [25.8, -12, 33.4, 5.6], home: [34.4, -14.2, 39.7, -5.4], start: [37.0, -9.0], startLevel: 1, bedLevel: 1, bedDir: 1, drop: [31.4, -0.6],
    P: { bed: [36.75, -6.9], bedAt: [37.8, -6.7], table: [37.9, -9.4], door: [31.9, 5.2], counter: [28.6, 2.9], shelf: [29.2, 0.1], rack: [26.9, -0.1],
      queue: [[28.6, 4.1], [29.7, 4.5], [30.8, 3.9]], dust: [[28.4, -5.2], [31.0, -9.6], [30.4, -3.4], [28.2, -1.8]], chest: [27.0, -5.7], forge: [29.6, -9.6],
      hearth: [38.3, -12.6], stairs: [35.1, -7.4], stairsTop: [35.1, -13.3] },
    path: [[31.9, 8.4], [31.9, 5.0]], npc: { pos: [29.6, -8.3], rot: 0, talk: [29.6, -7.4], anim: 'hammer' },
    sells: ['nails', 'buckle', 'horseshoe', 'knife', 'sword'], hello: 'Hot iron, strong arms! We make nails, buckles, horseshoes, knives and swords.',
    stock: { iron: 4, coal: 6, leather: 0 }, food: { bread: 3, cheese: 1, cabbage: 2, egg: 2 },
    show: ['iron', 'coal', 'leather'], peddler: ['iron', 'coal'], supplies: ['iron', 'coal'],
    chores: [['eat', 'Eat breakfast at home'], ['fire', 'Light the forge'], ['sweep', 'Sweep up the ash']],
    raw: 'iron', rackName: 'Iron rack', buyHint: 'Order iron and charcoal at your supply chest. Marieke the dressmaker sells leather.',
    words: { things: 'ironwork', greet: 'Good morrow, smith!', put: 'Put it on the shelf', shelfIdle: 'Order shelf. Finished ironwork waits here.',
      finished: 'This is finished. Put it on the shelf.', work: 'Forge iron for customers', dust: 'Sweep up the ash', sweeping: 'Sweeping…', clean: 'The smithy is clean!',
      master: 'The Smiths\' Guild has made you a <b>Master</b>. Knights ride for days to buy your swords!', lost: 'Too many customers went home unhappy, and your forge has gone cold.',
      intro: 'You live in the little house by the market with your wife <b>Anneke</b> and your children <b>Jan</b> and <b>Lotte</b>. Your smithy is next door: a shop at the front, and a big workshop behind it, where <b>Hendrik</b>, <b>Pim</b> and <b>Lijsbet</b> work for you.<br><br>Go downstairs and eat, then walk to the smithy. <b>Light the forge</b>, sweep up the ash and <b>open the shop</b>. Heat the iron, hammer it on the anvil and cool it in the water.' },
    first: 'nails', pool: [['fix', 0, 2], ['nails', 0, 2], ['hshoe', 0, 2], ['spade', 45, 2], ['sword', 60, 3]],
    kinds: {
      fix: { name: 'Kettle repair', steps: ['heat', 'hammer'], price: 6, brought: 'cracked kettle to mend', quick: 1, ask: 'My kettle has a crack. Can you mend it?' },
      nails: { name: 'Bag of nails', steps: ['heat', 'hammer'], price: 9, raw: 1, ask: 'I am building a barn. I need a big bag of nails.' },
      hshoe: { name: 'Set of horseshoes', steps: ['heat', 'hammer', 'quench'], price: 15, raw: 1, ask: 'My horse needs a new set of shoes.' },
      spade: { name: 'Garden spade', steps: ['heat', 'hammer', 'quench', 'grind'], price: 25, raw: 2, ask: 'I need a good sharp spade for my garden.' },
      sword: { name: 'Knight\'s sword', steps: ['heat', 'hammer', 'quench', 'grind'], price: 38, raw: 2, ask: 'I need a fine sword for the tournament, with a leather grip!' },
    },
    steps: {
      heat: { pos: [29.6, -9.6], place: 'forge', verb: 'Heat the iron', title: '🔥 Pump the bellows', game: 'rub', help: HELP.rub, mats: () => ({ coal: 1 }), needsFire: 'Light the forge first.',
        cfg: () => ({ color: '#55585e', time: 8, art: 'fire', label: 'HEAT', win: 'Glowing white hot!', ok: 'Hot enough to work.', bad: 'Still too cold…', wild: 'Too wild! Sparks flew everywhere!', chip: 0xff8a2a }) },
      hammer: { pos: [29.6, -7.4], place: 'anvil', verb: 'Hammer it into shape', title: '🔨 Hammer the hot iron', game: 'strike', help: HELP.strike('spot'),
        cfg: (o, hard, k) => ({ art: 'iron', n: 3 + k.steps.length, band: [0.5, 0.86], sweet: [0.63, 0.77], speed: 1.15 * hard, wob: 9, chip: 0xffc23a }) },
      quench: { pos: [27.5, -7.6], place: 'water tub', verb: 'Cool it in the water', title: '💧 Cool the hot iron', game: 'dip',
        help: 'Hold <kbd>Space</kbd> to dip the hot iron in the water. Let go when it matches the colour on the card. Too long and it goes brittle and black!',
        cfg: (o, hard) => ({ color: '#6d7f93', speed: hard, base: '#ff8a3a', liquid: '#4a86b0', chip: 0xdfe8f0 }) },
      grind: { pos: [32.2, -3.6], place: 'grindstone', verb: 'Sharpen it', title: '⚙️ Sharpen the edge', game: 'steer', help: HELP.steer('blade'), mats: o => o.kind === 'sword' ? { leather: 1 } : {},
        cfg: (o, hard, k) => ({ len: 620, speed: 100 * hard, bg: '#8a8f96', what: 'edge', chip: 0xffe08a }) },
    },
  },

  // ------------------------------------------------------------------ the stable keeper
  stable: {
    name: 'Fenna', title: 'stable keeper', emoji: '🐴', icon: '🐴', shop: 'stable', sign: 'STABLE',
    blurb: 'Feed, brush and shoe the horses of travellers and knights.',
    look: { tunic: 0x5a7a3a, legs: 0x4a3b2a, hair: 0xc98a2b, hat: 'straw', skin: 0xf3c9a0 },
    box: [12, -19.5, 25, -13], home: [12, -19.5, 25, -7.4], start: [22.6, -16.6],
    P: { bed: [23.1, -18.3], bedAt: [24.1, -18.3], table: [22.4, -15.0], door: [12.8, -8.1], counter: [15.4, -10.8], shelf: [16.5, -14.2],
      queue: [[15.4, -9.6], [14.2, -9.0], [13.3, -9.9]], dust: [[13.3, -14.6], [15.5, -14.9], [17.7, -14.6], [19.9, -14.9]], chest: [24.2, -14.0],
      well: [23.6, -9.0], trough: [20.8, -8.2] },
    path: [[10.3, 8.4], [10.3, -9.4], [12.8, -9.4]], npc: { pos: [15.4, -11.6], rot: 0, talk: [15.4, -10.8] },
    sells: ['milk', 'egg', 'hay'], hello: 'Mind your toes near the horses! I have fresh milk and eggs today.',
    stock: { hay: 6, horseshoe: 2, nails: 4 }, food: { bread: 3, milk: 1 },
    show: ['hay', 'horseshoe', 'nails'], peddler: ['hay', 'nails'], supplies: ['hay'],
    chores: [['water', 'Fill the water trough'], ['eat', 'Eat breakfast'], ['sweep', 'Muck out the stable']],
    rackName: '', buyHint: 'Order hay at your supply chest. Bram the blacksmith sells horseshoes and nails.',
    words: { things: 'horse', greet: 'Good morrow, Fenna!', put: 'Lead the horse back to its stall', shelfIdle: 'The stalls. Horses wait here for their owners.',
      finished: 'This horse is ready. Lead it back to its stall.', work: 'Look after the horses', dust: 'Muck out the stall', sweeping: 'Shovelling…', clean: 'The stable is clean!',
      master: 'You are the <b>Master of Horses</b>. The King\'s own riders stop at your stable!', lost: 'Too many riders went away unhappy, and nobody brings their horse any more.',
      intro: 'Your stable is up the lane behind the inn. You sleep in the warm corner of the barn.<br><br><b>Fill the water trough</b> at the well, eat, muck out, then <b>open the stable</b>. Riders bring their horses. Lead each horse around the yard to feed, water, brush and shoe it.' },
    first: 'feed', pool: [['feed', 0, 3], ['groom', 0, 3], ['shoe', 40, 2], ['full', 60, 3]],
    kinds: {
      feed: { name: 'Feed and water', steps: ['feed', 'water'], price: 6, brought: 'horse', quick: 1, ask: 'We have ridden all night. Please feed and water my horse.' },
      groom: { name: 'Brush and braid', steps: ['brush', 'braid'], price: 12, brought: 'horse', quick: 1, ask: 'My horse is all muddy. Can you brush her and braid her mane?' },
      shoe: { name: 'New horseshoes', steps: ['brush', 'shoe'], price: 20, brought: 'horse', ask: 'My horse has lost a shoe. He needs a new set.' },
      full: { name: 'Full care', steps: ['feed', 'water', 'brush', 'shoe', 'braid'], price: 36, brought: 'horse', ask: 'This is a knight\'s horse. Give him the very best care!' },
    },
    steps: {
      feed: { pos: [18.2, -8.3], place: 'manger', verb: 'Feed the horse', busy: [2.2, 'Munching hay…', 'munch'], mats: () => ({ hay: 1 }) },
      water: { pos: [20.8, -8.3], place: 'water trough', verb: 'Let the horse drink', busy: [2.0, 'Drinking…', 'bubble'], mats: () => ({ water: 1 }) },
      brush: { pos: [21.6, -11.4], place: 'grooming post', verb: 'Brush the horse', title: '🐴 Brush the horse', game: 'rub', help: HELP.rub,
        cfg: (o, hard, k, col) => ({ color: css(col), time: 8, art: 'horse', label: 'CLEAN', win: 'A coat like silk!', ok: 'Nice and clean.', bad: 'Still rather muddy…', wild: 'Too rough! The horse stamped its foot!' }) },
      shoe: { pos: [18.8, -11.6], place: 'shoeing block', verb: 'Nail on the horseshoe', title: '🔨 Nail on the horseshoe', game: 'strike', help: HELP.strike('nail'), mats: () => ({ horseshoe: 1, nails: 1 }),
        cfg: (o, hard) => ({ art: 'hoof', n: 6, band: [0.45, 0.8], sweet: [0.57, 0.7], speed: 1.1 * hard, wob: 9, chip: 0xd0d0d0 }), waste: ['nails', 'You bent some nails!'] },
      braid: { pos: [21.6, -11.4], place: 'grooming post', verb: 'Braid the mane', title: '🎀 Braid the mane', game: 'seam',
        help: 'Keep your fingers on the braid with <kbd>W</kbd> <kbd>S</kbd> or the mouse. Press <kbd>Space</kbd> at every knot!',
        cfg: (o, hard) => ({ n: 6, speed: 74 * hard, cloth: '#3a2a1c' }) },
    },
  },

  // ------------------------------------------------------------------ the innkeeper
  inn: {
    name: 'Wouter', title: 'innkeeper', emoji: '🍲', icon: '🍲', shop: 'inn', sign: 'DE ZWAAN', seated: true,
    blurb: 'Run the Swan inn: cook, pour cider and make up beds for travellers.',
    look: { tunic: 0x8a2f2f, legs: 0x2f2a3a, hair: 0x3b2413, apron: 0xf4efe2, hat: 'cap', hatColor: 0x3a3a3a, skin: 0xe5b48a },
    box: [12, -4, 24, 5.6], start: [21.4, -1.4], startLevel: 1,
    P: { bed: [21.9, -2.9], bedAt: [22.9, -2.9], table: [22.6, -2.8], door: [21, 5.6], counter: [21.2, 2.2], shelf: [19.5, 0.4],
      queue: [[21.2, 3.4], [19.9, 4.3], [22.5, 4.4]], dust: [[14.2, 0.6], [16.8, 4.7], [19.6, 2.9], [17.6, -1.0]], chest: [23.2, -1.2], hearth: [16.2, -2.7],
      stairs: [13.0, 2.6], stairsTop: [13.0, -3.2], guestBed: [15.0, 3.4],
      seats: [[15.2, 3.65, Math.PI], [15.2, 1.95, 0], [18.0, 3.65, Math.PI], [18.0, 1.95, 0]] },
    bedLevel: 1,
    path: [[21, 8.4], [21, 5.2]], npc: { pos: [21.2, 1.4], rot: 0, talk: [21.2, 2.2] },
    hello: 'Welcome to the Swan! Sit down, warm your feet. What can I bring you?',
    stock: { cider: 6 }, food: { bread: 4, cheese: 2, cabbage: 3 },
    show: ['cider'], peddler: ['bread', 'cheese', 'cabbage'], supplies: ['cider'],
    chores: [['fire', 'Light the kitchen fire'], ['eat', 'Eat breakfast'], ['sweep', 'Sweep the floor']],
    rackName: '', buyHint: 'Order cider at your cellar chest. Buy bread, cheese and cabbage at the market stalls.',
    words: { things: 'order', greet: 'Good day, innkeeper!', put: 'Put it down on the sideboard', shelfIdle: 'The sideboard. Put a tray down here when your hands are full.',
      finished: 'This is ready. Carry it to your guest!', work: 'Serve your guests', dust: 'Sweep up the crumbs', sweeping: 'Sweeping…', clean: 'The inn is clean!',
      master: 'The Swan is the <b>best inn in the land</b>. Travellers come from far away just to eat your stew!', lost: 'Too many guests went away hungry, and the Swan stands empty.',
      intro: 'You run the Swan, the village inn. Guests eat and drink downstairs, and the bedrooms are upstairs. Your own bed is up there too.<br><br><b>Light the kitchen fire</b>, eat, sweep, then <b>open the inn</b>. Guests order at the bar and sit down. Cook, pour and carry it to their table before they get tired of waiting!' },
    first: 'cider', pool: [['cider', 0, 3], ['bread', 0, 2], ['stew', 0, 2], ['room', 40, 2], ['feast', 50, 3]],
    kinds: {
      cider: { name: 'Mug of apple cider', steps: ['pour'], price: 4, icon: '🍎', ask: 'I am so thirsty! A mug of sweet apple cider, please.' },
      bread: { name: 'Bread and cheese', steps: ['slice'], price: 7, icon: '🧀', ask: 'Just some bread and cheese for me, please.' },
      stew: { name: 'Hot cabbage stew', steps: ['cook'], price: 10, icon: '🍲', ask: 'It is cold out! A bowl of your hot stew, please.' },
      feast: { name: 'Stew, bread and cider', steps: ['cook', 'slice', 'pour'], price: 20, icon: '🍽️', ask: 'I could eat a horse! Bring me stew, bread and a mug of cider.' },
      room: { name: 'Room for the night', steps: ['bed'], price: 14, icon: '🛏️', ask: 'I have walked all day. Do you have a bed for the night?' },
    },
    steps: {
      pour: { pos: [23.2, 0.5], place: 'cider barrel', verb: 'Pour the cider', title: '🍎 Fill the mug', game: 'pour', help: HELP.pour, mats: () => ({ cider: 1 }),
        cfg: (o, hard) => ({ n: 2, speed: hard, chip: 0xe0a92e }), waste: ['cider', 'You spilled cider all over the floor!'] },
      slice: { pos: [19.6, -3.2], place: 'kitchen table', verb: 'Slice the bread and cheese', title: '🔪 Slice the bread', game: 'steer', help: HELP.steer('knife'), mats: () => ({ bread: 1, cheese: 1 }),
        cfg: (o, hard) => ({ len: 420, speed: 90 * hard, bg: '#c98a3a', what: 'bread', chip: 0xe9c46a }) },
      cook: { pos: [16.2, -2.7], place: 'kitchen fire', verb: 'Cook the stew', title: '🍲 Fill the cooking pot', game: 'pot', help: HELP.pot, mats: () => ({ cabbage: 1 }), needsFire: 'Light the kitchen fire first.',
        cfg: (o, hard) => ({ speed: 1.2 * hard, items: ['🥬', '🧅', '🌿'] }) },
      bed: { pos: [18.6, 3.4], level: 1, place: 'guest bed upstairs', verb: 'Make the bed', title: '🛏️ Smooth the sheets', game: 'rub', help: HELP.rub,
        cfg: () => ({ color: '#e8e0c8', time: 8, art: 'cloth', label: 'SMOOTH', win: 'A bed fit for a king!', ok: 'A tidy bed.', bad: 'Still rather lumpy…', wild: 'Too wild! The sheets flew off!' }) },
    },
  },
};
export const JOB_KEYS = Object.keys(JOBS);
// Older code and the house builder know the cobbler's places as P and HOUSE.
export const P = { ...JOBS.cobbler.P, start: JOBS.cobbler.start, ...Object.fromEntries(Object.entries(JOBS.cobbler.steps).map(([k, s]) => [k, s.pos])) };
export const HOUSE = { x1: -5, x2: 5, z1: -8, z2: 6 };
