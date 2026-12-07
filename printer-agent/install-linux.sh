#!/usr/bin/env bash
# Pasang agent sebagai service systemd (jalan otomatis saat boot). Jalankan: sudo ./install-linux.sh
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$(command -v node || true)"

if [ -z "$NODE" ]; then
    echo "Node.js (>= 18) belum terpasang." >&2
    exit 1
fi

if [ "$(id -u)" -ne 0 ]; then
    echo "Jalankan dengan sudo." >&2
    exit 1
fi

cat > /etc/systemd/system/buku-tamu-printer.service <<UNIT
[Unit]
Description=Agent printer antrean Buku Tamu
After=network-online.target cups.service
Wants=network-online.target

[Service]
ExecStart=$NODE $DIR/agent.js
WorkingDirectory=$DIR
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable --now buku-tamu-printer.service
echo "Service terpasang. Log: journalctl -u buku-tamu-printer -f"
