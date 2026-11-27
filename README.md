# ABVGames

![ABVGames](screenshot.png)

The game gallery and game builder for the kids' game workshop. It shows every
game in the folder above this one, launches them, and builds new games or
changes old ones by handing your words to Claude Code.

## What you can do

- **Play** any game from its card. **Stop** closes it.
- **A page for every game**: click a card to open the game's own page, with
  big pictures (click the small ones or press ← →), what kind of game it is,
  how many can play, whether friends can join online, and the **Play** and
  **Change it** buttons.
- **Make a new game**: describe it, press *Build it*, and watch the builder
  work. The new game appears in the gallery when it is ready.
- **Change it**: press *Change it* on a game, say what to add or fix. *Add a picture of the
  game* attaches a snapshot of the running game window to your request. You
  can send more ideas while the builder is busy; they wait under *Up next*.
- **Earlier changes**: every past request is a folded line. Open one to read
  what was asked and answered, see the builder's steps, ask for it again, or
  play the game as it was right after that change.
- **Time machine**: every commit in a game's repo is a version, and any old
  one can be played. It runs from a copy in `~/.local/share/abvgames/versions/`
  with its own saved games, so the real game folder is never touched.
- **Restart to see new version**: when a build finishes (or the game's repo
  gets a new commit some other way) while the game is open, a yellow button
  restarts it on the new version. The same happens for ABVGames itself.
- **Add icon to Apps**: a switch on each game's page that puts the game in the
  Apps menu, or takes it out again.
- **Make ABVGames better** (top right): the app can change itself.
- **Pick the model**: under the ask box, choose which Claude model builds the
  request. *Auto* uses Fable 5.2 and switches to Opus 5.5 by itself when Fable
  is used up. The bars below it show how much Claude usage is left this
  5-hour window and this week (*Check now* asks Claude Code).
- **Put it on the website**: each game's page has an *On the website* panel.
  It sends the version you pick to the web server (or a preview at `/site/`
  until `~/.config/abvgames/website.json` is set up; see `server/website.js`).

## Install and run

```sh
bin/install    # adds ABVGames to the app launcher, no sudo
bin/abvgames   # or just run it
```

Closing the window quits the app. If a build is still running it finishes
first, and a desktop notification tells you when it is done.

## How it works

- `server/server.js` is one Node script with no npm packages. It listens only
  on `127.0.0.1:4783`, and every request needs a secret token that only the
  app window gets, so other web pages cannot drive the builder.
- The window is Chromium in `--app` mode with a private profile. The pages are
  plain HTML, CSS and JavaScript in `web/`.
- A game is any folder next to this one with an `abvgames.json`:

  ```json
  {
    "name": "Carland",
    "tagline": "Car soccer and school hide-and-seek in a blocky 3D world.",
    "emoji": "🚗",
    "color": "#ff8a3d",
    "kind": "web",
    "launch": ["bin/carland"],
    "icon": "app/carland.svg",
    "screenshot": "screenshot.png",
    "wmClass": "chrome-__home_satoshi_Games_carland_index.html-Default",
    "keywords": ["car", "soccer"],
    "description": "Two or three short paragraphs about the game.",
    "genre": "Sports",
    "players": "1-4",
    "online": true,
    "sameScreen": false,
    "controls": "Keyboard",
    "screenshots": ["shots/goal.png", "shots/menu.png"]
  }
  ```

  `kind` is `web` or `native`. `launch` is relative to the game folder. Native
  Qt games launch straight from `build/`, so a rebuilt game needs no sudo.
  Everything from `description` down is optional and fills in the game's own
  page: `players` is `"1"` or a range, `online` means friends can join from
  other devices, `sameScreen` means several can play on this screen, and
  `screenshots` are extra pictures shown after the main `screenshot` (up to 8
  in all).
- Each request starts one headless Claude Code session
  (`claude -p … --output-format stream-json --permission-mode auto`) in the
  game's folder. The model comes from the picker (`MODELS` and `pickModel` in the server),
  always at high effort, whatever the global Claude Code settings say. The prompt wraps the kid's words with the house rules (see
  `buildPrompt` in the server).
- Up to three builders run at once (`ABV_MAX_BUILDERS` changes that), each on
  a different game. A second request for the same game waits for the first,
  and only one brand new game is built at a time. Everything else waits in
  line (see `pumpQueue`).
- A game's version number is how many commits its git repo has.
- App data (builder history, game logs, snapshots, browser profile) lives in
  `~/.local/share/abvgames/`.

## Testing a change to the app

Run a second copy next to the real one:

```sh
ABV_PORT=4799 ABV_DATA=/tmp/abvtest ABV_NO_WINDOW=1 node server/server.js
```

`ABV_WORK` points it at a different games folder, and `ABV_CLAUDE` swaps in a
different `claude` command.
