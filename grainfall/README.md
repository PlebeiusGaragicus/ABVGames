# Grainfall

![Grainfall pouring slime, alcohol, water and lightning into the starting scene](screenshot.png)

A falling-sand sandbox for Omarchy. Pour eighteen materials into a 240 × 150
world and watch them react: lava turns water to stone and steam, lightning
glasses sand and charges water, concrete cures, glue dries, acid eats
almost everything but glass, and little people wander about, eat, breed,
pick up swords and dig, stagger near alcohol, and drown.

It follows the Omarchy theme accent and window rounding live, and speaks
the language picked under Setup > Language (English, Danish, German,
Spanish, French, Portuguese and Japanese so far).

## Install

```sh
bin/install
```

This builds the app and installs it as the `grainfall` package, so it shows
up in the app launcher (`Super + Space`).

## Use

Left-drag pours the selected material, right-drag (or holding Shift) erases,
and the mouse wheel changes the brush size. The side panel picks materials,
grouped as Earth, Elements, Goo, Life, Weapons and Tools.

| Key | Action |
| --- | --- |
| `Space` | Pause or play |
| `.` | Step once while paused |
| `1` – `9`, `0` | Sand, stone, wood, water, lava, fire, lightning, person, food, sword |
| `G` `C` `S` `U` `K` `A` `L` `B` `E` | Gravel, concrete, slime, glue, caramel, acid, alcohol, bomb, eraser |
| `[` `]` (or `-` `=`) | Smaller or bigger brush |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo or redo the last pour, clear or new scene |
| `Delete` | Clear the world |
| `N` | New scene |
| `H` | Hide or show the side panel |
| `?` | Shortcuts and the reactions reference |
| `Q` | Quit |

## Reactions

| Mix | Result |
| --- | --- |
| Lava + Water | Stone and steam |
| Lava + Sand | Glass, slowly |
| Lightning + Sand | Glass |
| Lightning + Water | Charged water that kills swimmers |
| Fire + Wood | Burns long, leaves ash |
| Fire + Water | Steam |
| Steam | Rises, cools, rains back down |
| Bomb + heat or spark | Blast, chains to nearby bombs |
| Person + Food | Eats it; three meals makes a new person |
| Person + Sword | Armed; digs through sand, stone and wood |
| Person under water | Drowns, leaves bones |
| Ash, Food | Float on water. Sand and swords sink |
| Gravel | Heavier than sand, piles steeper |
| Concrete | Pours like sludge, stiffens, sets solid |
| Slime | Thick and clingy, clumps and hangs in strings |
| Glue | Sticks to walls, traps grains and people, dries hard |
| Caramel | Barely flows cold, runs when heated. Edible |
| Acid | Eats almost anything and is used up. Glass holds it |
| Alcohol | Floats on water, flashes into fire, evaporates |
| Person + Alcohol | Staggers |

## Develop

```sh
bin/build   # qmake6 + make into build/grainfall
bin/test    # the Qt Test suite, offscreen
```

The simulation lives in `src/world.{h,cpp}` with no Qt dependency, so
`tests/grainfall_tests.cpp` checks the physics directly: sand piles, water
levels out, lava and water make stone, alcohol floats, concrete sets, acid
leaves glass alone, bombs go off next to fire, and so on. `src/backend.cpp`
runs it at 60 steps a second, and `src/sandview.cpp` draws it scaled up with
nearest-neighbour filtering. Translations are `src/i18n/<code>.json`.

## License

MIT. See `LICENSE`.
