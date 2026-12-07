<p align="center"><a href="https://laravel.com" target="_blank"><img src="https://raw.githubusercontent.com/laravel/art/master/logo-lockup/5%20SVG/2%20CMYK/1%20Full%20Color/laravel-logolockup-cmyk-red.svg" width="400" alt="Laravel Logo"></a></p>

<p align="center">
<a href="https://github.com/laravel/framework/actions"><img src="https://github.com/laravel/framework/workflows/tests/badge.svg" alt="Build Status"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/dt/laravel/framework" alt="Total Downloads"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/v/laravel/framework" alt="Latest Stable Version"></a>
<a href="https://packagist.org/packages/laravel/framework"><img src="https://img.shields.io/packagist/l/laravel/framework" alt="License"></a>
</p>

## Buku Tamu: Catatan Penting

Aplikasi buku tamu dengan kiosk pengenalan wajah, antrean per pos, cetak nomor antrean ke printer thermal, dan layar ruang tunggu.

### Halaman utama

| Alamat | Fungsi |
| --- | --- |
| `/kiosk` | Kiosk tamu: scan wajah, check-in, tiket antrean, cetak |
| `/display` | Layar ruang tunggu: iklan, nomor antrean per pos, suara panggilan |
| `/queue` | Antrean staf/admin: mulai layani, panggil ulang, selesai |
| `/configuration` | Konfigurasi aplikasi (admin) |
| `/printer-agent` | Unduh dan panduan pemasangan printer agent (admin) |
| `/advertisements` | Iklan layar ruang tunggu (admin) |

### Konfigurasi

- **Infrastruktur** (database, Redis, Reverb, `APP_KEY`, port) dibaca dari file `.env`. Container Podman memakai `.env` yang sama lewat `env_file`; compose hanya menulis saklar mode (`RUN_MIGRATIONS`, `OPTIMIZE_APP`, `COMPOSER_AUTO_INSTALL`, `SKIP_WAYFINDER`, `VITE_USE_POLLING`).
- **Pengaturan aplikasi** (nama instansi, jeda kembali kiosk, ambang wajah, token printer, kunci kiosk) diatur admin di halaman **Konfigurasi** dan disimpan di database. Nilai di `.env` (`GUESTBOOK_*`, `FACE_MATCH_THRESHOLD`) hanya dipakai sebagai nilai awal.
- Nilai layanan di `.env` harus untuk jaringan container: `DB_HOST=postgres`, `DB_PORT=5432`, `REDIS_HOST=redis`, `REVERB_HOST=reverb`. Port Postgres di host diatur `FORWARD_DB_PORT`. Akibatnya perintah artisan yang butuh database dijalankan di dalam container (`podman compose exec app-dev php artisan ...`), bukan dari host. Test (`php artisan test`) tetap jalan di host karena memakai sqlite.
- **Produksi:** set `APP_ENV=production` dan `APP_DEBUG=false` di `.env`. Jika tidak, aplikasi berjalan dalam mode debug.
- Perubahan `.env` baru berlaku setelah container dibuat ulang (`up -d --force-recreate`).

### Menjalankan dengan Podman

Dua profile memakai port, database, dan Redis yang sama, jadi jalankan satu per satu.

```bash
# Development: kode di-bind-mount (delegated), perubahan langsung berlaku, tanpa build ulang
podman compose --profile dev up -d --build

# Produksi
podman compose --profile prod up -d --build
```

- **Jangan** jalankan `podman compose --profile <nama> down`: `postgres` dan `redis` ikut terhapus (data di volume tetap, tetapi layanan mati). Untuk menghentikan satu profile gunakan `rm -sf` pada layanannya, contoh dev: `podman compose --profile dev rm -sf app-dev wayfinder vite reverb-dev queue-dev scheduler-dev`.
- Dev: perubahan file PHP dideteksi `docker/dev-server.sh` (cek tiap 2 detik, atur lewat `DEV_WATCH_INTERVAL`) lalu worker Octane dimuat ulang. Perubahan `.env`, `docker-compose.yml`, dan `Dockerfile` tetap perlu `up -d --build`. Dependensi PHP dipasang otomatis bila `composer.lock` berubah.
- Produksi: kode ada di dalam image, jadi setiap perubahan kode perlu `up -d --build`. Migrasi berjalan otomatis saat container `app` start.
- Data awal: `podman compose exec app php artisan db:seed --force` (dev: `app-dev`). Akun demo (`admin@buku-tamu.test`, `staf.humas1@...`, dan seterusnya, kata sandi dari `SEED_USER_PASSWORD`, bawaan `password`) hanya dibuat di luar produksi. Di produksi: `php artisan db:seed --class=UserSeeder --force`, lalu ganti kata sandinya.
- Detail lengkap: `docs/docker-deployment-spec.md`.

### Printer thermal

Server berjalan di container sehingga tidak terhubung langsung ke printer. Pasang **printer agent** (`printer-agent/`, Node.js 18+, tanpa dependensi) di komputer kiosk:

1. Login admin, buka **Konfigurasi**, klik **Buat token**.
2. Buka **Printer agent**, unduh `printer-agent.zip` (sudah berisi alamat server dan token), ikuti panduan per OS (Windows, macOS, Linux).
3. Uji dengan `node agent.js --test`. Status di halaman Printer agent menjadi "Terhubung" dalam 30 detik setelah agent berjalan.

Membuat ulang token membuat agent lama berhenti bekerja; unduh dan pasang ulang. Komputer kiosk harus bisa membuka alamat server.

### Hal yang perlu diperhatikan

- **Suara panggilan** di `/display` memakai Web Speech API (`id-ID`). Browser memblokir audio otomatis, jadi klik "Klik untuk mengaktifkan suara" sekali setelah halaman dibuka. Kualitas suara bergantung pada suara bahasa Indonesia di perangkat.
- **Kamera** di `/kiosk` butuh HTTPS atau `localhost`. Akses lewat alamat IP biasa lewat HTTP akan ditolak browser.
- **Kunci kiosk** (opsional): jika diaktifkan di Konfigurasi, buka tautan pairing sekali di browser kiosk. Mengaktifkan atau membuat ulang kunci memutus perangkat yang sudah dipasangkan.
- **Kunjungan kedaluwarsa:** kunjungan menunggu/dilayani dari hari sebelumnya otomatis ditandai kedaluwarsa tiap pukul 00:05 oleh container `scheduler`. Pastikan container ini berjalan.
- **Production di belakang proxy https** (Cloudflare Tunnel, aaPanel): isi `.env` server dengan `APP_ENV=production`, `APP_DEBUG=false`, `APP_URL=https://domain-anda`, `OCTANE_HTTPS=true`, `SESSION_SECURE_COOKIE=true`, `TRUSTED_PROXIES=*`, serta `VITE_REVERB_HOST=domain-anda`, `VITE_REVERB_PORT=443`, `VITE_REVERB_SCHEME=https`. Variabel `VITE_*` tertanam saat build, jadi jalankan build ulang (`--build`). Tanpa ini login/logout tidak berpindah halaman (redirect http diblokir sebagai mixed content) dan websocket display gagal.
- **Realtime** (display, antrean) butuh container `reverb`; jika terputus, display tetap memuat ulang data tiap 10 detik.
- **Upload iklan** sampai 50 MB (batas PHP diatur di `docker/php.ini`).
- **Face matching** memakai indeks di cache, dibuat saat pencarian pertama setelah data wajah berubah.

## About Laravel

Laravel is a web application framework with expressive, elegant syntax. We believe development must be an enjoyable and creative experience to be truly fulfilling. Laravel takes the pain out of development by easing common tasks used in many web projects, such as:

- [Simple, fast routing engine](https://laravel.com/docs/routing).
- [Powerful dependency injection container](https://laravel.com/docs/container).
- Multiple back-ends for [session](https://laravel.com/docs/session) and [cache](https://laravel.com/docs/cache) storage.
- Expressive, intuitive [database ORM](https://laravel.com/docs/eloquent).
- Database agnostic [schema migrations](https://laravel.com/docs/migrations).
- [Robust background job processing](https://laravel.com/docs/queues).
- [Real-time event broadcasting](https://laravel.com/docs/broadcasting).

Laravel is accessible, powerful, and provides tools required for large, robust applications.

## Learning Laravel

Laravel has the most extensive and thorough [documentation](https://laravel.com/docs) and video tutorial library of all modern web application frameworks, making it a breeze to get started with the framework.

In addition, [Laracasts](https://laracasts.com) contains thousands of video tutorials on a range of topics including Laravel, modern PHP, unit testing, and JavaScript. Boost your skills by digging into our comprehensive video library.

You can also watch bite-sized lessons with real-world projects on [Laravel Learn](https://laravel.com/learn), where you will be guided through building a Laravel application from scratch while learning PHP fundamentals.

## Agentic Development

Laravel's predictable structure and conventions make it ideal for AI coding agents like Claude Code, Cursor, and GitHub Copilot. Install [Laravel Boost](https://laravel.com/docs/ai) to supercharge your AI workflow:

```bash
composer require laravel/boost --dev

php artisan boost:install
```

Boost provides your agent 15+ tools and skills that help agents build Laravel applications while following best practices.

## Contributing

Thank you for considering contributing to the Laravel framework! The contribution guide can be found in the [Laravel documentation](https://laravel.com/docs/contributions).

## Code of Conduct

In order to ensure that the Laravel community is welcoming to all, please review and abide by the [Code of Conduct](https://laravel.com/docs/contributions#code-of-conduct).

## Security Vulnerabilities

If you discover a security vulnerability within Laravel, please send an e-mail to Taylor Otwell via [taylor@laravel.com](mailto:taylor@laravel.com). All security vulnerabilities will be promptly addressed.

## License

The Laravel framework is open-sourced software licensed under the [MIT license](https://opensource.org/licenses/MIT).
