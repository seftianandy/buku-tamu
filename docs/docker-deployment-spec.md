# Spesifikasi Deployment Docker/Podman Buku Tamu

## Tujuan

Menjalankan aplikasi Laravel Buku Tamu sebagai stack container yang dapat dijalankan dengan Podman, menggunakan image multi-stage, Laravel Octane dengan FrankenPHP PHP 8.4.27, PostgreSQL, Redis, dan Laravel Reverb untuk komunikasi realtime. Frontend memakai React mengikuti struktur resmi `laravel/react-starter-kit`.

## Ringkasan Arsitektur

```
Browser
  |
  | HTTP + WebSocket :26026
  v
+-----------------------------+
| app (Octane + FrankenPHP)   |
| Caddyfile                   |
|   /app*, /apps* -> reverb   |
|   lainnya       -> Laravel  |
+--------+----------+---------+
         |          |
         |          +-------------------+
         v                              v
+----------------+            +-------------------+
| reverb :8080   |            | redis :6379       |
| WebSocket      |            | cache/session/    |
|                |            | queue/scaling     |
+----------------+            +-------------------+
         |
         v
+----------------+
| postgres :5432 |
| host :11026    |
+----------------+
```

Service pendukung:

- `queue`: menjalankan `php artisan queue:work`.
- `scheduler`: menjalankan `php artisan schedule:work`.
- `vite`: hanya pada profile development untuk HMR.
- `app-dev`, `reverb-dev`, `queue-dev`, `scheduler-dev`: hanya pada profile development, memakai bind mount `.`.

## Versi dan Stack

| Komponen           | Versi                                                                                |
| ------------------ | ------------------------------------------------------------------------------------ |
| PHP                | 8.4.27                                                                               |
| FrankenPHP         | `dunglas/frankenphp:1.13.3-php8.4.27`                                                |
| Laravel            | 13.x                                                                                 |
| Node.js (build)    | 24                                                                                   |
| PostgreSQL         | 17 Alpine                                                                            |
| Redis              | 7 Alpine                                                                             |
| Frontend           | React 19, Inertia 3, TypeScript, Tailwind 4, shadcn/ui                               |
| Auth               | Laravel Fortify (login, registrasi, reset password, verifikasi email, 2FA, passkeys) |
| Realtime           | Laravel Reverb + `@laravel/echo-react` + `pusher-js`                                 |
| Application server | Laravel Octane FrankenPHP                                                            |

## Port

| Port host      | Port container | Service    | Keterangan                     |
| -------------- | -------------- | ---------- | ------------------------------ |
| `26026`        | `26026`        | `app`      | HTTP dan WebSocket aplikasi    |
| `11026`        | `5432`         | `postgres` | PostgreSQL                     |
| `5173`         | `5173`         | `vite`     | HMR, hanya profile development |
| tidak diekspos | `8080`         | `reverb`   | WebSocket internal             |
| tidak diekspos | `6379`         | `redis`    | Redis internal                 |

Port aplikasi yang diminta `261026` tidak valid karena melebihi batas TCP 65535. Port final disepakati `26026`.

## Struktur File

```
Dockerfile
docker-compose.yml
docker/
  Caddyfile
  entrypoint.sh
.dockerignore
.env
.env.example
docs/
  docker-deployment-spec.md
```

## Dockerfile

Multi-stage:

1. `php-base`
    - Basis `dunglas/frankenphp:1.13.3-php8.4.27`.
    - Install extensions: `pdo_pgsql`, `pgsql`, `redis`, `pcntl`, `intl`, `bcmath`, `gd`, `zip`, `opcache`.
    - Install Composer dari image Composer resmi dan `curl` untuk healthcheck.
    - Menyediakan entrypoint `docker/entrypoint.sh`.

2. `vendor`
    - Menyalin `composer.json` dan `composer.lock`.
    - `composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader --no-scripts`.
    - Menyalin seluruh source, menjalankan `composer dump-autoload`, `php artisan package:discover`, dan `php artisan wayfinder:generate --with-form --skip-database`.

3. `assets`
    - Basis `node:24-bookworm-slim`.
    - Menyalin `package.json`, lockfile, `.npmrc`, dan `pnpm-workspace.yaml`.
    - `npm ci`.
    - Menyalin source frontend dan hasil Wayfinder dari stage `vendor`.
    - Build asset dengan build argument `VITE_*` dan `SKIP_WAYFINDER=true`.
    - Tidak membangun SSR.

4. `production`
    - Menyalin source, `vendor`, `public/build`, dan stub `frankenphp-worker.php` dari paket Octane.
    - `chown` direktori `storage`, `bootstrap/cache`, dan direktori Caddy sementara.
    - Menjalankan sebagai `www-data`.
    - Entrypoint menjalankan migrasi (`RUN_MIGRATIONS=true`), optimasi produksi (`OPTIMIZE_APP=true`), lalu exec command.

5. `development`
    - Composer dependency diinstal tanpa script sebelum source disalin, lalu `composer dump-autoload` setelah source tersedia.
    - Dipakai bersama bind mount `.:/app:Z,delegated`.
    - Tidak membangun asset di image; Vite container menangani asset.

Build argument yang dibutuhkan asset:

- `VITE_APP_NAME`
- `VITE_REVERB_APP_KEY`
- `VITE_REVERB_HOST`
- `VITE_REVERB_PORT`
- `VITE_REVERB_SCHEME`

Nilai `VITE_REVERB_HOST` dan `VITE_REVERB_PORT` adalah alamat yang dilihat browser, yaitu `localhost` dan `26026`. Jika domain/port publik berubah, image harus dibangun ulang.

## Caddyfile

Caddyfile mengikuti stub Octane FrankenPHP:

- Global options dan admin endpoint dari environment Octane.
- Worker `frankenphp-worker.php`; jumlah worker diatur lewat opsi `--workers=auto` pada perintah Octane.
- `root` di `public`.
- Kompresi `zstd br gzip`.
- Reverse proxy:
    - `/app` dan `/app/*` -> `reverb:8080`
    - `/apps` dan `/apps/*` -> `reverb:8080`
- Selain itu ditangani `php_server` dengan `try_files {path} frankenphp-worker.php`.
- `reverse_proxy` menangani upgrade WebSocket secara otomatis.

## Docker Compose

Satu file `docker-compose.yml`, dua profile:

### Profile `prod`

`podman compose --profile prod up -d --build`

- `app`: build target `production`, port `26026:26026`, volume `app_storage:/app/storage`, healthcheck `GET /up`.
- `reverb`: image yang sama, `php artisan reverb:start --host=0.0.0.0 --port=8080`.
- `queue`: image yang sama, `php artisan queue:work --sleep=3 --tries=3 --max-time=3600`.
- `scheduler`: image yang sama, `php artisan schedule:work`.
- `postgres`: `postgres:17-alpine`, `11026:5432`, volume `postgres_data`.
- `redis`: `redis:7-alpine`, password dari env, append-only, volume `redis_data`.

### Profile `dev`

`podman compose --profile dev up -d --build`

- `app-dev`: build target `development`, bind mount `.:/app:Z,delegated` dan named volume `vendor_data:/app/vendor`, port `${APP_PORT}:${APP_CONTAINER_PORT}`. Dijalankan lewat `docker/dev-server.sh`: Octane + pemantau mtime yang menjalankan `octane:reload` saat file PHP berubah (watcher inotify bawaan tidak menerima event dari bind mount Podman machine). Perubahan kode langsung berlaku tanpa build ulang; interval cek lewat `DEV_WATCH_INTERVAL` (detik, bawaan 2).
- `wayfinder`: satu kali `php artisan wayfinder:generate --with-form --skip-database` pada bind mount agar file route/action tersedia untuk Vite.
- `vite`: `node:24-bookworm-slim`, bind mount `.:/app:Z,delegated`, named volume `vite_node_modules:/app/node_modules`, port `5173:5173`, menunggu `wayfinder` selesai, lalu `npm install` dan `npm run dev` dengan `SKIP_WAYFINDER=true`.
- `reverb-dev`, `queue-dev`, `scheduler-dev`: bind mount yang sama; Reverb memakai image PHP development dan alias jaringan `reverb` sehingga `REVERB_HOST=reverb` di `.env` berlaku untuk dev maupun prod. `queue-dev` memakai `queue:listen` agar kode job selalu terbaru.
- `wayfinder` juga menjalankan `composer install` otomatis bila `composer.lock` berubah (hash disimpan di `vendor/.composer-lock-hash`), jadi vendor tidak perlu dipasang di host.
- `postgres` dan `redis` selalu aktif.
- `app-dev` menunggu `vite` dan `reverb-dev` sehat agar worker Octane tidak mengunci `public/hot` lama.

`delegated` ditulis sesuai kebutuhan. Pada Podman Linux opsi ini dapat diabaikan; `Z` tetap penting untuk relabel SELinux.

### Dependency dan Kesehatan

- Semua service aplikasi memakai `env_file: .env`.
- Override internal compose:
    - `DB_HOST=postgres`, `DB_PORT=5432`
    - `REDIS_HOST=redis`, `REDIS_PORT=6379`
    - `REVERB_HOST=reverb`, `REVERB_PORT=8080`, `REVERB_SCHEME=http`
- `depends_on` memakai kondisi sehat untuk Postgres, Redis, Reverb, dan Vite.
- Kesehatan Reverb dicek dengan `fsockopen` ke port `8080`; Vite dicek dengan request ke `/@vite/client`.
- Service non-HTTP (`reverb`, `queue`, `scheduler`) menonaktifkan healthcheck bawaan image FrankenPHP (`localhost:2019/metrics`).
- Migrasi hanya dijalankan container `app`, bukan reverb/queue/scheduler.
- `HMR` Vite memakai `localhost:5173` agar browser tidak diarahkan ke `0.0.0.0`.

## Environment

`.env` dan `.env.example` memakai basis PostgreSQL, Redis, dan Reverb.

Nilai penting:

```dotenv
APP_NAME="Buku Tamu"
APP_ENV=local
APP_URL=http://localhost:26026
APP_PORT=26026

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=11026
DB_DATABASE=buku_tamu
DB_USERNAME=buku_tamu
DB_PASSWORD=buku_tamu_secret

REDIS_CLIENT=phpredis
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=redis_secret

CACHE_STORE=redis
SESSION_DRIVER=redis
QUEUE_CONNECTION=redis
BROADCAST_CONNECTION=reverb

REVERB_SERVER_HOST=0.0.0.0
REVERB_SERVER_PORT=8080
REVERB_HOST=127.0.0.1
REVERB_PORT=8080
REVERB_SCHEME=http
REVERB_APP_ID=buku-tamu
REVERB_APP_KEY=<acak>
REVERB_APP_SECRET=<acak>

VITE_REVERB_APP_KEY="${REVERB_APP_KEY}"
VITE_REVERB_HOST=localhost
VITE_REVERB_PORT=26026
VITE_REVERB_SCHEME=http

INERTIA_SSR_ENABLED=false
```

Catatan:

- `.env` berisi `APP_KEY` dan secret nyata untuk instalasi lokal.
- `.env.example` memakai placeholder kosong dan aman untuk dibagikan.
- `.env` tidak disalin ke image; image menerima konfigurasi saat runtime.
- `VITE_*` dibaca saat build, bukan runtime.

## Frontend React Starter Kit

Adopsi parity penuh dari `laravel/react-starter-kit`:

- `inertiajs/inertia-laravel`, `@inertiajs/react`
- React 19 + TypeScript
- Tailwind CSS 4
- shadcn/ui + Radix UI
- Fortify dan halaman auth
- Layout app, auth, settings
- Halaman dashboard, welcome, profile, security, appearance
- 2FA dan passkeys
- Route Wayfinder
- SSR dimatikan

File Blade `welcome.blade.php` diganti dengan root Inertia `resources/views/app.blade.php`.

Jika native dependency Vite Plus gagal pada arsitektur Podman tertentu, build boleh memakai Vite standar dengan plugin React tanpa mengurangi parity UI/auth.

## Realtime

- `laravel/reverb` menjadi broadcaster.
- `routes/channels.php` disediakan untuk otorisasi channel.
- `config/broadcasting.php` dipublikasikan; `config/reverb.php` memakai default paket dan dapat dipublikasikan bila perlu kustomisasi lanjutan.
- `BROADCAST_CONNECTION=reverb`.
- Frontend menginisialisasi Echo sekali di bootstrap React.
- Dashboard menampilkan status koneksi dan mendengarkan contoh channel publik.
- Browser terhubung ke `ws://localhost:26026`, diproksikan Caddy ke `reverb:8080`.
- Broadcast dari backend menggunakan `reverb:8080` di jaringan internal compose.
- Redis dipakai untuk scaling Reverb bila diperlukan.

## Perintah Operasional

- Seluruh konfigurasi aplikasi dibaca dari `.env` (`env_file`) dan nilai interpolasi compose; compose hanya menulis saklar mode kontainer (`RUN_MIGRATIONS`, `OPTIMIZE_APP`, `COMPOSER_AUTO_INSTALL`, `SKIP_WAYFINDER`, `VITE_USE_POLLING`). Nilai layanan kontainer di `.env`: `DB_HOST=postgres`, `DB_PORT=5432`, `REDIS_HOST=redis`, `REVERB_HOST=reverb`, `FORWARD_DB_PORT` (port Postgres di host). Untuk produksi set `APP_ENV=production` dan `APP_DEBUG=false` di `.env`.
- Jalankan satu profile saja. `dev` dan `prod` memakai port, database, dan Redis yang sama. Sebelum berpindah: `podman compose --profile dev --profile prod down`.
- Setelah instalasi pertama, isi data awal: `podman compose exec app php artisan db:seed --force` (profile dev: `app-dev`). Perintah ini menyetel ulang password admin sesuai `.env`.
- Disarankan Podman machine minimal 4 CPU dan 6 GB: `podman machine set --cpus 4 --memory 6144` (mesin harus berhenti dulu).

```bash
# Development
podman compose --profile dev up -d --build
podman compose logs -f app-dev vite wayfinder

# Production
podman compose --profile prod up -d --build
podman compose logs -f app reverb queue

# Migrasi manual
podman compose exec app php artisan migrate --force

# Rebuild asset karena perubahan VITE_*
podman compose --profile prod build --no-cache app
```

Perintah Docker Compose juga kompatibel:

```bash
docker compose --profile prod up -d --build
```

## Verifikasi

1. `php artisan test --compact` lulus: 40 tes, 138 assertion.
2. `vendor/bin/pint --format agent` lulus.
3. `npm run build` menghasilkan manifest Vite lengkap dengan entry halaman.
4. `podman compose --profile prod config` dan `--profile dev config` valid.
5. `podman compose --profile prod build app` berhasil.
6. `curl -fsS http://localhost:26026/up` mengembalikan `200`.
7. Halaman `/` dan `/login` mengembalikan `200` dengan HTML Inertia React.
8. Handshake WebSocket `/app/...` mengembalikan `101 Switching Protocols` dengan `X-Powered-By: Laravel Reverb`.
9. PostgreSQL dapat diakses dari host pada port `11026`.
10. `app`, `postgres`, `redis`, `reverb`, `queue`, dan `scheduler` berjalan pada profile production.
11. Profile development berjalan: `app-dev` sehat, Vite siap di `5173`, `public/hot` berisi `http://localhost:5173`.

## Risiko dan Mitigasi

- **Vite Plus bleeding-edge**: sediakan fallback Vite standar bila build native gagal.
- **Stale config**: hapus `vite.config.js` lama agar Vite memakai `vite.config.ts`; konfigurasi lama membuat manifest hanya memuat `app.js` dan halaman gagal dirender.
- **Race startup dev**: `app-dev` menunggu Vite sehat; bila `public/hot` berubah manual, restart `app-dev` agar worker Octane membaca ulang manifest font/hot file.
- **WebAuthn/passkeys**: gunakan `localhost` atau HTTPS; origin harus cocok dengan `APP_URL`.
- **Asset env ter-bake**: rebuild image jika host/port Reverb publik berubah.
- **Migrasi otomatis multi-replica**: saat ini hanya satu container `app`; untuk scaling, migrasi dipisah ke job rilis.
- **SELinux bind mount**: `:Z` merelabel source; jangan pakai bind mount yang sama untuk service dengan konteks berbeda bila terjadi konflik.
- **Podman machine memori kecil**: build Node + Composer dapat lambat; naikkan memori VM bila build gagal.
