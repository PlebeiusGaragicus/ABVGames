# ABV Games server

![The lobby every game gets](screenshot.png)

The "post office" for multiplayer ABV games. It signs players in, puts them in
rooms and passes their messages along. It never runs a game: the games stay
plain static web pages, and one player's device (the host) decides what happens.

It is one Node script with no npm packages. `abvserver/` is not a game, so it
has no `abvgames.json`.

## What it does

- **Sign-in with a key, not a password.** Every player has a Nostr key pair.
  The public half (`npub1…`) is who they are. The game signs a random
  challenge with the secret half (`nsec1…`) to prove it. Nothing secret is
  ever sent to the server.
- **Invite only.** A new key can sign in but can only *ask to join*. An admin
  lets them in from the admin page or the command line.
- **Names are picked, not typed.** A player name is two words from fixed lists
  ("BraveOtter") plus an emoji. There is no chat. So nobody can type something
  rude or private.
- **Rooms.** Make a room and share its 4-letter code, or press Quick match.
  Codes have no vowels, so they never spell a word.
- **Relay.** Whatever a player sends is passed to the others in the room.
- **Dropping out is fine.** A player who loses their connection keeps their
  seat for 45 seconds. If the host drops, another player becomes host.
- **Limits.** 8 players a room, 40 messages a second each, 16 KB a message.

## Run it on this computer

Nothing to do: every multiplayer game's launcher runs `bin/abvserver local`,
which starts the server if it is not running. On this computer it is open to
everyone (no invite needed) until you write a `config.json`.

```sh
bin/abvserver start        # run in the background, invite only unless config.json says open
bin/abvserver status
bin/abvserver stop
bin/abvserver log
node test/core.test.js && node test/server.test.js    # the tests
demo/bin/demo                      # Tap Race, the smallest example game
ABV_PLAYER=2 demo/bin/demo         # a second player on the same computer
```

Data (members, requests, settings) lives in `~/.local/share/abvserver/`.
This computer's player key is `~/.config/abvgames/player.key`; `bin/abvserver
whoami` shows its npub.

## Letting players in

```sh
bin/abvserver admin me             # make this computer's player an admin (first time)
bin/abvserver adminpage            # open the admin page, already signed in
bin/abvserver list                 # who is asking, who is a member, which rooms are open
bin/abvserver approve BraveOtter   # let in someone who asked (name, npub, or start of their id)
bin/abvserver invite npub1…        # add someone before they ask
bin/abvserver remove BraveOtter
bin/abvserver block npub1…
```

The admin page is at `/admin` on the server. An admin signs in there with
their own key (paste the nsec, or use a Nostr browser extension). The key stays
in that browser tab only.

## Settings

`config.json` in the data folder. Everything is optional.

| Setting | Default | What it does |
| --- | --- | --- |
| `name` | `"ABV Games"` | Shown in the lobby |
| `port`, `host` | `4790`, `127.0.0.1` | Where it listens. Keep it on localhost behind Caddy or nginx |
| `open` | `false` | `true` lets every key in without an invite |
| `admins` | `[]` | npubs that are always admins |
| `games` | `"*"` | List of game ids this server will host |
| `origins` | `"*"` | List of web addresses allowed to connect |
| `trustProxy` | `false` | `true` behind a reverse proxy, to see real IP addresses |
| `maxPlayers` | `8` | Biggest room |

## Add multiplayer to a game

1. Copy `client/abv-core.js`, `client/abv-net.js` and `client/abv-lobby.js`
   into the game's `vendor/`.
2. Make the game's launcher two lines that call `bin/play` (see `demo/bin/demo`).
   It hands the game the player key and the server address.
3. In the game:

   ```js
   import { AbvNet } from './vendor/abv-net.js';
   import { AbvLobby } from './vendor/abv-lobby.js';

   const net = new AbvNet({ game: 'mygame' });
   const lobby = new AbvLobby(net, { title: 'My Game', min: 2, max: 4,
     onStart: room => startGame(room), onBack: () => showMenu() });
   lobby.open();

   net.on('msg', (data, from) => { /* a message from player `from` */ });
   net.on('room', (room, why, who) => { /* join, away, back, gone, host changes */ });
   net.send({ anything: 'JSON' });          // to everyone else
   net.send({ move: 'e4' }, net.room.host); // to one player
   ```

The pattern that works: the **host keeps the whole game state**. Other players
send the host what they want to do, the host checks it and sends the new state
to everyone. If the host changes, the new host carries on from the last state
it saw. `demo/index.html` does this in 30 lines.

## Messages

Everything is JSON text over a WebSocket at `/ws`.

| From | Message | Meaning |
| --- | --- | --- |
| server | `challenge` | A random string to sign |
| client | `auth` | A signed Nostr event, kind 22242, with the challenge in a tag |
| server | `welcome` | You are a member: your id, name, avatar |
| server | `pending` | You are not a member yet |
| client | `request` | Ask to join: name, avatar, a short note for the admin |
| client | `profile` | Change name or avatar |
| client | `create`, `join`, `quick`, `leave` | Rooms. Each is answered with `ok` or `error` |
| client | `lock` | Host only: no new players (the game has started) |
| server | `room` | The room now: host, players, who is away, and why it changed |
| client / server | `msg` | Game data, passed on untouched |
| client | `admin` | Admins only: list, approve, deny, invite, remove, block |

## Put it on a VPS

`deploy/` has a systemd unit, a Caddy and an nginx snippet, and an example
`config.json`. `bin/deploy user@host` runs the tests, copies the files and
restarts the service; its first lines list the one-time setup. Then give the
games the address:

```sh
echo wss://api.example.com/ws > ~/.config/abvgames/server
```

On the VPS, the commands need the data folder:
`sudo -u abv ABV_DATA=/var/lib/abvserver node /opt/abvserver/server/server.js list`

## Not built yet

- **Keys in the browser for web-hosted games.** When games move to a website,
  every game on the same address can read the same browser storage, so a
  rogue game could copy a player's secret key. The site should keep the key
  and hand each game a short-lived pass instead. On this computer each game
  gets the key from the launcher and has its own browser profile.
- **QR codes** for moving a key to another device. For now, the lobby's
  "My key" screen shows the nsec to copy.
- **Cheat proofing.** The host's device is trusted. Fine for friends.
- The key maths is plain JavaScript and not hardened against timing attacks.
