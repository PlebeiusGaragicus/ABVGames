---
name: setup-abvgames
description: Set up a person's own ABV Games (kids' vibe-coded game workshop, public games website and multiplayer server) from this repo. Use when someone gives you this repo's URL and asks to set it up, install it, host it, or put their games online with a domain and a VPS.
---

# Setting up ABV Games

You are helping a person (often a parent) run their own ABV Games: a laptop
where kids build games with Claude Code, and a website on their own domain
where anyone can play the games and invited players can play together online.
Read `docs/how-it-works.md` first. `docs/setup.md` has the same steps for a
human, and is the reference for exact commands.

## How to work

- Explain each step in one or two plain sentences before you do it.
- Ask before anything that costs money, changes DNS, or touches the server,
  and show the command you will run. Never guess a domain or an address.
- You can read and run everything on the laptop yourself. The VPS you reach
  with SSH. DNS and buying a VPS or a domain are done by the person, in their
  provider's website: tell them exactly what to click and type.
- Check each step worked before the next one. If something fails, read the
  error, fix it, and tell the person in one sentence what happened.

## Step 0: what they have

Ask for, and write down:

1. **The domain** (for example `example.com`), and which names to use. The
   default is `<domain>` for the gallery and `play.<domain>` for the
   games. Both must be under the same domain.
2. **The VPS**: its IP address, and that it runs Debian 12 or Ubuntu 24.04. If
   they have none, suggest the smallest plan from any provider (1 CPU, 1 GB,
   about $5 a month), with their laptop's SSH key added when it is created.
   `cat ~/.ssh/id_ed25519.pub` shows the key; make one with
   `ssh-keygen -t ed25519` if it is missing.
3. **The laptop**: run `uname -a`, `node --version` (20 or newer), `git`,
   `rsync`, `chromium --version`, `claude --version`. Install what is missing,
   with their OK. On anything other than Linux, the builder, website and
   server work, but the scripts that open game windows (`bin/<game>`,
   `abvserver/bin/play`) call `chromium`, and screenshots of game windows use
   `hyprctl` and `grim`. Adapt those for their system and tell them.

## Step 1: the workshop on the laptop

Clone this repo to a temporary folder, then split it into the workshop folder
(the default is `~/Games`):

```sh
git clone <repo url> /tmp/abv-clone
/tmp/abv-clone/abvgames/bin/unpack /tmp/abv-clone ~/Games
```

Every game becomes its own git repo, which ABVGames needs. Start ABVGames with
`~/Games/abvgames/bin/abvgames` (`bin/install` adds it to the app launcher on
Omarchy). Check that its window shows the games.

## Step 2: DNS

Ask them to add an **A record** for each of the two names, pointing at the VPS
address (and AAAA records if the VPS has IPv6). Then wait until both resolve:

```sh
dig +short example.com
dig +short play.example.com
```

Both must print the VPS address before Step 3, or HTTPS certificates fail.

## Step 3: the VPS

1. `ssh root@<ip> true` must work without a password. If it doesn't, fix the
   SSH key first.
2. Ask whether the VPS already runs other websites or services. If it does,
   look first: `ssh root@<ip> 'cat /etc/caddy/Caddyfile; ls /etc/caddy; ss -ltnp'`.
   The script only adds `/etc/caddy/conf.d/abvgames.caddy` and one import
   line, puts the old config back if Caddy rejects the new one, never turns a
   firewall on, and needs port 4790 free (or `ABV_PORT=<port>` in front of
   `bash -s`). If Caddy there runs in Docker or another web server owns ports
   80 and 443, stop and work out a plan with the person instead.
3. Read `abvserver/deploy/setup-vps.sh` and summarise what it does for the
   person. Then, with their OK:

   ```sh
   ssh root@<ip> 'bash -s' -- example.com play.example.com < ~/Games/abvserver/deploy/setup-vps.sh
   ~/Games/abvserver/bin/deploy abv@example.com
   ```

4. Check: `curl -sI https://example.com/` answers (a "Coming soon" page
   until the first publish), and `curl -s https://example.com/admin`
   returns HTML.

## Step 4: publishing

Write `~/.config/abvgames/website.json` (the format is in `docs/setup.md`)
with their names. In ABVGames, open a game and press **Put it on the website**,
or ask which games they want online. Check the *On the website* panel says it
worked, then open `https://example.com/` together. Desktop-only games
(`"kind": "native"`) cannot go on the website.

## Step 5: the first admin

The admin is the person, signed in with a passkey:

1. They open `https://example.com/admin` on the device they will use
   most (a phone is fine) and press **Make a passkey for a new admin**.
2. The page shows a command like `abvserver admin passkey:pk…`. Run it for
   them: `ssh abv@example.com abvserver/bin/abvserver admin passkey:pk…`
3. The page turns into the admin page by itself. Explain: kids who press
   *Play online* in a game make a passkey and *ask to join*; the request shows
   up here, and **Let in** lets them play.

## Step 6: finish

- Optional: `echo wss://example.com/ws > ~/.config/abvgames/server`
  lets the laptop's games join online games with players on the website.
- Optional: their own GitHub copy: fork the repo, then
  `echo <their repo url> > ~/.config/abvgames/publish-remote` and
  `~/Games/abvgames/bin/publish`.
- Tell them, in a few lines: how kids make and change games (ABVGames on the
  laptop, the *Change it* button), how a game goes on the website, how to let
  players in, and that `docs/setup.md` has a "Checking and fixing" table.
