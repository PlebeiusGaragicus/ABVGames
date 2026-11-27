#!/bin/bash
# One-time setup of a Debian 12 or Ubuntu 24.04 VPS for ABV Games. The VPS
# may already run other websites: their Caddy config, firewall and programs
# are left alone. ABV Games gets its own Caddy file in /etc/caddy/conf.d/.
# Run it as root on the VPS, from the dev laptop:
#
#   ssh root@<vps> 'bash -s' -- example.com play.example.com < abvserver/deploy/setup-vps.sh
#
# The first name is the gallery, the second is where the games are served.
# Both must already point at the VPS in DNS, and the second must be under the
# first (play.example.com) or both under one domain (games.example.com and
# play.example.com). That shared domain is what passkeys are tied to.
#
# What it does:
#   - installs Caddy (web server, gets HTTPS certificates by itself), Node.js and
#     rsync, unless they are there already
#   - adds 1 GB of swap (small VPS plans need it)
#   - makes a user "abv" who owns the website files and runs the game server,
#     and lets the root SSH keys log in as abv too
#   - writes /etc/caddy/conf.d/abvgames.caddy for the two names (and adds one
#     "import conf.d/*.caddy" line to the main Caddyfile if it has none), the
#     game server's config and a systemd user service for it
#   - opens HTTP and HTTPS if a firewall (ufw) is on; it never turns one on
# It is safe to run again; it rewrites only the files it owns. If Caddy does
# not accept the new config, the old one is put back.
set -euo pipefail
GAMES="${1:?Usage: setup-vps.sh <gallery name, like games.example.com> <games name, like play.example.com>}"
PLAY="${2:?Usage: setup-vps.sh <gallery name> <games name>}"
PORT="${ABV_PORT:-4790}"
case "$PLAY" in
  *."$GAMES") RP="$GAMES" ;;                     # abvgames.online + play.abvgames.online
  *) RP="${GAMES#*.}"
     case "$PLAY" in *."$RP") ;; *) echo "$PLAY and $GAMES must share one domain." >&2; exit 1 ;; esac ;;
esac
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }

echo "== packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
need=""
command -v caddy >/dev/null || need="$need caddy"
command -v node >/dev/null || need="$need nodejs"
command -v rsync >/dev/null || need="$need rsync"
command -v curl >/dev/null || need="$need curl"
[ -z "$need" ] || apt-get install -y -q $need
systemctl list-unit-files caddy.service >/dev/null 2>&1 || { echo "Caddy is installed but not as the caddy service. Set it up by hand (see the end of this script)." >&2; exit 1; }
if ss -ltnp | grep -q ":$PORT "; then
  ss -ltnp | grep ":$PORT " | grep -q node || { echo "Port $PORT is taken by something else. Run again with ABV_PORT=<free port>." >&2; exit 1; }
fi
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 18 ? 0 : 1)' || { echo "Node.js 18 or newer is needed." >&2; exit 1; }

echo "== swap"
if ! swapon --show | grep -q .; then
  fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== user abv"
id abv >/dev/null 2>&1 || useradd --create-home --shell /bin/bash abv
install -d -m 700 -o abv -g abv /home/abv/.ssh
if [ -s /root/.ssh/authorized_keys ]; then
  cat /root/.ssh/authorized_keys >> /home/abv/.ssh/authorized_keys
  sort -u -o /home/abv/.ssh/authorized_keys /home/abv/.ssh/authorized_keys
  chown abv:abv /home/abv/.ssh/authorized_keys && chmod 600 /home/abv/.ssh/authorized_keys
fi
install -d -m 755 -o abv -g abv /srv/abvgames /srv/abvgames/games /srv/abvgames/play /home/abv/abvserver
[ -e /srv/abvgames/games/index.html ] || echo '<!doctype html><meta charset="utf-8"><title>ABV Games</title><p>Coming soon.</p>' > /srv/abvgames/games/index.html
loginctl enable-linger abv

echo "== game server config"
DATA=/home/abv/.local/share/abvserver
install -d -m 700 -o abv -g abv /home/abv/.local /home/abv/.local/share "$DATA"
cat > "$DATA/config.json" <<EOF
{
  "name": "ABV Games",
  "port": $PORT,
  "open": false,
  "trustProxy": true,
  "origins": ["https://$GAMES", "https://$PLAY", "null"],
  "adminOrigins": ["https://$GAMES"],
  "passkey": { "rpId": "$RP", "origins": ["https://$GAMES", "https://$PLAY"] }
}
EOF
chown abv:abv "$DATA/config.json" && chmod 600 "$DATA/config.json"
install -d -o abv -g abv /home/abv/.config /home/abv/.config/systemd /home/abv/.config/systemd/user
cat > /home/abv/.config/systemd/user/abvserver.service <<'EOF'
[Unit]
Description=ABV Games multiplayer server
After=network-online.target

[Service]
ExecStart=/usr/bin/node %h/abvserver/server/server.js serve
Restart=always
RestartSec=2
MemoryMax=300M

[Install]
WantedBy=default.target
EOF
chown abv:abv /home/abv/.config/systemd/user/abvserver.service

echo "== Caddy"
install -d /etc/caddy/conf.d
SNIP=/etc/caddy/conf.d/abvgames.caddy
BACKUP="$(mktemp -d)"
cp -a /etc/caddy/Caddyfile "$BACKUP/" 2>/dev/null || true
[ -e "$SNIP" ] && cp -a "$SNIP" "$BACKUP/"
cat > "$SNIP" <<EOF
# Written by abvserver/deploy/setup-vps.sh

# The gallery, the admin page and the game server.
$GAMES {
	encode zstd gzip
	@server path /ws /admin /admin.js /abv-core.js /abv-net.js /abv-lobby.js
	handle @server {
		reverse_proxy 127.0.0.1:$PORT
	}
	handle {
		root * /srv/abvgames/games
		file_server
		header Cache-Control "no-cache"
	}
	header {
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
		-Server
	}
}

# The games themselves, on their own address so a game can never reach the
# admin pages' sign-in.
$PLAY {
	encode zstd gzip
	root * /srv/abvgames/play
	file_server
	header {
		Cache-Control "no-cache"
		X-Content-Type-Options nosniff
		-Server
	}
}
EOF
touch /etc/caddy/Caddyfile
grep -Eq '^[[:space:]]*import[[:space:]]+(/etc/caddy/)?conf\.d/' /etc/caddy/Caddyfile || printf '\n# ABV Games (and any other site files in conf.d)\nimport conf.d/*.caddy\n' >> /etc/caddy/Caddyfile
if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>"$BACKUP/err"; then
  cat "$BACKUP/err" >&2
  cp -a "$BACKUP/Caddyfile" /etc/caddy/Caddyfile 2>/dev/null || true
  if [ -e "$BACKUP/abvgames.caddy" ]; then cp -a "$BACKUP/abvgames.caddy" "$SNIP"; else rm -f "$SNIP"; fi
  echo "Caddy did not accept the new config, so the old one is back. Nothing else changed in Caddy." >&2
  exit 1
fi
systemctl enable --now caddy >/dev/null 2>&1 || true
systemctl reload caddy

echo "== firewall"
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then
  ufw allow 80/tcp >/dev/null && ufw allow 443 >/dev/null && echo "opened 80 and 443 in ufw"
else
  echo "no active ufw firewall; nothing changed (make sure ports 80 and 443 are open)"
fi

echo
echo "Done. Next, from the dev laptop:"
echo "  abvserver/bin/deploy abv@$GAMES      (sends the game server and starts it)"
echo "  then set up ~/.config/abvgames/website.json and press Put on the website in ABVGames"
