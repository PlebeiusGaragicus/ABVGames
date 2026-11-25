# Pigeon Parkour

![Pigeon Parkour](screenshot.png)

You are a pigeon. Hop across the clouds to the golden nest, and watch out for
the crows!

## How to play

| Key | What it does |
| --- | --- |
| **W A S D** | Walk around |
| **Space** | Jump. With the Wings upgrade, hold Space in the air to fly |
| **Mouse** | Look around |
| **Click** | Shoot the pigeon pistol |
| **Esc** | Pause. Press it again to go back to the menu |

- Crows chase you. **Two pecks and you are out.** A red "CROW!" tag shows
  where one is coming from.
- **Pigeon pistols** float on little side clouds. A pistol holds 1 shot. Zap a
  crow with it and you earn **1 pigeon buck**.
- Red flags are checkpoints. They refill your hearts, and if you fall you come
  back to the last one.
- Purple clouds move. Reach the nest under the golden beam to win, then try
  the next course. Each course is longer and has more crows.

## Upgrade shop

Spend pigeon bucks on the menu, the pause screen, or after a round. Each
upgrade has 5 levels and the price doubles every time: 2, 4, 8, 16, 32.

| Upgrade | Level 0 | 1 | 2 | 3 | 4 | 5 |
| --- | --- | --- | --- | --- | --- | --- |
| **Wings** (seconds of flying) | 0 | 0.6 | 1.2 | 2 | 3 | 4.5 |
| **Ammo** (shots per pistol) | 1 | 2 | 3 | 4 | 6 | 8 |

Your bucks, upgrades and course number are saved.

## Install

```sh
bin/install        # adds Pigeon Parkour to the app launcher
bin/pigeonparkour  # or just run it
```

It is a three.js web game with no build step. The numbers for jumping, crows
and upgrades are at the top of `src/game.js`.
