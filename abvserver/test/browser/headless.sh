#!/bin/sh
# Starts a hidden (headless) Chromium playing a game, for testing without a
# screen: it works while the laptop is locked, and never pops up a window.
#
#   PID=$(test/browser/headless.sh <debug port> <key name> <game folder>)
#   node test/browser/cdp.mjs <debug port> eval '<javascript>'     # run JS in the page
#   node test/browser/cdp.mjs <debug port> shot out.png            # screenshot the page
#   kill $PID
#
# <key name> picks the player: each name gets its own throwaway key in the
# browser's profile folder, so several hidden browsers can play each other and
# never touch the real player key. Use names nobody else is using.
set -eu
PORT="$1"; NAME="$2"; DIR="$(CDPATH= cd -- "$3" && pwd)"
PROFILE="${TMPDIR:-/tmp}/abv-headless-$PORT"
rm -rf "$PROFILE"; mkdir -p "$PROFILE"
KEYS="${TMPDIR:-/tmp}/abv-headless-keys"; mkdir -p "$KEYS"
[ -s "$KEYS/$NAME" ] || (umask 077; head -c 32 /dev/urandom | xxd -p -c 64 > "$KEYS/$NAME")
chromium --headless=new --user-data-dir="$PROFILE" --allow-file-access-from-files --disable-extensions --no-first-run \
  --remote-debugging-port="$PORT" --window-size=1280,800 --enable-unsafe-swiftshader --mute-audio \
  "file://$DIR/index.html#abvkey=$(cat "$KEYS/$NAME")&abvserver=${ABV_SERVER:-ws://127.0.0.1:4790/ws}" >/dev/null 2>&1 &
echo $!
