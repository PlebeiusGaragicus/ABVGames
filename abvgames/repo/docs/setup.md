# Setting up ABV Games by hand

A coding agent can do all of this for you (see the README). These are the same
steps, for doing it yourself or checking what the agent did. Replace
`example.com` with your domain and `203.0.113.7` with your VPS's address.

## What you need

- **A domain**, where you can add DNS records.
- **A VPS** running Debian 12 or Ubuntu 24.04. The smallest plan (1 CPU, 1 GB)
  is enough, and it can be one that already runs other websites: the setup
  adds its own Caddy file and leaves the rest alone. Your laptop's SSH key
  must be able to log in as root.
- **A laptop** for building games: Linux with Node.js 20+, git, rsync,
  Chromium and [Claude Code](https://claude.com/claude-code) (signed in). It
  was built on Omarchy (Arch Linux with Hyprland). On another system the
  builder, the website and the server all work; the parts that open game
  windows and take screenshots of them use Linux tools (`chromium`,
  `hyprctl`, `grim`) and need small changes, which a coding agent can make.

## 1. The workshop on the laptop

```sh
git clone https://github.com/PlebeiusGaragicus/ABVGames.git /tmp/abv-clone
/tmp/abv-clone/abvgames/bin/unpack /tmp/abv-clone ~/Games
~/Games/abvgames/bin/install      # puts ABVGames in the app launcher (Omarchy)
~/Games/abvgames/bin/abvgames     # or just run it
```

`unpack` gives every game its own git repo, which ABVGames needs.

## 2. DNS

Add two records pointing at the VPS (and two AAAA records if it has IPv6):

| Name | Type | Value |
| --- | --- | --- |
| `example.com` | A | `203.0.113.7` |
| `play.example.com` | A | `203.0.113.7` |

You can also use names under a domain you already have, like
`games.example.com` and `play.example.com`.

Wait until `dig +short example.com` and `dig +short play.example.com`
both print the address. Caddy needs that to get HTTPS certificates.

## 3. The VPS

```sh
ssh root@203.0.113.7 'bash -s' -- example.com play.example.com < ~/Games/abvserver/deploy/setup-vps.sh
~/Games/abvserver/bin/deploy abv@example.com
```

The first command installs Caddy and Node.js if they are missing, adds swap
and a user called `abv`, and writes `/etc/caddy/conf.d/abvgames.caddy` plus
one `import conf.d/*.caddy` line in the main Caddyfile if it has none. Other
sites on the server are not touched, and if Caddy rejects the new config the
old one is put back (read the script first; it is short). If port 4790 is
taken, run it with `ABV_PORT=<free port>` in front of `bash -s`.
The second sends the multiplayer server and starts it. Run it again whenever
`abvserver/` changes.

## 4. Publishing from the laptop

Create `~/.config/abvgames/website.json`:

```json
{
  "ssh": "abv@example.com",
  "dir": "/srv/abvgames",
  "games": "https://example.com/",
  "play": "https://play.example.com/",
  "server": "wss://example.com/ws"
}
```

Then in ABVGames, open a game and press **Put it on the website**. Open
`https://example.com/` to see it.

## The laptop is developer mode

ABVGames on the laptop is where games are built, changed and published.
Everyone else plays on the website. Multiplayer works on the laptop too:

- By default the laptop's games use a game server on the laptop itself, open
  to anyone on that computer (`ABV_PLAYER=2 bin/<game>` opens a second
  player), so you can test online play without the website.
- To play with people on the website instead, point the laptop at the real
  server and invite the laptop's player key:

  ```sh
  echo wss://example.com/ws > ~/.config/abvgames/server
  ssh abv@example.com abvserver/bin/abvserver invite $(~/Games/abvserver/bin/abvserver whoami | grep -o 'npub1[a-z0-9]*')
  ```

## 5. The first admin

1. Open `https://example.com/admin` and press **Make a passkey for a
   new admin**.
2. The page shows a command. Run it on the VPS:
   `ssh abv@example.com abvserver/bin/abvserver admin passkey:pk…`
3. The page turns into the admin page. People who ask to join online play
   show up there.

## 6. Your own GitHub copy (optional)

Fork the repo, then on the laptop:

```sh
echo git@github.com:<you>/ABVGames.git > ~/.config/abvgames/publish-remote
~/Games/abvgames/bin/publish
```

## Checking and fixing

| Check | Command |
| --- | --- |
| Is the game server running? | `ssh abv@example.com systemctl --user status abvserver` |
| Its log | `ssh abv@example.com journalctl --user -u abvserver -n 50` |
| Players and rooms | `ssh abv@example.com abvserver/bin/abvserver list` |
| Web server log | `ssh root@203.0.113.7 journalctl -u caddy -n 50` |
| Did the last publish work? | the *On the website* panel in ABVGames |
