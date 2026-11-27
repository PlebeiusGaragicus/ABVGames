# ABV Games

Games made by kids. A kid says what they want in plain words, a coding agent
(Claude Code) builds it, and a grown-up puts the good ones on a website where
anyone can play them on a computer, an iPad or a phone. Friends can play the
multiplayer games together from different devices.

**To run your own, you need three things:** a domain name, a small VPS (a $5
plan is enough), and a laptop for building the games.

## The quick way: ask your coding agent

Give this repo's URL to Claude Code (or another coding agent) on your laptop
and say:

> Set up ABV Games for me from https://github.com/PlebeiusGaragicus/ABVGames

It follows [`skills/setup-abvgames/SKILL.md`](skills/setup-abvgames/SKILL.md):
it asks for your domain and VPS, explains each step, checks with you before it
touches the server, and finishes with you signing in as the admin.

## What's inside

| Folder | What it is |
| --- | --- |
| `abvgames/` | The app on the laptop: play every game, build new ones, change old ones, put them on the website |
| `abvserver/` | The multiplayer server: passkey or Nostr-key sign-in, invites, rooms; plus the VPS setup script |
| `carland/` | **Car Soccer**: 2 vs 2 soccer with cars, against robots or friends online |
| `pocketchess/` | **Pocket Chess**: 3D chess online, against a robot, or on one screen |
| `crazyeights/` | **Crazy Eights**: the card game for 2 to 4 players, online or against robots |
| `pigeonparkour/` | **Pigeon Parkour**: a pigeon hops across clouds and dodges crows |
| `hideseek/` | **School Hide & Seek**: seek or hide in a blocky school |
| `cobbler/` | **Cobbler 1500**: village life in the year 1500 |
| `grainfall/` | **Grainfall**: a falling-sand sandbox (Qt/C++ desktop app) |
| `hattrick/` | **Hat Trick Chess**: chess with robots in hats (Qt/C++ desktop app) |
| `docs/` | [How it works](docs/how-it-works.md) and [setting it up by hand](docs/setup.md) |
| `skills/` | Step-by-step instructions for coding agents |
| `CLAUDE.md` | The rules the coding agent follows when it builds or changes a game |

Each game folder has its own README. On the laptop every folder is its own
git repo; this repo merges them, with their history, and
`abvgames/bin/unpack` splits a clone back apart.
