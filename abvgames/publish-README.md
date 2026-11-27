# ABV Games

A workshop where kids make their own games by describing them in plain words,
and a coding agent (Claude Code) builds them. Every game here was made that
way. They are plain web pages (three.js) or small Qt apps, with no build step.

| Folder | What it is |
| --- | --- |
| `abvgames/` | The app to play every game, build new ones and change old ones |
| `abvserver/` | The multiplayer server: passkey or Nostr-key sign-in, invites, rooms, relay |
| `carland/` | **Car Soccer**: 2 vs 2 soccer with cars, against robots or friends online |
| `pocketchess/` | **Pocket Chess**: 3D chess online, against a robot, or on one screen |
| `crazyeights/` | **Crazy Eights**: the card game for 2 to 4 players, online or against robots |
| `pigeonparkour/` | **Pigeon Parkour**: a pigeon hops across clouds and dodges crows |
| `hideseek/` | **School Hide & Seek**: seek or hide in a blocky school |
| `cobbler/` | **Cobbler 1500**: village life in the year 1500 |
| `grainfall/` | **Grainfall**: a falling-sand sandbox (Qt/C++) |
| `hattrick/` | **Hat Trick Chess**: chess with robots in hats (Qt/C++) |

Each folder has its own README. `CLAUDE.md` holds the instructions the
coding agent follows when it builds or changes a game.

This repo is published from the workshop computer with
`abvgames/bin/publish`. On that computer every folder is its own git repo;
here they are merged into one, with their full history.
