#!/bin/sh
# Server development: Octane (FrankenPHP) + pemantau perubahan kode.
#
# Watcher bawaan FrankenPHP bergantung pada inotify, yang tidak menerima event
# dari bind mount Podman machine (macOS/Windows). Skrip ini memeriksa mtime
# secara berkala lalu menjalankan `octane:reload` saat ada file PHP berubah,
# sehingga perubahan langsung berlaku tanpa build ulang.
set -eu

PORT="${APP_CONTAINER_PORT:-26026}"
INTERVAL="${DEV_WATCH_INTERVAL:-2}"
STAMP=/tmp/.octane-watch-stamp

php artisan octane:frankenphp \
    --host=0.0.0.0 \
    --port="$PORT" \
    --caddyfile=/app/docker/Caddyfile &
server=$!

trap 'kill "$server" 2>/dev/null || true' TERM INT

touch "$STAMP"

(
    while kill -0 "$server" 2>/dev/null; do
        sleep "$INTERVAL"

        changed="$(find app bootstrap config database routes resources/views lang -type f -name '*.php' -newer "$STAMP" 2>/dev/null | head -n 1)"

        if [ -n "$changed" ]; then
            touch "$STAMP"
            echo "[dev-watch] perubahan terdeteksi: $changed, memuat ulang worker..."
            php artisan octane:reload >/dev/null 2>&1 || true
        fi
    done
) &

wait "$server"
