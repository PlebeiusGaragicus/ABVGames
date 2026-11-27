// Everybody who lives in Lindendijk. Each villager has a name, a job, a temper and a day full of chores,
// and each one babbles, waves, jumps or grumbles depending on how they feel about you.
// This file also looks after everybody else you can bump into (shopkeepers, customers, pets).
import { THREE, box, cyl, put, mat, makePerson, animPerson, clamp, rand, pick, wrapAngle, LOOKS, noise, sfx } from './common.js';
import { groundY, CANAL, C } from './kit.js';
import { ACTORS, addActor, dropActor } from './actors.js';
import { speak, hear, mayTalk, tune, animalSound } from './voice.js';
import { NODES, SPOT, route } from './nav.js';
import { animal, trot } from './town.js';

const { WOOD, DARK, IRON } = C;

// ---------- tempers ----------
// hello: how they greet you.  bump: what they do when you walk into them.  tease: when you pull a silly face.
export const MOODS = {
  cheery: { word: 'cheerful', hello: 'heyyooo', bump: 'ooyooyaa', tease: 'laugh' },
  jolly: { word: 'jolly', hello: 'hoho', bump: 'hoho', tease: 'hoho' },
  silly: { word: 'silly', hello: 'hoi', bump: 'laugh', tease: 'laugh' },
  cheeky: { word: 'cheeky', hello: 'hoi', bump: 'ooyooyaa', tease: 'laugh' },
  kind: { word: 'kind', hello: 'herro', bump: 'oop', tease: 'laugh' },
  chatty: { word: 'chatty', hello: 'herro', bump: 'ooyooyaa', tease: 'laugh' },
  shy: { word: 'shy', hello: 'herro', bump: 'eek', tease: 'eek' },
  dreamy: { word: 'dreamy', hello: 'hmm', bump: 'ooyooyaa', tease: 'hmm' },
  sleepy: { word: 'sleepy', hello: 'yawn', bump: 'ooyooyaa', tease: 'hmm' },
  proud: { word: 'proud', hello: 'herro', bump: 'grr', tease: 'hmpf' },
  stern: { word: 'stern', hello: 'herro', bump: 'grr', tease: 'hmpf' },
  grumpy: { word: 'grumpy', hello: 'hmpf', bump: 'grr', tease: 'grr' },
};
// What the body does with each sound, and the little picture in the speech bubble.
const EMO = {
  herro: ['wave', '👋', 1.5], heyyooo: ['wave', '😄', 1.7], hoi: ['wave', '👋', 1.4], hoho: ['laugh', '😄', 1.5], laugh: ['laugh', '😆', 1.4],
  grr: ['angry', '💢', 2.0], hmpf: ['angry', '😤', 1.1], ooyooyaa: ['jump', '❗', 1.4], eek: ['jump', '❗', 1.0], oop: ['jump', '😮', 0.8],
  yay: ['cheer', '❤️', 1.7], thanks: ['cheer', '😊', 1.3], aww: ['sad', '💧', 1.4], hmm: ['think', '❓', 1.2], yawn: ['yawn', '💤', 1.6], snore: ['none', '💤', 1.6],
  chat: ['talk', '', 1.7], psst: ['talk', '', 0.8],
};

// ---------- the villagers ----------
// day: [hour, where, doing]. `where` is a spot from nav.js, or a list of spots to go round. 'home' means indoors.
// we: what they do at the weekend instead (everybody else goes to the market).
const MARKET = ['sG', 'sB', 'sF', 'sT', 'sK', 'sA', 'well', 'jug2'];
const FOLKS = [
  { id: 'wiebe', name: 'Wiebe', role: 'the shepherd', mood: 'sleepy', pitch: 118, rate: 0.8, home: 'whome', gift: 'cheese', prop: 'crook', always: 1, sp: 1.8,
    look: { tunic: 0x7a6a4a, legs: 0x4a3b2a, hair: 0x9a9a92, hat: 'straw' },
    day: [[6.6, 'si', 'lean'], [7.6, ['sh1', 'sh2', 'si'], 'lean'], [12, 'nap', 'nap'], [14.2, ['sh2', 'sh1', 'si'], 'lean'], [19.2, 'home']],
    says: ['I count my sheep all day. One… two… three… zzz… oh! Where was I?', 'Bas the dog does all the running. I do all the napping.', 'The black sheep is called Roetje. She is the cleverest one of the lot.'] },
  { id: 'neeltje', name: 'Neeltje', role: 'the milkmaid', mood: 'cheery', pitch: 285, rate: 1.1, home: 'f2d', gift: 'milk', prop: 'yoke', always: 1,
    look: { tunic: 0x2f7d6b, legs: 0x33281e, hair: 0xd9a441, skirt: true, hat: 'coif', apron: 0xf4efe2, skin: 0xf3c9a0 },
    day: [[6.5, ['mk1', 'mk2'], 'milk'], [9.6, 'churn', 'churn'], [12, ['ci', 'mk1'], 'milk'], [14.5, 'churn', 'churn'], [16.5, ['mk2', 'mk1'], 'milk'], [19, 'home']],
    says: ['Good morning, good morning! The cows gave four full pails today!', 'I sing to the cows while I milk them. They like the happy songs best.', 'Butter takes a thousand bumps of the churn. I counted!'] },
  { id: 'teun', name: 'Teun', role: 'the farmer', mood: 'proud', pitch: 132, rate: 0.95, home: 'fd', gift: 'cabbage', prop: 'fork', always: 1,
    look: { tunic: 0x7d8f3c, legs: 0x4a3b2a, hair: 0x3b2413, hat: 'straw' },
    day: [[6.4, 'pgn', 'feed'], [7.6, 'apples', 'pick'], [10, ['ri', 'rd2'], 'lean'], [12.3, 'pgn', 'feed'], [13.4, 'apples', 'pick'], [16, 'ri', 'lean'], [17.6, 'pgn', 'feed'], [19, 'home']],
    says: ['Best pigs in all of Holland, these are. Look at them! Just look!', 'My apples win the prize at the fair every single year.', 'A farmer is up before the sun. The sun is a lazybones.'] },
  { id: 'trui', name: 'Trui', role: 'the farmer\'s wife', mood: 'kind', pitch: 240, rate: 1.0, home: 'fd', gift: 'egg', prop: 'basket',
    look: { tunic: 0x8a4a3a, legs: 0x3b3024, hair: 0x8a6a4a, skirt: true, hat: 'coif', apron: 0xe8e0c8, skin: 0xf3c9a0 },
    day: [[6.5, 'hens', 'feed'], [8, 'fd', 'sweep'], [10.5, 'hens', 'feed'], [12.5, 'fd', 'idle'], [14, 'hens', 'feed'], [16, 'fd', 'sweep'], [18.8, 'home']],
    says: ['Oh, you look thin, dear! Are you eating enough?', 'Chook chook chook! My hens come running when I call.', 'Teun talks to his pigs more than he talks to me. I do not mind. The pigs listen better.'] },
  { id: 'jelle', name: 'Jelle', role: 'the cowherd boy', mood: 'dreamy', pitch: 330, rate: 0.9, home: 'fd', gift: 'apple', prop: 'stick', s: 0.72, always: 1,
    look: { tunic: 0xb9862f, legs: 0x4a3b2a, hair: 0xd9a441 },
    day: [[7, ['ri', 'rd2'], 'lean'], [10.5, 'flute', 'flute'], [13, ['rd2', 'ri'], 'lean'], [15.5, 'flute', 'flute'], [18.4, 'home']],
    says: ['That cloud looks like a ship. That one looks like a cheese. Hmm, now I am hungry.', 'I made this flute out of a willow twig. The cows like the slow tunes.', 'One day I will sail all the way to the end of the sea.'] },
  { id: 'gerrit', name: 'Gerrit', role: 'the miller', mood: 'jolly', pitch: 108, rate: 0.95, home: 'ml', gift: 'bread', prop: 'sack',
    look: { tunic: 0xe8e0c8, legs: 0x6e5a48, hair: 0x5a2f18, hat: 'cap', hatColor: 0xe8e0c8, apron: 0xf4efe2, skin: 0xe5b48a },
    day: [[6.7, 'ml', 'idle'], [7.8, ['cb1', 'cb2'], 'hoe'], [11, 'ml', 'idle'], [13, ['cb2', 'cb1'], 'hoe'], [16.5, 'ml', 'idle'], [19, 'home']],
    says: ['Ho ho! When the wind blows, my mill sings and the flour flies!', 'I am white with flour from my hat to my boots. My wife says I look like a ghost.', 'Cabbages and windmills. What more could a man want?'] },
  { id: 'lambert', name: 'Lambert', role: 'the woodcutter', mood: 'shy', pitch: 112, rate: 0.85, home: 'lhome', gift: 'apple', prop: 'axe', sp: 2.0,
    look: { tunic: 0x5a4a36, legs: 0x3a3028, hair: 0x6b3f1c, hat: 'hood', hatColor: 0x4a5a3a },
    day: [[6.8, 'chop', 'chop'], [11.5, 'fire', 'nap'], [13, 'chop', 'chop'], [17.5, 'fire', 'idle'], [19.5, 'home']],
    we: [[8, 'chop', 'chop'], [10.5, 'fire', 'idle'], [13, 'chop', 'chop'], [18.5, 'home']],
    says: ['Oh! Um. Hello. I… do not get many visitors out here.', 'The trees do not mind if you are quiet. I like that about trees.', 'Every log I split keeps somebody warm. That is a good thought.'] },
  { id: 'wolter', name: 'Old Wolter', role: 'the fence mender', mood: 'grumpy', pitch: 98, rate: 0.85, home: 'm3', gift: 'cheese', prop: 'hammer', sp: 1.9, always: 1,
    look: { tunic: 0x6e5a48, legs: 0x3a3028, hair: 0xbdbdb5, hat: 'cap', hatColor: 0x5a4632 },
    day: [[6.8, ['gS', 'gW', 'gN'], 'hammer', [28, 45]], [19.5, 'home']],
    says: ['Hmpf. This fence goes all the way round. I mend it so nobody wanders off and gets lost.', 'Beyond the fence? Amsterdam. The sea. Dragons, for all I know. Stay here.', 'Forty years I have walked this fence. I know every post by name.'] },
  { id: 'thijs', name: 'Thijs', role: 'the stable boy', mood: 'cheeky', pitch: 300, rate: 1.2, home: 'thome', gift: 'apple', prop: 'fork', s: 0.8, always: 1, sp: 2.6,
    look: { tunic: 0x9a5a3a, legs: 0x4a3b2a, hair: 0x8a4a1c, hat: 'cap', hatColor: 0x5a7a3a },
    day: [[6.6, 'hayp', 'idle'], [7.2, ['pi', 'pd2'], 'feed'], [9.5, 'sy', 'sweep'], [11.5, ['pd2', 'pi'], 'brush'], [13.5, ['hf2', 'hf1'], 'scythe'], [16.5, ['pi', 'pd2'], 'feed'], [18.8, 'home']],
    says: ['I can ride every horse in the paddock! Well. Nearly every horse.', 'The grey one bit my hat yesterday. I think that means she likes me.', 'One day I will be a knight with a horse of my own.'] },
  { id: 'hilde', name: 'Hilde', role: 'the herb woman', mood: 'kind', pitch: 225, rate: 0.95, home: 'hd', gift: 'cabbage', prop: 'basket',
    look: { tunic: 0x4a7a4a, legs: 0x3b3024, hair: 0x9a9a92, skirt: true, hat: 'hood', hatColor: 0x3a5a3a, skin: 0xf3c9a0 },
    day: [[6.8, ['gd3', 'gd2', 'gd1'], 'pick'], [10.5, ['sG', 'sF'], 'idle'], [12.5, ['gd2', 'gd1', 'gd3'], 'hoe'], [17.5, 'home']],
    says: ['Mint for a sore tummy, sage for a sore throat. The garden has a cure for nearly everything.', 'A scarecrow is no use at all. The crows sit on his hat!', 'Take your time, dear. Plants never hurry, and look how well they do.'] },
  { id: 'maartje', name: 'Maartje', role: 'the beekeeper', mood: 'dreamy', pitch: 250, rate: 0.85, home: 'md', gift: 'honey', prop: 'basket',
    look: { tunic: 0xe0a92e, legs: 0x3b3024, hair: 0x5a2f18, skirt: true, hat: 'veil', hatColor: 0xf4efe2, skin: 0xf3c9a0 },
    day: [[7.4, ['hv2', 'hv1'], 'pick'], [11, 'or1', 'pick'], [13, ['hv1', 'hv2'], 'pick'], [15.5, ['or2', 'or1'], 'pick'], [17.8, 'home']],
    says: ['Shh… listen. The bees are humming their working song.', 'If you are gentle with the bees, the bees are gentle with you.', 'Every flower in that meadow knows me by now.'] },
  { id: 'geertrui', name: 'Geertrui', role: 'the goodwife', mood: 'grumpy', pitch: 205, rate: 1.05, home: 'dG', gift: 'bread', prop: 'broom',
    look: LOOKS[4],
    day: [[6.8, 'sweep', 'sweep'], [10, ['sG', 'sK'], 'idle'], [11.6, 'sweep', 'sweep'], [14.5, 'well', 'idle'], [15.6, 'sweep', 'sweep'], [19, 'home']],
    says: ['Mind my clean step! I only just swept it.', 'Muddy boots, muddy boots, everywhere I look there are muddy boots!', 'In my day children walked. They did not run about like wild geese.'] },
  { id: 'saar', name: 'Saar', role: 'the washerwoman', mood: 'chatty', pitch: 262, rate: 1.25, home: 'f7', gift: 'ribbon',
    look: LOOKS[6],
    day: [[7.4, 'wash', 'wash'], [11.5, ['well', 'sK'], 'idle'], [13, 'wash', 'wash'], [17, 'home']],
    says: ['Did you hear? The miller fell in his own flour bin! He came out white as a goose.', 'I know everybody\'s business. It all comes out in the wash!', 'Scrub, rinse, wring, scrub, rinse, wring. And talk, of course. Always talk.'] },
  { id: 'jacob', name: 'Old Jacob', role: 'the fisherman', mood: 'dreamy', pitch: 104, rate: 0.75, home: 'f0', gift: 'bread', prop: 'rod', sp: 1.7,
    look: { tunic: 0x5a6a4a, legs: 0x3a3028, hair: 0x888888, hat: 'straw' },
    day: [[6.6, 'fish', 'fish'], [12, 'bn', 'idle'], [13, 'fish', 'fish'], [18.6, 'home']],
    we: [[7, 'fish', 'fish'], [18.6, 'home']],
    says: ['Shh. The big one is down there. I have been waiting for him since spring.', 'A fisherman needs two things: a rod, and all the time in the world.', 'Mies the cat gets the little fish. I get the stories.'] },
  { id: 'bartel', name: 'Bartel', role: 'the old sailor', mood: 'proud', pitch: 115, rate: 0.95, home: 'f6', gift: 'apple', prop: 'mug',
    look: LOOKS[5],
    day: [[8, 'ws', 'idle'], [10, 'b1', 'sit'], [21.4, 'home']],
    we: [[9.5, MARKET, 'idle'], [12.5, 'b1', 'sit'], [21.4, 'home']],
    says: ['When I sailed to the Indies, the waves were as tall as that church tower!', 'I once caught a fish so big, it pulled the ship along for three days.', 'A sea serpent winked at me once. Kees does not believe me, but it is true.'] },
  { id: 'kees', name: 'Kees', role: 'the cooper', mood: 'jolly', pitch: 125, rate: 1.0, home: 'f5', gift: 'bread', prop: 'mug',
    look: LOOKS[1],
    day: [[7.4, 'bh', 'hammer'], [10.2, 'b2', 'sit'], [21.4, 'home']],
    we: [[9.5, MARKET, 'idle'], [12.7, 'b2', 'sit'], [21.4, 'home']],
    says: ['I make the barrels and Wouter fills them with cider. Then I empty them again. Ho ho!', 'Do not believe a word Bartel says. Sea serpent indeed!', 'A good barrel never leaks. A good friend never does either.'] },
  { id: 'harmen', name: 'Harmen', role: 'the night watchman', mood: 'stern', pitch: 122, rate: 0.9, home: 'dH', gift: 'cheese', prop: 'lantern', sp: 1.5, always: 1,
    look: { tunic: 0x2f3e6b, legs: 0x2a2a2a, hair: 0x3b2413, hat: 'cap', hatColor: 0x2a2a2a },
    day: [[6.4, 'home'], [20.3, ['s0', 's2', 's4', 's6', 's4', 's2'], 'idle', [5, 9]]],
    says: ['Ten o\'clock and all is well! …Is it ten o\'clock? It is always ten o\'clock somewhere.', 'Halt! Who goes… oh, it is you. Carry on, carry on.', 'I keep the whole village safe while it sleeps. Mostly from cats.'] },
  { id: 'boudewijn', name: 'Boudewijn', role: 'the bell ringer', mood: 'dreamy', pitch: 140, rate: 0.9, home: 'church', gift: 'honey', prop: 'broom', sp: 1.9,
    look: { tunic: 0x3a3632, legs: 0x2a2a2a, hair: 0xbdbdb5, hat: 'cap', hatColor: 0x3a3632, skin: 0xf3c9a0 },
    day: [[6.6, 'church', 'ring'], [7.2, 'church', 'sweep'], [9.5, ['well', 'sB', 'ms'], 'feed'], [11.8, 'church', 'ring'], [12.6, 'bn', 'idle'], [14, 'church', 'sweep'], [17.8, 'church', 'ring'], [19, 'home']],
    says: ['Was it eleven bongs or twelve? I always lose count around seven.', 'I ring the bell so everybody knows what time it is. Nobody tells ME what time it is.', 'The pigeons in the tower are very good listeners.'] },
  { id: 'odilia', name: 'Lady Odilia', role: 'the fine lady', mood: 'proud', pitch: 300, rate: 0.9, home: 'od', gift: 'flowers', prop: 'parasol', sp: 1.7,
    look: { tunic: 0x7a3a8a, legs: 0x2a2a2a, hair: 0x2a1a10, skirt: true, hat: 'tall', hatColor: 0x7a3a8a, skin: 0xf3c9a0 },
    day: [[9.6, ['sF', 'sT', 'well', 'dD', 's3'], 'idle'], [13, 'home'], [15, ['dD', 'jug2', 'sF'], 'idle'], [18, 'home']],
    says: ['One does not run in the street. One glides.', 'This hat came all the way from Antwerp. Do try not to breathe on it.', 'I suppose your little village is rather sweet. In a muddy sort of way.'] },
  { id: 'joris', name: 'Joris', role: 'the juggler', mood: 'silly', pitch: 215, rate: 1.3, home: 'dI', gift: 'toy', prop: 'balls',
    look: { tunic: 0xd0342c, legs: 0x2f5fa8, hair: 0x2a1a10, hat: 'cap', hatColor: 0xf2c94c },
    day: [[9, 'jug1', 'juggle'], [11.6, 'jug2', 'juggle'], [13.4, 'bn', 'idle'], [14.6, 'jug3', 'juggle'], [17, 'jug1', 'juggle'], [19.6, 'home']],
    we: [[9, 'jug2', 'juggle'], [19, 'home']],
    says: ['Three balls is easy! Four is hard! Five is… ow. Five is ow.', 'I can juggle eggs too. But only once per egg.', 'Why did the chicken cross the canal? It did not. Chickens cannot swim!'] },
  { id: 'griet', name: 'Griet', role: 'the baker\'s girl', mood: 'cheery', pitch: 310, rate: 1.15, home: 'gd', gift: 'bread', prop: 'basket', s: 0.86, sp: 2.5,
    look: { tunic: 0xc98a2b, legs: 0x4a3b2a, hair: 0xb9862f, skirt: true, hat: 'coif', apron: 0xfff3d0, skin: 0xf3c9a0 },
    day: [[6.8, 'sK', 'idle'], [7.4, ['dI', 'dC', 'dD', 'dS', 'sK'], 'idle', [7, 12]], [11.5, 'sK', 'idle'], [13, ['dS', 'dI', 'dC', 'sK'], 'idle', [7, 12]], [17, 'home']],
    we: [[7, 'sK', 'idle'], [17.5, 'home']],
    says: ['Fresh bread! Still warm! I have to run before it gets cold!', 'I know which house likes the crusty loaves and which likes the soft ones.', 'Papa says I eat more buns than I deliver. That is nearly not true.'] },
  { id: 'coen', name: 'Coen', role: 'the water carrier', mood: 'cheeky', pitch: 290, rate: 1.2, home: 'cd', gift: 'apple', prop: 'yoke', s: 0.84, sp: 2.4,
    look: { tunic: 0x3f6aa8, legs: 0x3b3024, hair: 0x2a1a10, hat: 'cap', hatColor: 0x8a2f2f },
    day: [[7, ['well', 'dI', 'well', 'dS', 'well', 'dD'], 'idle', [7, 11]], [12, 'home'], [13.2, ['well', 'dI', 'well', 'dC'], 'idle', [7, 11]], [17.5, 'home']],
    says: ['Two pails there, two pails back. I bet I have walked to the moon by now!', 'I only spilled a little bit. On purpose. On Geertrui\'s clean step.', 'Race you to the well! Ready, steady… I already started!'] },
  { id: 'bet', name: 'Aunt Bet', role: 'the gossip', mood: 'chatty', pitch: 245, rate: 1.35, home: 'f8', gift: 'ribbon', prop: 'basket',
    look: LOOKS[2],
    day: [[9, ['gossip', 'ws', 'bn', 'well', 'sG', 'dD'], 'chat', [16, 26]], [18.2, 'home']],
    says: ['Have you heard? No? Then sit down, because you will not believe it!', 'I am not one to gossip, but… well. Let me tell you.', 'Geertrui swept her step SIX times yesterday. Six! I counted.'] },
  { id: 'aagje', name: 'Aagje', role: 'the goose girl', mood: 'silly', pitch: 380, rate: 1.2, home: 'f1', gift: 'apple', prop: 'stick', s: 0.66, sp: 2.6,
    look: { tunic: 0xf4efe2, legs: 0x4a3b2a, hair: 0xd9a441, skirt: true, apron: 0x3f6aa8, skin: 0xf3c9a0 },
    day: [[7.4, 'geese', 'herd'], [12, 'home'], [13.4, 'geese', 'herd'], [18, 'home']], we: [[8, 'geese', 'herd'], [18, 'home']],
    says: ['Honk honk! I speak goose. That means "good day".', 'The big goose is the boss. I am only the second boss.', 'Geese never walk in a line unless you tell them a hundred times.'] },
  { id: 'floor', name: 'Floor', role: 'a village girl', mood: 'silly', pitch: 400, rate: 1.3, home: 'f2', gift: 'apple', s: 0.62, sp: 3,
    look: LOOKS[3],
    day: [[8.4, 'play', 'play'], [12, 'home'], [13.4, 'play', 'play'], [17.6, 'home']], we: [[9, 'play', 'play'], [17.6, 'home']],
    says: ['You cannot catch me! Nobody can catch me!', 'Vlek is the fastest dog in the whole wide world.', 'When I grow up I am going to be a knight AND a baker.'] },
  { id: 'sijmen', name: 'Sijmen', role: 'a village boy', mood: 'cheeky', pitch: 370, rate: 1.3, home: 'f4', gift: 'apple', s: 0.6, sp: 3,
    look: { tunic: 0xc98a2b, legs: 0x4a3b2a, hair: 0xd9a441 },
    day: [[8.4, 'play', 'play'], [12, 'home'], [13.4, 'play', 'play'], [17.6, 'home']], we: [[9, 'play', 'play'], [17.6, 'home']],
    says: ['I am the Black Knight! Floor is the dragon! Vlek is… also the dragon.', 'I lost a tooth! Look! Loooook!', 'We are not allowed near the canal. So we run REALLY close to it instead.'] },
];
// People you already knew, who now have a voice and a temper as well.
export const VOICES = {
  cobbler: { name: 'Joost', mood: 'cheery', pitch: 150 }, dress: { name: 'Marieke', mood: 'kind', pitch: 255 }, smith: { name: 'Bram', mood: 'stern', pitch: 100, rate: 0.9 },
  stable: { name: 'Fenna', mood: 'cheery', pitch: 270, rate: 1.1 }, inn: { name: 'Wouter', mood: 'jolly', pitch: 112 },
  hendrik: { mood: 'kind', pitch: 135 }, pim: { mood: 'cheeky', pitch: 310, rate: 1.2 }, lijsbet: { mood: 'chatty', pitch: 250, rate: 1.15 }, wife: { mood: 'kind', pitch: 235 },
  jan: { mood: 'cheeky', pitch: 380, rate: 1.3 }, lotte: { mood: 'silly', pitch: 440, rate: 1.3 }, healer: { name: 'Old Mother Trijn', mood: 'kind', pitch: 190, rate: 0.85 },
  herald: { name: 'Herald Gijs', mood: 'proud', pitch: 160 },
  grocer: { name: 'Fop', mood: 'jolly', pitch: 125 }, bee: { name: 'Ymke', mood: 'kind', pitch: 240 }, flowers: { name: 'Roos', mood: 'cheery', pitch: 275 }, gifts: { name: 'Tobias', mood: 'silly', pitch: 170 },
  baker: { name: 'Baker Arent', mood: 'jolly', pitch: 120 }, farmer: { name: 'Sjoerd', mood: 'grumpy', pitch: 110 }, peddler: { name: 'Pelle', mood: 'cheeky', pitch: 180 },
};
const CUSTOMER = [['proud', 125], ['jolly', 130], ['kind', 250], ['proud', 290], ['grumpy', 190], ['cheery', 120], ['cheery', 280], ['stern', 110]];      // one for each look
export const customerVoice = look => ({ mood: CUSTOMER[look % CUSTOMER.length][0], pitch: CUSTOMER[look % CUSTOMER.length][1] });

// 'geese' and 'play' are things to follow, not places to stand. This is the spot in the street where you join in.
const ANCHOR = { geese: 's3', play: 's1' };

// ---------- emotions that any blocky person can show ----------
// Sets the arms and legs for one feeling, and says how far the body should hop, lean and rock.
function emotePose(g, anim, t, dur) {
  const u = g.userData, k = Math.min(1, t / 0.15) * Math.min(1, (dur - t) / 0.2), out = { dy: 0, rx: 0, rz: 0 };
  u.armL.rotation.z = u.armR.rotation.z = 0;
  if (anim === 'wave') { u.armR.rotation.x = -2.75 * k; u.armR.rotation.z = Math.sin(t * 13) * 0.45 * k; out.dy = Math.abs(Math.sin(t * 6.5)) * 0.06 * k; }
  else if (anim === 'jump') {
    const j = Math.sin(Math.min(1, t / 0.42) * Math.PI); out.dy = j * 0.45; out.rx = -0.16 * k;
    u.armL.rotation.x = u.armR.rotation.x = -2.9 * k; u.armL.rotation.z = -0.35 * k; u.armR.rotation.z = 0.35 * k; u.legL.rotation.x = -0.5 * j; u.legR.rotation.x = 0.3 * j;
  } else if (anim === 'angry') {
    const sh = Math.sin(t * 30); out.rx = 0.2 * k; out.rz = Math.sin(t * 36) * 0.07 * k; out.dy = Math.max(0, Math.sin(t * 13)) * 0.05 * k;
    u.armL.rotation.x = (-1.3 + sh * 0.3) * k; u.armR.rotation.x = (-1.3 - sh * 0.3) * k; u.armL.rotation.z = -0.3 * k; u.armR.rotation.z = 0.3 * k;
    u.legL.rotation.x = Math.max(0, Math.sin(t * 13)) * -0.7 * k; u.legR.rotation.x = Math.max(0, -Math.sin(t * 13)) * -0.7 * k;
  } else if (anim === 'laugh') { out.dy = Math.abs(Math.sin(t * 15)) * 0.07 * k; out.rx = (-0.14 + Math.sin(t * 15) * 0.06) * k; u.armL.rotation.x = u.armR.rotation.x = -0.95 * k; u.armL.rotation.z = 0.5 * k; u.armR.rotation.z = -0.5 * k; }
  else if (anim === 'cheer') { out.dy = Math.abs(Math.sin(t * 9)) * 0.3 * k; u.armL.rotation.x = u.armR.rotation.x = -2.9 * k; u.armL.rotation.z = -0.4 * k - Math.sin(t * 9) * 0.2; u.armR.rotation.z = 0.4 * k + Math.sin(t * 9) * 0.2; }
  else if (anim === 'sad') { out.rx = 0.26 * k; u.armL.rotation.x = u.armR.rotation.x = 0.1 * k; }
  else if (anim === 'think') { u.armR.rotation.x = -2.2 * k; u.armR.rotation.z = -0.5 * k; out.rz = 0.08 * k; }
  else if (anim === 'yawn') { u.armL.rotation.x = u.armR.rotation.x = -2.9 * k; u.armL.rotation.z = -0.7 * k; u.armR.rotation.z = 0.7 * k; out.rx = -0.22 * k; }
  else if (anim === 'talk') { u.armR.rotation.x = (-0.9 + Math.sin(t * 7) * 0.4) * k; u.armL.rotation.x = (-0.5 + Math.sin(t * 5 + 1) * 0.3) * k; }
  return out;
}

// ---------- things to carry ----------
function giveProp(g, prop) {
  const u = g.userData, tool = (head) => { const t = new THREE.Group(); put(t, box(0.04, 1.5, 0.04, WOOD), 0, -0.5, 0.25); head(t); u.armR.add(t); return t; };
  if (prop === 'broom') tool(t => put(t, box(0.3, 0.26, 0.1, 0xc9a56a), 0, -1.3, 0.25));
  if (prop === 'fork') tool(t => { put(t, box(0.3, 0.04, 0.04, IRON), 0, -1.25, 0.25); for (const s of [-0.13, 0, 0.13]) put(t, box(0.03, 0.26, 0.03, IRON), s, -1.38, 0.25); });
  if (prop === 'hoe') tool(t => put(t, box(0.22, 0.05, 0.16, IRON), 0, -1.25, 0.32));
  if (prop === 'stick') { const t = new THREE.Group(); put(t, box(0.04, 1.3, 0.04, WOOD), 0, -0.3, 0.2); u.armR.add(t); }
  if (prop === 'crook') { const t = new THREE.Group(); put(t, box(0.05, 2.0, 0.05, WOOD), 0, -0.1, 0.2); put(t, box(0.05, 0.05, 0.28, WOOD), 0, 0.9, 0.32); put(t, box(0.05, 0.2, 0.05, WOOD), 0, 0.8, 0.45); u.armR.add(t); }
  if (prop === 'axe') { const t = new THREE.Group(); put(t, box(0.05, 0.05, 0.85, WOOD), 0, -0.6, 0.4); put(t, box(0.06, 0.26, 0.2, IRON), 0, -0.56, 0.78); u.armR.add(t); }
  if (prop === 'hammer') { const t = new THREE.Group(); put(t, box(0.05, 0.05, 0.42, WOOD), 0, -0.6, 0.2); put(t, box(0.14, 0.12, 0.16, IRON), 0, -0.6, 0.42); u.armR.add(t); }
  if (prop === 'mug') put(u.armR, cyl(0.07, 0.14, 0xb8bcc2, 7), 0, -0.6, 0.12);
  if (prop === 'basket') { put(g, box(0.36, 0.22, 0.28, 0xc9a56a), 0.47, 0.72, 0.1); put(g, box(0.3, 0.1, 0.22, pick([0xd0342c, 0x6fbf4a, 0xe9c46a, 0xf4efe2])), 0.47, 0.86, 0.1); }
  if (prop === 'yoke') { put(g, box(1.5, 0.07, 0.12, WOOD), 0, 1.42, 0); for (const s of [-1, 1]) { put(g, box(0.02, 0.6, 0.02, 0xd9c9a0), s * 0.7, 1.1, 0); put(g, cyl(0.16, 0.26, WOOD, 8, 0.19), s * 0.7, 0.7, 0); } }
  if (prop === 'sack') put(g, box(0.4, 0.5, 0.34, 0xd9c9a0), 0.12, 1.5, -0.26).rotation.z = 0.3;
  if (prop === 'lantern') { put(g, box(0.05, 2.2, 0.05, DARK), 0.45, 1.1, 0.3); put(g, box(0.2, 0.26, 0.2, new THREE.MeshBasicMaterial({ color: 0xffd98a })), 0.45, 2.2, 0.3); }
  if (prop === 'parasol') { put(g, box(0.04, 1.5, 0.04, DARK), 0.36, 1.75, 0.16); const top = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.3, 8), mat(0xf08ab0)); top.castShadow = true; put(g, top, 0.36, 2.6, 0.16); }
  if (prop === 'rod') { const rod = new THREE.Group(); put(rod, box(0.03, 0.03, 3.0, WOOD), 0, 0, 1.5); put(rod, box(0.01, 1.7, 0.01, 0xf4efe2), 0, -0.85, 3.0); rod.position.set(0.2, 1.0, 0.3); rod.rotation.x = -0.45; rod.visible = false; g.add(rod); u.rod = rod; }
  if (prop === 'balls') u.balls = [0xf2c94c, 0x3f7d3a, 0xf4efe2].map(c => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mat(c)); m.visible = false; g.add(m); return m; });
}

// ---------- the shared machinery ----------
const P = { list: [], adopted: [], bubbles: [], t: 0, px: 1e6, pz: 1e6, me: null, hour: 9, store: () => ({}), collide: null, fx: null, quiet: false };
export const people = P;
// A speech bubble over somebody's head (or just floating at a place).
function bubble(owner, text, secs = 1.8) {
  let b = owner.bub;
  if (!b) { b = owner.bub = { el: document.createElement('div'), owner }; b.el.className = 'talk'; document.getElementById('bubbles').append(b.el); P.bubbles.push(b); }
  b.el.textContent = text; b.until = P.t + secs; b.el.style.animation = 'none'; void b.el.offsetWidth; b.el.style.animation = '';
}
function dropBubble(owner) { const b = owner.bub; if (!b) return; b.el.remove(); P.bubbles.splice(P.bubbles.indexOf(b), 1); owner.bub = null; }
// Make somebody show a feeling: the sound, the body and the speech bubble, all at once.
// `a` needs { g, voice, x, z }. Sounds get quieter the farther away you stand.
export function emote(a, word, o = {}) {
  const [anim, icon, dur] = EMO[word] ?? EMO.herro, d = Math.hypot(a.x - P.px, a.z - P.pz), vol = P.me ? hear(d, o.far ?? 26) * (o.vol ?? 0.34) : 0;
  let text = '';
  text = speak(word, a.voice, o.force ? Math.max(vol, 0.3) : vol > 0.004 ? vol : 0).text;
  if (anim !== 'none') a.em = { anim, t: 0, dur: o.dur ?? dur };
  if (d < 40 || o.force) bubble(a, (o.text ?? text) + (icon ? ' ' + icon : ''), (o.dur ?? dur) + 0.5);
  return text;
}
// What somebody does when you walk into them. Three bumps in a row and anybody loses their temper.
function bumped(a, speed) {
  if (speed < 0.7 || P.t - (a.bumpAt ?? -9) < 0.9) return;
  a.bumpN = P.t - (a.bumpAt ?? -99) < 9 ? (a.bumpN ?? 0) + 1 : 1; a.bumpAt = P.t;
  const m = MOODS[a.mood] ?? MOODS.kind, hot = m.bump === 'grr';
  let word = a.bumpN >= 3 ? 'grr' : a.bumpN === 2 ? (hot ? 'grr' : 'ooyooyaa') : m.bump;
  if (speed > 5.5 && a.bumpN === 1 && !hot) word = 'ooyooyaa';                 // run into anybody and they jump
  emote(a, word, { vol: 0.4 });
  a.faceT = 1.6; a.pause = Math.max(a.pause ?? 0, EMO[word][2]);
  if (a.bumpN >= 3) a.onCross?.();
}

class Villager {
  constructor(def, scene, W) {
    Object.assign(this, { def, id: def.id, name: def.name, mood: def.mood, W, sc: def.s ?? 1, voice: { pitch: def.pitch, rate: def.rate ?? 1 }, kind: 'person',
      x: 0, z: 0, y: 0, rot: 0, path: [], at: def.home, dest: null, inside: true, on: false, level: 0, r: 0.3 * (def.s ?? 1), follow: null, followNext: null,
      ph: rand(0, 6), seed: rand(0, 6), idx: 0, stay: 0, arrived: false, pause: 0, faceT: 0, helloT: rand(4, 20), meetT: rand(5, 30), workT: 0, moving: 0, cur: null, crossUntil: -1 });
    this.g = makePerson(def.look); this.g.scale.setScalar(this.sc); this.g.visible = false; scene.add(this.g);
    if (def.prop) giveProp(this.g, def.prop);
    [this.x, this.z] = NODES[def.home];
    addActor(this);
  }
  get give() { return this.fixed ? 0 : 0.6; }          // sitting or kneeling people stay put
  get friend() { return P.store()[this.id] ??= { h: 0, day: 0, gday: 0, got: 0 }; }
  get cross() { return P.hourAbs < this.crossUntil; }
  onCross() { this.crossUntil = P.hourAbs + 2.5; P.onCross?.(this); }
  entry(hour, we) {
    const d = this.def, k = this.seed % 1;
    // At the weekend most people go to the market, and half of them watch the tournament in the afternoon.
    this.weDay ??= d.we ?? [[9.3 + k * 0.6, MARKET, 'idle', [10, 20]], this.seed > 3 ? [14 + k, 'aw' + (this.seed > 4.5 ? 1 : 2), 'watch'] : [14 + k, MARKET, 'idle', [14, 26]], [18.2, 'home']];
    const list = we && !d.always ? this.weDay : d.day;
    let e = list[list.length - 1];
    for (const x of list) if (x[0] <= hour) e = x;
    return e;
  }
  spotOf(e) { return Array.isArray(e[1]) ? e[1][this.idx % e[1].length] : e[1] === 'home' ? this.def.home : e[1]; }
  goto(name) {
    const tag = ANCHOR[name];          // 'geese' and 'play' are not places: walk to the street first, then join in
    if (this.follow) { this.at = ANCHOR[this.follow]; this.follow = null; this.path = [this.at]; } else this.path = [];
    this.followNext = tag ? name : null; this.dest = tag ?? name; this.arrived = false;
    this.path.push(...route(this.at, this.dest));
    if (!this.path.length) this.path = [this.dest];
  }
  // Put them straight where they would be at this time of day (after a sleep, or when the game starts).
  settle(hour, we) {
    const e = this.cur = this.entry(hour, we); this.idx = Math.floor(rand(0, 9)); this.pause = 0; this.em = null;
    this.inside = e[1] === 'home'; this.stay = rand(4, 16);
    const name = this.spotOf(e), tag = ANCHOR[name];
    this.follow = tag ? name : null; this.followNext = null; this.at = this.dest = tag ?? name; this.path = []; this.arrived = true;
    [this.x, this.z] = tag ? this.chase(P.t) : NODES[name]; this.rot = this.baseRot = SPOT[name]?.rot ?? rand(0, 6);
    this.x += rand(-0.3, 0.3) * (SPOT[name] ? 0 : 1); this.z += rand(-0.3, 0.3) * (SPOT[name] ? 0 : 1);
  }
  // Where the thing I am following is: the line of geese, or my place in the game of tag.
  chase(k) { if (this.follow === 'geese') return this.W.gooseAt(k, 1.25); const a = k * 0.55 - (this.id === 'floor' ? 0 : 0.5); return [-27 + Math.sin(a) * 6.5, 9.6 + Math.sin(a * 2) * 1.5]; }
  push(dx, dz) {
    if (this.fixed) return;
    this.x += dx; this.z += dz; this.offT = 2.5;
    if (P.collide) { const p = { x: this.x, z: this.z, level: 0 }; P.collide(p, 0.3); this.x = p.x; this.z = p.z; }
  }
  bump(speed) { bumped(this, speed); }
  say(word, o) { return emote(this, word, o); }
  line() { return pick(this.def.says); }
  update(dt, c) {
    const g = this.g, u = g.userData, def = this.def, t = c.t;
    // --- what should I be doing at this hour? ---
    const e = this.entry(c.hour, c.we);
    if (e !== this.cur) { this.cur = e; this.idx = 0; this.stay = 0; if (this.inside && e[1] !== 'home') { this.inside = false; [this.x, this.z] = NODES[def.home]; this.at = def.home; } this.goto(this.spotOf(e)); }
    if (this.inside) { g.visible = false; this.on = false; return; }
    const act = e[2] ?? 'idle', spot = SPOT[this.dest], dpx = c.px - this.x, dpz = c.pz - this.z, pd = Math.hypot(dpx, dpz);
    this.on = true; g.visible = pd < 150 || !c.me;
    this.pause = Math.max(0, this.pause - dt); this.faceT = Math.max(0, this.faceT - dt); this.helloT -= dt; this.meetT -= dt; this.offT = Math.max(0, (this.offT ?? 0) - dt);
    const talking = c.talkTo === this;
    let moving = 0, wantRot = null, pose = null;
    this.fixed = false;
    if (this.follow) {                          // following the geese, or playing tag in the street
      if (talking || this.pause > 0) this.lag = (this.lag ?? 0) + dt;             // stand still for a moment, then catch up
      else {
        const [tx, tz] = this.chase(t - (this.lag ?? 0)), dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), v = Math.min(d / Math.max(dt, 0.001), (def.sp ?? 2.2) * (d > 3 ? 1.6 : 1.15));
        if (d > 0.02) { this.x += dx / d * v * dt; this.z += dz / d * v * dt; wantRot = Math.atan2(dx, dz); moving = clamp(v / 2, 0, 1.3); }
        if (this.lag > 0 && d < 0.6) this.lag = Math.max(0, this.lag - dt * 0.5);
      }
    } else if (this.path.length && !talking && this.pause <= 0) {                 // walking to the next spot on the way
      const name = this.path[0], [tx, tz] = NODES[name], dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz), v = (def.sp ?? 2.2) * (c.hurry ? 1.4 : 1);
      if (d <= v * dt + 0.05) {
        if (!this.back) { this.x = tx; this.z = tz; this.at = name; }
        this.path.shift(); this.back = false;
        if (!this.path.length) { this.arrived = true; this.stay = rand(...(e[3] ?? [14, 30])); this.workT = 0; this.baseRot = SPOT[name]?.rot ?? this.rot; if (this.followNext) { this.follow = this.followNext; this.followNext = null; this.lag = 0; } }
      } else { this.x += dx / d * v * dt; this.z += dz / d * v * dt; wantRot = Math.atan2(dx, dz); moving = 1; }
    } else if (this.arrived && !talking && this.pause <= 0 && Math.hypot(NODES[this.dest][0] - this.x, NODES[this.dest][1] - this.z) > 1.7) { this.path = [this.dest]; this.back = true; }      // shoved off my spot: walk back
    // step round whoever is in the way (and stand beside, not inside, whoever shares my spot)
    if (!this.follow && !(this.path.length <= 1 && SPOT[this.dest]?.y)) {
      if (!(this.path.length <= 1 && SPOT[this.dest]?.through)) for (const a of ACTORS) {
        if (a === this || !a.on || a.level || a.small) continue;
        const ax = this.x - a.x, az = this.z - a.z, m = this.r + a.r, d2 = ax * ax + az * az;
        if (d2 >= m * m || d2 < 1e-6) continue;
        const ad = Math.sqrt(d2), k = (m - ad) * 0.5;
        this.x += ax / ad * k - az / ad * k * 0.6; this.z += az / ad * k + ax / ad * k * 0.6;
        if (a instanceof Villager && a.path.length && this.path.length && this.meetT <= 0 && a.meetT <= 0 && a.pause <= 0 && !c.quiet) {     // two neighbours meet: a word and a wave
          this.meetT = rand(25, 60); a.meetT = rand(25, 60); this.pause = a.pause = 2.3; this.faceT = a.faceT = 0; this.lookAt = a; a.lookAt = this;
          if (pd < 30) { emote(this, MOODS[this.mood].hello, { vol: 0.22 }); const o = a; setTimeout(() => emote(o, pick(['herro', 'heyyooo', 'hoi']), { vol: 0.22 }), 800); }
        }
      }
    }
    if (this.arrived && !this.path.length && !this.follow && Array.isArray(e[1]) && !talking) {      // time to move on to the next spot on my round
      this.stay -= dt;
      if (this.stay <= 0) { this.idx++; this.goto(this.spotOf(e)); }
    }
    if (this.arrived && !this.path.length && e[1] === 'home') { this.inside = true; g.visible = false; this.on = false; dropBubble(this); return; }
    // --- say hello when you come by ---
    if (c.me && !c.quiet && pd < 3.3 && this.helloT <= 0 && !this.em) {
      this.helloT = rand(30, 60);
      const f = this.friend, word = this.cross ? 'hmpf' : f.h >= 3 ? pick(['heyyooo', 'hoi']) : MOODS[this.mood].hello;
      if (mayTalk(t, 0.5)) { emote(this, word); this.faceT = 1.6; if (moving) this.pause = 1.3; }
    }
    // --- the work, or just standing about ---
    const still = !moving && !this.follow;
    this.y = groundY(this.x, this.z); let rx = 0, rz = 0, dy = 0, legs = null, faceSpot = true;
    if (moving) { this.ph += dt * (def.sp ?? 2.2) * 4.4 * (this.sc < 0.8 ? 1.4 : 1); animPerson(g, this.ph, Math.min(1.2, moving)); u.armL.rotation.z = u.armR.rotation.z = 0; if (def.prop === 'crook' || def.prop === 'stick' || def.prop === 'fork' || def.prop === 'broom' || def.prop === 'hoe') u.armR.rotation.x = -0.5; }
    else {
      animPerson(g, 0, 0); u.armL.rotation.z = u.armR.rotation.z = 0;
      const w = this.arrived && !this.path.length ? act : 'idle', s = t + this.seed;
      this.workT += dt;
      if (spot?.y && this.arrived) { dy = spot.y * this.sc; this.fixed = true; }
      if (w === 'sweep') { u.armR.rotation.x = -0.5 + Math.sin(s * 3.2) * 0.35; u.armL.rotation.x = -0.4; wantRot = (spot?.rot ?? this.baseRot ?? 0) + Math.sin(s * 0.4) * 0.5; faceSpot = false; }
      else if (w === 'hoe') { u.armR.rotation.x = -0.9 + Math.sin(s * 2.6) * 0.5; u.armL.rotation.x = -0.9 + Math.sin(s * 2.6) * 0.4; rx = 0.2; }
      else if (w === 'scythe') { u.armR.rotation.x = -0.8; u.armL.rotation.x = -0.9; rx = 0.14; wantRot = (this.baseRot ?? 0) + Math.sin(s * 2) * 0.75; faceSpot = false; }
      else if (w === 'chop' || w === 'hammer') {
        const fast = w === 'hammer', cyc = (s * (fast ? 1.6 : 0.8)) % (fast ? 5 : 1), f = cyc % 1, striking = !fast || cyc < 3;
        u.armR.rotation.x = striking ? -0.5 - (fast ? 1.7 : 2.3) * Math.abs(Math.cos(f * Math.PI)) : -0.5; u.armL.rotation.x = fast ? -0.6 : u.armR.rotation.x * 0.8; rx = fast ? 0.1 : 0.12 + 0.2 * (1 - Math.abs(Math.cos(f * Math.PI)));
        if (striking && f >= 0.5 && (this.hitF ?? 0) < 0.5 && c.me && pd < 26) {
          const vol = 0.07 * hear(pd, 26);
          if (fast) { sfx(900 + rand(-50, 50), 0.1, 'square', vol * 0.6, -200); noise(0.04, vol, 3000); } else { noise(0.09, vol * 1.6, 500); sfx(160, 0.1, 'triangle', vol, -60); }
          if (pd < 22) P.fx?.(this.x + Math.sin(this.rot) * 0.8, 0.7, this.z + Math.cos(this.rot) * 0.8, fast ? 0x9a968c : 0xd9b77c, 3);
        }
        this.hitF = f;
      } else if (w === 'fish') { u.armL.rotation.x = u.armR.rotation.x = -1.1; if (u.rod) u.rod.rotation.x = -0.45 + Math.sin(s * 0.9) * 0.04; }
      else if (w === 'wash') { rx = 0.5 + Math.sin(s * 4) * 0.12; u.armL.rotation.x = u.armR.rotation.x = -1.2 + Math.sin(s * 4) * 0.3; legs = 1.5; }
      else if (w === 'sit') { legs = -1.5; u.armR.rotation.x = -0.9 - Math.max(0, Math.sin(s * 0.7)) * 1.3; u.armL.rotation.x = -0.5; }
      else if (w === 'nap') { legs = -1.5; rx = -0.3; dy = -0.3 * this.sc; u.armL.rotation.x = u.armR.rotation.x = -0.3; this.fixed = true; if (c.me && pd < 9 && !this.em && this.workT > 4 && mayTalk(t, 2)) { this.workT = 0; emote(this, 'snore', { vol: 0.22 }); } }
      else if (w === 'flute') { legs = -1.5; dy = -0.3 * this.sc; u.armL.rotation.x = u.armR.rotation.x = -2.0; u.armL.rotation.z = 0.5; u.armR.rotation.z = -0.5; this.fixed = true;
        if (c.me && pd < 24 && this.workT > 5.5) { this.workT = 0; tune(pick([[0, 2, 4, 2, 3, 1, 0], [4, 3, 2, 0, 2, 3, 4], [0, 0, 4, 4, 5, 5, 4], [2, 4, 5, 4, 2, 1, 0]]), 0.06 * hear(pd, 24), 0.24); bubble(this, '♪ ♫ ♪', 1.8); } }
      else if (w === 'juggle') {
        u.armL.rotation.x = -1.1 + Math.sin(s * 7) * 0.25; u.armR.rotation.x = -1.1 - Math.sin(s * 7) * 0.25;
        u.balls?.forEach((b, i) => { const p = (s * 1.1 + i / 3) % 1; b.position.set(-0.4 + p * 0.8, 1.3 + Math.sin(p * Math.PI) * 1.3, 0.45); });
      } else if (w === 'feed') { const f = (s * 0.7) % 1; u.armR.rotation.x = f < 0.25 ? -0.3 - f * 5 : -1.55 + (f - 0.25) * 1.6; u.armL.rotation.x = -0.9; wantRot = (spot?.rot ?? this.baseRot ?? 0) + Math.sin(s * 0.5) * 0.6; faceSpot = false; }
      else if (w === 'milk') { legs = 1.5; dy = -0.45 * this.sc; rx = 0.3; u.armL.rotation.x = -1.1 + Math.sin(s * 9) * 0.2; u.armR.rotation.x = -1.1 - Math.sin(s * 9) * 0.2; this.fixed = true; }
      else if (w === 'churn') { u.armL.rotation.x = u.armR.rotation.x = -1.0 + Math.sin(s * 5) * 0.3; rx = 0.08; }
      else if (w === 'lean') { u.armR.rotation.x = -0.75; u.armL.rotation.x = 0.05; wantRot = (this.baseRot ?? 0) + Math.sin(s * 0.3) * 0.7; faceSpot = false; }
      else if (w === 'pick') { rx = 0.45 + Math.sin(s * 1.3) * 0.25; u.armR.rotation.x = -1.0 - Math.sin(s * 1.3) * 0.4; u.armL.rotation.x = -0.3; }
      else if (w === 'brush') { u.armR.rotation.x = -1.2 + Math.sin(s * 5) * 0.35; u.armL.rotation.x = -0.8; }
      else if (w === 'ring') { const f = Math.abs(Math.sin(s * 2.4)); u.armL.rotation.x = u.armR.rotation.x = -2.8 + f * 1.6; dy = -f * 0.12; }
      else if (w === 'watch') { const cl = Math.abs(Math.sin(s * 6)) * 0.3; u.armL.rotation.x = u.armR.rotation.x = -1.2 - cl; u.armL.rotation.z = 0.35; u.armR.rotation.z = -0.35; }
      else if (w === 'chat') { u.armR.rotation.x = -0.9 + Math.sin(s * 5) * 0.4; u.armL.rotation.x = -0.4 + Math.sin(s * 3.3) * 0.25; if (c.me && pd < 16 && !this.em && this.workT > 5 && mayTalk(t, 1.2)) { this.workT = 0; emote(this, 'chat', { vol: 0.2 }); } }
      else { u.armR.rotation.x = Math.sin(s * 1.1) * 0.08; u.armL.rotation.x = -Math.sin(s * 1.1) * 0.08; if (still && this.arrived && !this.path.length) { wantRot = (this.baseRot ??= this.rot) + Math.sin(s * 0.35) * 0.5; faceSpot = false; } }
      if (faceSpot && spot?.rot !== undefined && this.arrived) wantRot = spot.rot;
    }
    if (u.rod) u.rod.visible = act === 'fish' && this.arrived && !moving;
    if (u.balls) for (const b of u.balls) b.visible = act === 'juggle' && this.arrived && !moving;
    // --- look at whoever I am talking to, or whoever just walked into me ---
    if ((talking || this.faceT > 0) && c.me && !this.fixed) wantRot = Math.atan2(dpx, dpz);
    else if (this.pause > 0 && this.lookAt) wantRot = Math.atan2(this.lookAt.x - this.x, this.lookAt.z - this.z);
    if (this.pause <= 0) this.lookAt = null;
    if (wantRot !== null) this.rot += wrapAngle(wantRot - this.rot) * Math.min(1, dt * (moving ? 9 : 6));
    if (talking && !this.em && !moving) { u.armR.rotation.x = -0.8 + Math.sin(t * 6) * 0.3; }
    // --- feelings go on top of everything else ---
    if (this.em) {
      const m = this.em; m.t += dt;
      if (m.t >= m.dur) { this.em = null; u.armL.rotation.z = u.armR.rotation.z = 0; }
      else { const o = emotePose(g, m.anim, m.t, m.dur); dy += o.dy * this.sc; rx += o.rx; rz = o.rz; legs = this.fixed ? legs : null; }
    }
    if (legs !== null) u.legL.rotation.x = u.legR.rotation.x = legs;
    this.moving = moving;
    g.position.set(this.x, this.y + dy, this.z); g.rotation.set(rx, this.rot, rz);
  }
}

// ---------- everybody else: shopkeepers, family, customers, pets ----------
// They are moved about by other parts of the game. Here they just get a body you can bump, a voice and feelings.
//   mode 'rail': their place is written afresh every frame, so a shove only nudges them aside for a moment
//   mode 'fixed': they stay put (behind a counter, on a bench)
//   mode 'free': a shove really moves them (chickens)
export function adopt(g, o = {}) {
  const a = addActor({ g, kind: o.beast ? 'animal' : 'person', mode: o.mode ?? 'rail', r: o.r ?? 0.3, give: o.give ?? (o.mode === 'fixed' ? 0 : 0.5), sc: o.sc ?? 1, mood: o.mood ?? 'kind', name: o.name,
    voice: { pitch: o.pitch ?? 180, rate: o.rate ?? 1 }, beast: o.beast, live: o.on, lvl: o.level, at: o.at, greets: o.greets, small: o.small, ox: 0, oz: 0, x: 0, z: 0, helloT: rand(3, 15), adopted: true,
    push(dx, dz) { if (this.mode === 'free') { this.g.position.x += dx; this.g.position.z += dz; } else if (this.mode === 'rail') { this.ox = clamp(this.ox + dx, -0.9, 0.9); this.oz = clamp(this.oz + dz, -0.9, 0.9); } },
    bump(speed) { if (this.beast) { if (P.t - (this.bumpAt ?? -9) > 1.2) { this.bumpAt = P.t; animalSound(this.beast, 0.34); o.onBump?.(this); } } else bumped(this, speed); },
  });
  P.adopted.push(a);
  return a;
}
export function unadopt(a) { if (!a) return; dropActor(a); dropBubble(a); const i = P.adopted.indexOf(a); if (i >= 0) P.adopted.splice(i, 1); }
const shown = g => { for (let o = g; o; o = o.parent) if (!o.visible) return false; return true; };
function stepAdopted(a, dt) {
  const g = a.g, p = g.position;
  a.on = shown(g) && (a.live ? a.live() : true); a.level = a.lvl ? a.lvl() : 0;
  if (!a.on) { if (a.bub) a.bub.until = 0; a.em = null; return; }
  if (a.at) { [a.x, a.z] = a.at; }                    // tucked inside another group (a stall): the place is given
  else if (a.mode === 'free') { a.x = p.x; a.z = p.z; }
  else {
    if (p.x !== a.wx || p.z !== a.wz || p.y !== a.wy) { a.bx = p.x; a.bz = p.z; a.by = p.y; }      // somebody moved it: that is its true place
    const k = Math.max(0, 1 - dt * 2.5); a.ox *= k; a.oz *= k;
    a.x = a.bx + a.ox; a.z = a.bz + a.oz; p.x = a.wx = a.x; p.z = a.wz = a.z; a.wy = p.y;
  }
  if (a.beast) return;
  a.helloT -= dt; a.faceT = Math.max(0, (a.faceT ?? 0) - dt); a.pause = Math.max(0, (a.pause ?? 0) - dt);
  const d = Math.hypot(P.px - a.x, P.pz - a.z);
  if (a.greets && P.me && !P.quiet && d < 3 && a.helloT <= 0 && !a.em && a.level === (P.me.level | 0)) { a.helloT = rand(40, 80); if (mayTalk(P.t, 0.5)) emote(a, MOODS[a.mood].hello, { vol: 0.28 }); }
  if (a.em) {
    const m = a.em; m.t += dt;
    if (m.rx0 === undefined) m.rx0 = g.rotation.x;
    if (m.t >= m.dur) { a.em = null; g.rotation.x = m.rx0; g.rotation.z = 0; g.userData.armL.rotation.z = g.userData.armR.rotation.z = 0; }
    else {
      const o = emotePose(g, m.anim, m.t, m.dur);
      if (a.mode !== 'free') { p.y = (a.at ? (a.y0 ??= p.y) : a.by) + o.dy * a.sc; a.wy = p.y; }
      g.rotation.x = m.rx0 + o.rx; g.rotation.z = o.rz;
      if (a.faceT > 0 && !a.at && a.mode === 'rail') g.rotation.y = Math.atan2(P.px - a.x, P.pz - a.z);
    }
  }
}

// ---------- build ----------
export function buildPeople(scene, W, hooks = {}) {
  Object.assign(P, hooks);
  for (const def of FOLKS) P.list.push(new Villager(def, scene, W));
  P.byId = Object.fromEntries(P.list.map(v => [v.id, v]));
  // Saar's washing, the butter churn at the dairy farm, and Kees's half-made barrel
  const cloth = box(0.5, 0.04, 0.4, 0xf4efe2); cloth.position.set(21.5, -0.5, CANAL.z1 + 1.75); cloth.castShadow = false; scene.add(cloth);
  const [cx, cz] = NODES.churn; put(scene, cyl(0.22, 0.75, WOOD, 10, 0.17), cx, 0.375, cz + 0.55); put(scene, cyl(0.03, 0.7, DARK, 5), cx, 1.0, cz + 0.55);
  // Mies the cat sits beside Old Jacob, and Vlek the dog runs after the children
  const cat = animal('cat'); cat.position.set(-24.9, 0.12, CANAL.z1); cat.rotation.y = 0.5; scene.add(cat);
  adopt(cat, { beast: 'cat', mode: 'fixed', r: 0.2, small: 1, at: [-24.9, CANAL.z1] });
  const dog = animal('dog'); scene.add(dog); const dogA = adopt(dog, { beast: 'dog', mode: 'rail', r: 0.3, give: 0.9, small: 1 });
  for (const gs of W.geese ?? []) adopt(gs, { beast: 'goose', mode: 'rail', r: 0.26, give: 1, small: 1 });
  for (const ch of W.chickens ?? []) adopt(ch, { beast: 'chicken', mode: 'free', r: 0.22, give: 1, small: 1, onBump: a => { const u = a.g.userData; u.wait = 0; u.tx = clamp(a.g.position.x + (a.g.position.x - P.px) * 4, -7, 6.6); u.tz = clamp(a.g.position.z + (a.g.position.z - P.pz) * 4, -15.8, -9.6); } });
  if (W.pig) adopt(W.pig, { beast: 'pig', mode: 'free', r: 0.45, give: 0.3, small: 1 });
  // the stall keepers at the market
  for (const st of W.stalls) { const v = VOICES[st.key]; if (st.keeper && v) st.actor = adopt(st.keeper, { ...v, mode: 'fixed', at: st.kpos, greets: true, on: () => st.open }); }
  // Arie the carter shouts when his cart shoves you aside
  const arie = { voice: { pitch: 128, rate: 1 }, x: 0, z: 0, at: 2.9 };
  W.cartHit = (x, z) => { if (P.t - (arie.last ?? -9) < 4) return; arie.last = P.t; arie.x = x; arie.z = z; emote(arie, 'heyyooo', { vol: 0.4, text: 'Heyyooo! Mind the cart!' }); setTimeout(() => animalSound('horse', 0.25), 500); };

  let lastHour = -99, lastDay = -1;
  return {
    list: P.list,
    // c: { t, hour, we, day, me, pv, quiet, talkTo }
    update(dt, c) {
      P.t = c.t; P.me = c.me; P.px = c.me ? c.me.x : 1e6; P.pz = c.me ? c.me.z : 1e6; P.quiet = c.quiet; P.hour = c.hour; P.hourAbs = (c.day ?? 0) * 24 + c.hour;
      c.px = P.px; c.pz = P.pz;
      if (Math.abs(c.hour - lastHour) > 0.4 || c.day !== lastDay) for (const v of P.list) v.settle(c.hour, c.we);      // time jumped: everybody is where they should be
      lastHour = c.hour; lastDay = c.day;
      for (const v of P.list) v.update(dt, c);
      // the dog runs after the children, and lies down when they have gone in
      const kid = P.byId.sijmen, playing = kid.follow === 'play' && !kid.inside;
      dog.visible = playing;
      if (playing) { const at = k => { const a = k * 0.55 - 1.25; return [-27 + Math.sin(a) * 6.5, 9.6 + Math.sin(a * 2) * 1.5]; }, [x, z] = at(c.t), [x2, z2] = at(c.t + 0.05);
        dog.position.set(x, Math.abs(Math.sin(c.t * 11)) * 0.08, z); dog.rotation.y = Math.atan2(x2 - x, z2 - z); trot(dog, c.t * 16, 0.9); }
      const day = c.hour > 6.6 && c.hour < 20.5; cat.visible = day; if (day) cat.children[4].rotation.y = Math.sin(c.t * 2) * 0.4;
      const saar = P.byId.saar; cloth.visible = saar.cur?.[2] === 'wash' && saar.arrived && !saar.inside && !saar.path.length; if (cloth.visible) cloth.position.z = CANAL.z1 + 1.75 + Math.sin((c.t + saar.seed) * 4) * 0.12;
    },
    // Called after everything else has moved, just before the picture is drawn.
    after(dt, camera, show) {
      for (const a of P.adopted) stepAdopted(a, dt);
      const v = new THREE.Vector3();
      for (let i = P.bubbles.length - 1; i >= 0; i--) {
        const b = P.bubbles[i], o = b.owner;
        if (P.t > b.until || !show) { if (P.t > b.until + 3) dropBubble(o); else b.el.style.visibility = 'hidden'; continue; }
        const g = o.g, top = (typeof o.at === 'number' ? o.at : 2.45 * (o.sc ?? 1));
        if (g && !o.at) v.set(g.position.x, g.position.y + top, g.position.z); else if (g) { g.getWorldPosition(v); v.y += top; } else v.set(o.x, top, o.z);
        v.project(camera);
        b.el.style.left = (v.x + 1) / 2 * innerWidth + 'px'; b.el.style.top = (1 - v.y) / 2 * innerHeight + 'px'; b.el.style.visibility = v.z < 1 ? 'visible' : 'hidden';
      }
    },
  };
}
