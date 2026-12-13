#!/bin/sh

set -eu

# Development: pasang dependensi PHP otomatis saat composer.lock berubah
# (vendor berada di named volume, bukan di image maupun host).
if [ "${COMPOSER_AUTO_INSTALL:-false}" = "true" ] && [ -f composer.lock ]; then
    lock_hash="$(md5sum composer.lock | cut -d' ' -f1)"

    if [ ! -f vendor/autoload.php ] || [ "$(cat vendor/.composer-lock-hash 2>/dev/null || true)" != "$lock_hash" ]; then
        echo "composer.lock berubah, menjalankan composer install..."
        composer install --no-interaction --prefer-dist --no-scripts
        composer dump-autoload --no-interaction
        php artisan package:discover --ansi
        echo "$lock_hash" > vendor/.composer-lock-hash
    fi
fi

if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
    attempt=1

    until php -r '
        $connection = new PDO(
            sprintf(
                "pgsql:host=%s;port=%s;dbname=%s",
                getenv("DB_HOST") ?: "postgres",
                getenv("DB_PORT") ?: "5432",
                getenv("DB_DATABASE") ?: "buku_tamu",
            ),
            getenv("DB_USERNAME") ?: "buku_tamu",
            getenv("DB_PASSWORD") ?: "",
            [PDO::ATTR_TIMEOUT => 2],
        );
    ' >/dev/null 2>&1; do
        if [ "$attempt" -ge 30 ]; then
            echo "Database is not reachable after 30 attempts." >&2
            exit 1
        fi

        attempt=$((attempt + 1))
        sleep 2
    done

    php artisan migrate --force --no-interaction
fi

if [ "${OPTIMIZE_APP:-false}" = "true" ]; then
    php artisan optimize --no-interaction
fi

# Prod: bangun cache indeks wajah sekali saat start (hanya di service yang menjalankan migrasi).
if [ "${RUN_MIGRATIONS:-false}" = "true" ]; then
    php artisan faces:warm --no-interaction || true
fi

exec "$@"
