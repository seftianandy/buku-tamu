# Buku Tamu Face Recognition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bangun kiosk buku tamu dengan face recognition browser-side, antrian per department, notifikasi realtime, dan admin panel.

**Architecture:** Descriptor 128-d dibuat di browser lalu dicocokkan di server memakai Euclidean distance. Semua operasi antrian memakai transaksi database. Realtime memakai Reverb private channel per department.

**Tech Stack:** Laravel 13, PHP 8.4, React 19, Inertia 3, TypeScript, Tailwind 4, PostgreSQL/Redis, Reverb, `@vladmandic/face-api`.

**Spec:** `docs/superpowers/specs/2026-10-27-buku-tamu-face-recognition-design.md`

## Global Constraints

- Tanpa liveness/anti-spoof.
- Registrasi publik ditutup.
- Satu staff satu department.
- Satu layanan aktif per department.
- Hitungan tahunan dihitung dari `visit_date`, tanpa job reset.
- Hapus tamu menghapus riwayatnya.
- Foto private, descriptor encrypted.
- Kiosk wajib localhost/HTTPS.

---

### Task 1: Fondasi data

**Files:** `app/Enums/*`, `app/Models/{Department,Visitor,Visit,User}.php`, migrasi, factory, seeder, `config/guestbook.php`.

**Interfaces:**
- `UserRole::{Admin,Staff}`
- `VisitStatus::{Waiting,Serving,Completed}`
- `CheckInMethod::{Face,Manual}`
- `Department`, `Visitor`, `Visit` relations seperti spec.

- [ ] Tulis feature test `tests/Feature/FoundationTest.php` yang gagal karena tabel/model belum ada.
- [ ] Jalankan test, pastikan gagal.
- [ ] Buat enum, migrasi, model, factory, seeder.
- [ ] Jalankan migrasi + test, pastikan lulus.
- [ ] `pint`.

### Task 2: Auth, role, routes

**Files:** `config/fortify.php`, `bootstrap/app.php`, `app/Http/Middleware/EnsureUserIsAdmin.php`, `app/Http/Middleware/HandleInertiaRequests.php`, `routes/web.php`, `routes/channels.php`, `database/factories/UserFactory.php`, test auth.

- [ ] Tulis test registrasi publik ditutup dan staff tidak bisa akses admin.
- [ ] Jalankan test, pastikan gagal.
- [ ] Implement disable registration, middleware, shared props, sidebar/route dasar.
- [ ] Test lulus.

### Task 3: Face + Visit services

**Files:** `app/Services/FaceRecognitionService.php`, `app/Services/VisitService.php`, `tests/Unit/FaceRecognitionServiceTest.php`, `tests/Feature/VisitServiceTest.php`.

**Interfaces:**
- `FaceRecognitionService::match(array $descriptors): ?Visitor`
- `FaceRecognitionService::distance(array $a, array $b): float`
- `VisitService::checkIn(Visitor $visitor, Department $department, string $purpose, CheckInMethod $method, ?User $actor): Visit`
- `VisitService::start(Visit $visit, User $actor): Visit`
- `VisitService::complete(Visit $visit, User $actor): Visit`

- [ ] Tulis test distance, nomor harian, satu serving aktif, kunjungan aktif ganda, tahunan.
- [ ] Test gagal.
- [ ] Implement service.
- [ ] Test lulus.

### Task 4: Kiosk API

**Files:** `app/Http/Controllers/KioskController.php`, form request kiosk, `routes/web.php`, test kiosk.

- [ ] Tulis test recognize, register, duplicate, check-in, status token.
- [ ] Test gagal.
- [ ] Implement endpoint + session + rate limit + validasi.
- [ ] Test lulus.

### Task 5: Kiosk UI

**Files:** `resources/js/pages/kiosk/index.tsx`, `status.tsx`, `components/kiosk/*`, `lib/face.ts`, `lib/http.ts`, `app.tsx`, `resources/views/app.blade.php`, `package.json`.

- [ ] Tambah dependency, model copy script, CSRF meta.
- [ ] Implement camera, wizard, status polling.
- [ ] `npm run types:check` + `npm run build`.

### Task 6: Admin panel

**Files:** controller dashboard/queue/visitor/visit/department/user, request, pages React, sidebar.

- [ ] Tulis test dashboard, queue, visitor, history, export, user/department.
- [ ] Test gagal.
- [ ] Implement backend.
- [ ] Implement UI.
- [ ] Test + build lulus.

### Task 7: Realtime

**Files:** `app/Events/*`, `routes/channels.php`, `resources/js/components/visit-notifications.tsx`, queue page.

- [ ] Test event terkirim setelah check-in/status berubah.
- [ ] Implement event + channel authorization + listener UI.
- [ ] Test lulus.

### Task 8: Docker & konfigurasi

**Files:** `Dockerfile`, `.dockerignore`, `.gitignore`, `.env.example`, `docker-compose.yml`.

- [ ] Salin model face ke image produksi.
- [ ] Tambah timezone, locale, threshold, seed admin.
- [ ] Build image / minimal build assets.

### Task 9: Verifikasi penuh

- [ ] `vendor/bin/pint --dirty --format agent`
- [ ] `php artisan test --compact`
- [ ] `npm run types:check`
- [ ] `npm run build`
- [ ] Uji alur camera manual bila perangkat tersedia.
