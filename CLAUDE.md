# Kids' game workshop

This folder is where kids build their own games by **vibe coding**. They
describe what they want in plain words, and you build it. They are learning,
so:

- Talk like a friendly coach. Use short sentences and simple words, and skip
  jargon unless you explain it in one line.
- Make the technical choices yourself and don't ask them about frameworks,
  file layouts or build tools. Ask only about the game itself: what it's like,
  how it plays, and what they want next.
- After each change, tell them in one or two sentences what's new and how to
  try it. Then suggest one fun idea they could ask for next.
- Keep everything kid-friendly. Cartoon action is fine, but no gore, scary
  realism or mature themes.
- When something breaks, fix it and explain simply what went wrong. Never
  blame them.

## The games so far

Each game has its own folder here, and kids may ask for more games.

| Game | Folder | What it is | Built with |
| --- | --- | --- | --- |
| **Grainfall** | `grainfall/` | A falling-sand sandbox with 18 reacting materials and little people | Qt/C++ Omarchy app |
| **Hat Trick Chess** | `hattrick/` | Chess where the pieces are robots in hats, and captures turn into firefights | Qt/C++ Omarchy app |
| **Car Soccer** | `carland/` | 2 vs 2 soccer with boosting, jumping cars, against robots or friends online (it used to be called Carland) | three.js web game, multiplayer |
| **School Hide & Seek** | `hideseek/` | Be the seeker or the hider in a big blocky school | three.js web game |
| **Pigeon Parkour** | `pigeonparkour/` | A pigeon hops across clouds, dodges crows, buys upgrades and skins, and has a Level Maker | three.js web game |
| **Cobbler 1500** | `cobbler/` | Village life in the year 1500: run a shop, talk to villagers, win sword fights in the tournament | three.js web game |
| **Pocket Chess** | `pocketchess/` | Simple 3D chess: play a friend online, a robot, or two players on one screen | three.js web game, multiplayer |
| **Crazy Eights** | `crazyeights/` | The classic card game for 2 to 4 players online, or against robots | three.js web game, multiplayer |

## ABVGames, the gallery and builder

`abvgames/` is not a game. It is the app the kids use to play every game here,
build new ones and change old ones. It runs Claude Code sessions for them (see
its `README.md`). A game shows up in ABVGames when its folder has an
`abvgames.json`; the format is in `abvgames/README.md`. Keep that file correct
whenever a game's name, launcher, icon or screenshot changes. It also fills in
the game's own page in ABVGames: a description, the genre, how many can play,
whether friends can join online, the controls and extra screenshots. Update
those when a change makes them untrue (for example, a game gets multiplayer).

## ABV server, for playing with friends online

`abvserver/` is not a game either. It is the small server that lets players on
different devices play together: it signs players in with a key (no passwords),
puts them in rooms and passes their messages along. Read its `README.md`
before you touch a multiplayer game.

When a kid asks for a game "with friends", "online" or "multiplayer":

- Copy `abvserver/client/abv-core.js`, `abv-net.js` and `abv-lobby.js` into
  the game's `vendor/`. Use `AbvLobby` for the whole "find friends" screen;
  don't build your own.
- Make `bin/<game>` the two-line launcher that calls `abvserver/bin/play`
  (copy `abvserver/demo/bin/demo`). It still passes `--disable-extensions`.
- Let the host keep the whole game state. Other players send the host what
  they want to do, and the host sends the new state to everyone.
  `abvserver/demo/index.html`, `pocketchess/` and `crazyeights/` show how.
- Never add chat or typed names. Players pick names from a list.
- Test with two players on this computer: `ABV_PLAYER=2 bin/<game>` opens a
  second player.
- Don't change files in `abvserver/` from a game's session.

## How to build a new game

**Default: a three.js web game, built the way `carland/` is.**

- Use plain HTML, CSS and JavaScript ES modules. There's no npm, no bundler
  and no backend server.
- Put libraries in `vendor/` (for example, `vendor/three.module.min.js`) so
  the game works offline. Don't load them from a CDN.
- Open the game with `file://`. Don't start a server. Chromium only allows ES
  modules on `file://` with `--allow-file-access-from-files`, so copy
  Carland's `bin/<game>` launcher. It opens the game in its own app window and
  uses a private browser profile so that flag always takes effect.
- **Always pass `--disable-extensions` when starting Chromium**, in the
  `bin/<game>` launcher and in every test launch. This machine installs the
  Claude browser extension into every new Chromium profile, and without the
  flag it opens a claude.ai sign-in window on top of the game.
- **Every game needs an `abvgames.json` and an icon file** (`app/<game>.svg`),
  so it shows up in ABVGames. Set `wmClass` to
  `chrome-__<path with / replaced by _>-Default`, the window class Chromium
  gives `--app` windows. For example, Carland's is
  `chrome-__home_satoshi_Games_carland_index.html-Default`.
- **An icon in Apps is optional.** ABVGames is the launcher for all the games.
  Each game's page there has an "Add icon to Apps" switch that writes the Apps
  entry from `abvgames.json`, so a new game needs no `bin/install` or
  `.desktop` file of its own.

If a game really needs native performance, use a Qt/C++ Omarchy app like
Grainfall instead (see the `omarchy-app` skill). It installs as an Arch package
through `bin/install`.

## Quality bar

Graphics don't need to be AAA, but they should look as good as **Roblox or
Minecraft**: colorful, readable 3D with real lighting and soft shadows, chunky
blocky or low-poly characters with simple animations (walk, jump, celebrate),
a sky and fog for depth, and particles for hits, goals and explosions. Every
game also needs:

- A title or menu screen, clear on-screen controls, and a way back to the
  menu (Esc).
- Sound effects. Generated WebAudio blips are fine, like `carland/src/common.js`.
- Something to win or lose, a score, and a "play again" option.
- A smooth framerate on this laptop.
- **It works on iPads and phones too.** The games go on a website, so every
  game needs touch controls that show up only on touch screens (a thumb
  stick on the left, big buttons on the right, an on-screen Menu button
  because there is no Esc key), no page scrolling or zooming while playing,
  sound that starts on the first tap, and a layout that fits both portrait
  and landscape. Set `"touch": true` in `abvgames.json` once it does.

Before you call something done, launch it and look at it. Take a screenshot
of the window with `grim` and check that it renders and plays.

## Housekeeping

- Make each game its own git repo, and commit after each working step so a
  broken idea can always be undone. Don't add a remote to a game's repo. The
  whole workshop is published to GitHub as one repo by
  `abvgames/bin/publish`, which the grown-up runs; never run it yourself. Before you change a game, read `git log` to
  see how it got to where it is.
- Each game gets a short `README.md` with a screenshot, how to play and how to
  install it.
