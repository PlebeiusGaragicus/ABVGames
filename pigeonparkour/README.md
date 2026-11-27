# Pigeon Parkour

![The lobby](lobby.png)

![Pigeon Parkour](screenshot.png)

You are a pigeon. Hop across the clouds to the golden nest, and watch out for
the crows!

## How to play

| Key | What it does |
| --- | --- |
| **W A S D** | Walk around |
| **Space** | Jump. With the Wings upgrade, hold Space in the air to fly |
| **Mouse** or **Arrow keys** | Look around. Just move the mouse, no click needed |
| **Click** or **F** | Shoot the pigeon pistol |
| **Right mouse button** or **Q** (hold) | Aim down the iron sights. You need a pistol first |
| **Esc** | Pause. Press it again to go back to the menu |

### On an iPad or a phone

The touch buttons show up by themselves on a touch screen, and hide again if
you press a key on a keyboard.

| Touch | What it does |
| --- | --- |
| **Thumb stick** (put your thumb anywhere on the left half) | Walk around |
| **Drag on the right half** | Look around |
| **JUMP** | Jump. With the Wings upgrade, keep holding it to fly |
| **SHOOT** | Shoot the pigeon pistol. It only shows when you have one |
| **AIM** | Tap to look down the iron sights, tap again to stop. It only shows when you have a pistol |
| **❚❚** (top right) | Pause. The pause screen has "Back to the menu" |

The shop, skins and Level Maker lists scroll with a finger. It works in both
portrait and landscape.

- Crows chase you. **Two pecks and you are out.** A red "CROW!" tag shows
  where one is coming from.
- **Pigeon pistols** float on little side clouds. A pistol holds 1 shot. Zap a
  crow with it and you earn **1 pigeon buck**.
- **Bread crumbs** give you **one heart back**. If your hearts are already
  full, the crumb stays where it is so you can come back for it later.
- Red flags are checkpoints. They refill your hearts, and if you fall you come
  back to the last one.
- Purple clouds move. Reach the nest under the golden beam to win, then try
  the next course. Each course is longer and has more crows.

## Upgrade shop

Spend pigeon bucks in the lobby, on the pause screen, or after a round. Each
upgrade has 5 levels and the price doubles every time: 2, 4, 8, 16, 32.

| Upgrade | Level 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| **Wings** (seconds of flying) | 0 | 0.6 | 1.2 | 2 | 3 | 4.5 |
| **Ammo** (shots per pistol) | 1 | 2 | 3 | 4 | 6 | 8 |

## Crates and skins

The lobby has two crates. Each costs **5 pigeon bucks** and pops open with a
surprise skin you don't have yet, so you never get the same one twice.

- **Pigeon Crate:** 8 pigeon skins, like Lava Bird, Ninja, Party Parrot and Galaxy.
- **Pistol Crate:** 8 pistol skins, like Bubblegum, Lava, Banana and Watermelon.
  Each pistol skin also changes the colour of your shots, and the Rainbow
  Blaster fires a different colour every shot.

A new skin is put on straight away. Swap between the ones you own in the
**Skins** tab. To add a skin of your own, add one line of colours to
`src/skins.js`.

## Level Maker

Press **Level Maker** in the lobby to make your own levels. There are two ways:

- **+ Build a level** is build mode. You place every cloud yourself.
- **Describe a level (AI)** is prompt mode. Type what you want in your own
  words, like "a spiral tower with trampolines and 3 crows at the top", and
  the Level Robot builds it. The level sits in your list marked **PENDING**
  while the robot works, which takes about a minute. You can keep playing
  while you wait. When it is ready you can play it, and also open it with
  **Edit** to change anything by hand.

**Flying: ON / OFF** switches the pigeon's wings off for a level, for an
extra challenge. The button is at the top of the Level Maker, and also on the
describe screen. A level with flying off says "no flying" in the list, and
the Level Maker then only counts jumps when it checks you can reach the nest.

In build mode:

- **Click empty sky** to drop a cloud. **Drag** a cloud to move it.
- Click a cloud to change it with the buttons: higher or lower, bigger or
  smaller, and what type it is (plain, sliding, up and down, vanishing,
  trampoline, speed, a flag, or the nest). You can also put a pistol or a bread crumb on it.
- A **vanishing** cloud is a trap. In the game it looks just like a normal
  cloud, but it poofs away the moment you touch it. It pops back a few
  seconds later. In the Level Maker it has pink dots around it.
- A green **trampoline** cloud bounces you about three times higher than a
  jump, so you can reach clouds far above or far away.
- A blue **speed** cloud with a lightning bolt makes you zoom twice as fast
  for 4 seconds, so you can clear giant gaps.
- **+ Crow** drops a crow into the sky. **Drag** a crow to put it anywhere,
  and use Higher and Lower to set how high it flies. In the game it flies in a
  small loop around that spot until it sees you.
- On a touch screen: **tap empty sky** for a new cloud, **drag** a cloud or
  crow to move it, **drag the sky** to move the view and **pinch** to zoom.
  The buttons do everything the keys do.
- **W A S D** moves the view and scrolling zooms. Keys also work on the picked
  cloud: **R / F** higher and lower, **E / Q** bigger and smaller, **X**
  removes it, **Ctrl+Z** undoes.
- A **green bridge** between two clouds means you can jump it. An orange ring
  means you need Wings to get there, and a red ring means you can't get there.
- Every level needs one nest. Press **TEST** to play it straight away.

Your levels are saved in the list in the lobby. **Share** gives you a level
code (or a file) to send to a friend. They press **Load a level code** to add
it to their game. Crows in made levels still pay 1 pigeon buck each, but they
don't come back after you zap them.

### The owner's skins

The gold skins are only for the owner of the game, and are never in a crate.
The pistol one is the **Golden Blaster**. The pigeon one is the **Golden King**, a
shiny golden pigeon with a crown, and it leaves a trail of gold coins when it
flies. To get
them both, type the owner's secret word on the lobby screen. The word is set in
`src/skins.js` (`OWNER_CODE`), and you can change it there.

### The DEV ONLY box

Once the owner's word has been typed, the **Skins** tab shows a **DEV ONLY**
box at the bottom. Everything that is just for the owner lives there: the two
golden skins, a **Rocket Launcher** on/off switch and an **Aimbot** on/off
switch. Rockets fly slower than pistol shots, but they go BOOM and zap every
crow near the blast. With the aimbot on, whenever you have a shot the camera
turns to the nearest crow by itself and puts a red ring on it. Every bullet
and rocket is also a homing shot: it locks on to that crow, turns to chase it,
flies through clouds and never misses. Nobody else sees the box.

Your bucks, upgrades, skins and course number are saved.

## Install

```sh
bin/install        # adds Pigeon Parkour to the app launcher
bin/pigeonparkour  # or just run it
```

On a laptop trackpad, the system normally switches the trackpad off while keys
are held, which would stop you looking around while you walk. The launcher
turns that off while the game is open and puts it back when you close it.

The Level Robot is `bin/level-robot.js`, a small Node helper the launcher
starts next to the game and stops when the game closes. It asks Claude Code
(`claude -p`, with no tools) for the level and hands it to the game, which
checks it and fills in any gap that is too wide to jump. It only listens on
this computer and needs a secret token. It needs `node` and `claude`; without
them everything else still works.

It is a three.js web game with no build step. The numbers for jumping, crows
and upgrades are at the top of `src/game.js`.
