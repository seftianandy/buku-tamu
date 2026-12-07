#!/usr/bin/env bash
# Pasang agent sebagai LaunchAgent (jalan otomatis saat login). Jalankan: ./install-macos.sh
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
NODE="$(command -v node || true)"
LABEL="com.bukutamu.printer"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"

if [ -z "$NODE" ]; then
    echo "Node.js (>= 18) belum terpasang." >&2
    exit 1
fi

mkdir -p "$HOME/Library/LaunchAgents"

cat > "$PLIST" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key><string>$LABEL</string>
    <key>ProgramArguments</key>
    <array><string>$NODE</string><string>$DIR/agent.js</string></array>
    <key>WorkingDirectory</key><string>$DIR</string>
    <key>RunAtLoad</key><true/>
    <key>KeepAlive</key><true/>
    <key>StandardOutPath</key><string>$HOME/Library/Logs/buku-tamu-printer.log</string>
    <key>StandardErrorPath</key><string>$HOME/Library/Logs/buku-tamu-printer.log</string>
</dict>
</plist>
XML

launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
echo "Service terpasang. Log: tail -f ~/Library/Logs/buku-tamu-printer.log"
