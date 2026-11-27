# How ABV Games works

```
 The laptop (the workshop)                         The VPS (the live website)
 ─────────────────────────                         ──────────────────────────
 ABVGames app                                      Caddy (HTTPS)
   kids ask for games and changes                   games.example.com  gallery, game pages
   Claude Code builds and tests them   ─Publish─►   play.example.com   the games
   the grown-up picks what goes live   (rsync/SSH)  games.example.com/ws     multiplayer server
                                                    games.example.com/admin  players page
```

## Two machines, two jobs

- **The laptop builds.** Building means running Claude Code and testing games
  in a browser, which needs a few GB of memory. The laptop has that; a $5 VPS
  does not.
- **The VPS serves.** The games are plain files (HTML, JavaScript, pictures),
  and the multiplayer server only passes small messages between players. A
  1 GB VPS handles that easily, and it keeps running when the laptop is off.

## Publishing

Every game is a git repo on the laptop, and every commit is a version. On a
game's page in ABVGames, *On the website* sends a chosen version to the VPS:
ABVGames takes the files straight from that commit (so half-finished work
never leaks out), builds the gallery, and copies it all with rsync over SSH.
The time machine can send an older version back if something breaks.

Where it goes is set in `~/.config/abvgames/website.json` on the laptop:

```json
{
  "ssh": "abv@games.example.com",
  "dir": "/srv/abvgames",
  "games": "https://games.example.com/",
  "play": "https://play.example.com/",
  "server": "wss://games.example.com/ws"
}
```

Without that file, ABVGames builds a preview you can open on the laptop.

## Who can do what

| | Anyone | Invited player | Admin |
| --- | --- | --- | --- |
| Play every game on the website | yes | yes | yes |
| Play friends online | can ask to join | yes | yes |
| Let players in, remove them | | | on the admin page |
| Change games, put them on the website | | | on the laptop |

- **No passwords.** On the website, players sign in with a **passkey** (Face
  ID, Touch ID or the device PIN). Games started on the laptop use a Nostr key
  file instead, because passkeys need a real web address.
- **Invite only.** A new passkey can only *ask to join*. The admin lets them
  in on `games.example.com/admin`.
- **Names are picked, not typed** ("BraveOtter"), and there is no chat.

## Why the games have their own address

The games are code a coding agent wrote from a kid's words. They run on
`play.example.com`, a different address from the gallery and the admin page,
so the browser keeps them apart: a game cannot read the admin page or act as
the admin. The multiplayer server also refuses admin commands from any page
that is not the admin page, even when the admin signs in inside a game.

## Models and usage

Each request in ABVGames picks its Claude model. *Auto* uses Fable 5.2 and
switches to Opus 5.5 when Fable's usage runs out. ABVGames shows how much of
the 5-hour and weekly Claude usage is left.
