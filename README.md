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
| **Esc** | Pause. Press it again to go back to the menu |

- Crows chase you. **Two pecks and you are out.** A red "CROW!" tag shows
  where one is coming from.
- **Pigeon pistols** float on little side clouds. A pistol holds 1 shot. Zap a
  crow with it and you earn **1 pigeon buck**.
- **Bread crumbs** make you GIANT for 8 seconds. Crows can't hurt you, and
  every crow you touch gets stomped for 1 pigeon buck.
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

### The owner's skins

The gold skins are only for the owner of the game, and are never in a crate.
The pistol one is the **Golden Blaster**. The pigeon one is the **Golden King**, a
shiny golden pigeon with a crown, and it leaves a trail of gold coins when it
flies. To get
them both, type the owner's secret word on the lobby screen. The word is set in
`src/skins.js` (`OWNER_CODE`), and you can change it there.

Your bucks, upgrades, skins and course number are saved.

## Install

```sh
bin/install        # adds Pigeon Parkour to the app launcher
bin/pigeonparkour  # or just run it
```

On a laptop trackpad, the system normally switches the trackpad off while keys
are held, which would stop you looking around while you walk. The launcher
turns that off while the game is open and puts it back when you close it.

It is a three.js web game with no build step. The numbers for jumping, crows
and upgrades are at the top of `src/game.js`.
