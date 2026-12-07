# syntax=docker/dockerfile:1

FROM dunglas/frankenphp:1.13.3-php8.4.27 AS php-base

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/* \
    && install-php-extensions \
        pdo_pgsql \
        pgsql \
        redis \
        pcntl \
        intl \
        bcmath \
        gd \
        zip \
        opcache

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/entrypoint.sh /usr/local/bin/docker-entrypoint
COPY docker/php.ini /usr/local/etc/php/conf.d/zz-buku-tamu.ini

RUN chmod +x /usr/local/bin/docker-entrypoint

WORKDIR /app

FROM php-base AS vendor

# Hanya untuk proses build (package:discover/wayfinder butuh APP_KEY). Nilai asli
# aplikasi tidak ditanam di image: dibaca saat runtime dari file .env (env_file).
ARG BUILD_APP_KEY=base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=
ENV APP_ENV=production
ENV APP_KEY=${BUILD_APP_KEY}

COPY composer.json composer.lock ./
RUN composer install \
    --no-dev \
    --no-interaction \
    --prefer-dist \
    --optimize-autoloader \
    --no-scripts

COPY . .

RUN composer dump-autoload --no-dev --optimize --no-interaction \
    && php artisan package:discover --ansi \
    && php artisan wayfinder:generate --with-form --skip-database

FROM node:24-bookworm-slim AS assets

WORKDIR /app

COPY package.json package-lock.json .npmrc pnpm-workspace.yaml ./
RUN npm ci

COPY resources ./resources
COPY public ./public
COPY vite.config.ts tsconfig.json components.json ./

COPY --from=vendor /app/resources/js/actions ./resources/js/actions
COPY --from=vendor /app/resources/js/routes ./resources/js/routes
COPY --from=vendor /app/resources/js/wayfinder ./resources/js/wayfinder

# Nilai VITE_* disuplai compose dari file .env (build args), tanpa nilai bawaan.
ARG VITE_APP_NAME
ARG VITE_REVERB_APP_KEY
ARG VITE_REVERB_HOST
ARG VITE_REVERB_PORT
ARG VITE_REVERB_SCHEME

ENV VITE_APP_NAME=${VITE_APP_NAME}
ENV VITE_REVERB_APP_KEY=${VITE_REVERB_APP_KEY}
ENV VITE_REVERB_HOST=${VITE_REVERB_HOST}
ENV VITE_REVERB_PORT=${VITE_REVERB_PORT}
ENV VITE_REVERB_SCHEME=${VITE_REVERB_SCHEME}
ENV SKIP_WAYFINDER=true

RUN npm run build

FROM php-base AS production

# APP_ENV, APP_DEBUG, dan konfigurasi lain dibaca dari .env saat runtime.
ENV XDG_CONFIG_HOME=/tmp/caddy/config
ENV XDG_DATA_HOME=/tmp/caddy/data

COPY . .
COPY --from=vendor /app/vendor ./vendor
COPY --from=vendor /app/vendor/laravel/octane/src/Commands/stubs/frankenphp-worker.php ./public/frankenphp-worker.php
COPY --from=assets /app/public/build ./public/build

RUN mkdir -p \
        bootstrap/cache \
        storage/app/private \
        storage/app/public \
        storage/framework/cache/data \
        storage/framework/sessions \
        storage/framework/views \
        storage/logs \
        /tmp/caddy/config \
        /tmp/caddy/data \
    && chown -R www-data:www-data \
        bootstrap/cache \
        storage \
        /tmp/caddy

USER www-data

EXPOSE 26026

ENTRYPOINT ["docker-entrypoint"]
CMD ["php", "artisan", "octane:frankenphp", "--host=0.0.0.0", "--port=26026", "--caddyfile=/app/docker/Caddyfile", "--workers=auto", "--max-requests=500"]

FROM php-base AS development

# APP_ENV, APP_DEBUG, dan konfigurasi lain dibaca dari .env saat runtime.
ENV COMPOSER_ALLOW_SUPERUSER=1

COPY composer.json composer.lock ./
RUN composer install \
    --no-interaction \
    --prefer-dist \
    --no-scripts \
    --no-autoloader

COPY . .

RUN composer dump-autoload --no-interaction

EXPOSE 26026

ENTRYPOINT ["docker-entrypoint"]
CMD ["sh", "/app/docker/dev-server.sh"]
