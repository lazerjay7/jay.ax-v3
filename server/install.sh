#!/usr/bin/env bash
# Installs or updates the server's half of the admin page. Run it on the server, from this folder: sudo ./install.sh
# Copies everything to where only root can change it, so deploying the site can't change what runs as root.
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Run this with sudo."; exit 1; }
[ -f /etc/site-panel/sites.json ] || [ -f sites.local.json ] || { echo "Copy sites.example.json to sites.local.json and fill it in first."; exit 1; }

install -d -m 755 /usr/local/lib/site-panel /etc/site-panel /var/lib/site-panel
install -d -m 2750 -g ubuntu /var/lib/site-panel/public # everything in it can be read by ubuntu's group, and nobody else
install -m 755 collect.py request.py deploy.py restart.py /usr/local/lib/site-panel/
if [ -f sites.local.json ]; then
	python3 -I -m json.tool sites.local.json >/dev/null
	install -m 644 sites.local.json /etc/site-panel/sites.json
fi
install -m 644 site-panel.service site-panel-request.socket site-panel-request@.service site-deploy@.service site-restart@.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet site-panel.service site-panel-request.socket
systemctl restart site-panel.service site-panel-request.socket
echo "Installed. See how it's doing with: systemctl status site-panel"
