#!/bin/bash
# One-time setup of a fresh Debian 12 or Ubuntu 24.04 VPS for ABV Games.
# Run it as root on the VPS, from the dev laptop:
#
#   ssh root@<vps> 'bash -s' -- games.example.com play.example.com < abvserver/deploy/setup-vps.sh
#
# The two names must already point at the VPS in DNS, and both must sit under
# the same domain (games.example.com and play.example.com share example.com,
# which is what passkeys are tied to).
#
# What it does:
#   - installs Caddy (web server, gets HTTPS certificates by itself), Node.js and rsync
#   - adds 1 GB of swap (small VPS plans need it)
#   - makes a user "abv" who owns the website files and runs the game server,
#     and lets the root SSH keys log in as abv too
#   - writes the Caddy config for the two names, the game server's config and
#     a systemd user service for it
#   - opens only SSH, HTTP and HTTPS in the firewall
# It is safe to run again; it rewrites the configs it owns.
set -euo pipefail
GAMES="${1:?Usage: setup-vps.sh <gallery name, like games.example.com> <games name, like play.example.com>}"
PLAY="${2:?Usage: setup-vps.sh <gallery name> <games name>}"
RP="${GAMES#*.}"
case "$PLAY" in *."$RP") ;; *) echo "$PLAY is not under $RP. Both names must share one domain." >&2; exit 1 ;; esac
[ "$(id -u)" = 0 ] || { echo "Run this as root." >&2; exit 1; }

echo "== packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -y -q caddy nodejs rsync ufw curl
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
cat > /etc/caddy/Caddyfile <<EOF
# Written by abvserver/deploy/setup-vps.sh

# The gallery, the admin page and the game server.
$GAMES {
	encode zstd gzip
	@server path /ws /admin /admin.js /abv-core.js /abv-net.js /abv-lobby.js
	handle @server {
		reverse_proxy 127.0.0.1:4790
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
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
systemctl enable --now caddy >/dev/null 2>&1 || true
systemctl reload caddy

echo "== firewall"
ufw allow OpenSSH >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443 >/dev/null
ufw --force enable >/dev/null

echo
echo "Done. Next, from the dev laptop:"
echo "  abvserver/bin/deploy abv@$GAMES      (sends the game server and starts it)"
echo "  then set up ~/.config/abvgames/website.json and press Put on the website in ABVGames"
