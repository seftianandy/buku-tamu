# Buku Tamu Face Recognition — Design Spec

**Tanggal:** 2026-10-27
**Status:** Disetujui
**Stack:** Laravel 13, React 19, Inertia 3, TypeScript, Tailwind 4, PostgreSQL, Redis, Reverb, Octane/FrankenPHP

## Tujuan

Aplikasi buku tamu dengan kiosk mandiri: tamu baru mendaftar dan merekam wajah, tamu terdaftar check-in dengan pengenalan wajah, lalu masuk antrian department tujuan. Admin mengelola user, department, data tamu, riwayat, dan export. Staff department menerima notifikasi realtime dan melayani antrian.

## Batasan

- Kiosk lokal di PC/tablet dengan webcam, diakses melalui `localhost` atau HTTPS.
- Face detection dan descriptor dibuat di browser. Pencocokan descriptor dilakukan di server.
- Tanpa liveness/anti-spoof pada v1.
- Satu staff hanya terhubung ke satu department.
- Satu department hanya melayani satu tamu aktif.
- Registrasi publik ditutup. Admin membuat akun internal.
- Tidak ada service ML tambahan.
- Data biometrik disimpan sampai dihapus admin.
- Hapus tamu menghapus seluruh riwayat kunjungannya.
- Hitungan kunjungan tahunan dihitung dari riwayat; tidak ada job reset.

## Arsitektur

```
Browser kiosk
  | getUserMedia + face-api descriptor 128-d
  v
Laravel web routes (CSRF, rate limit, session)
  |-- FaceRecognitionService (Euclidean distance, threshold)
  |-- VisitService (queue, status, transaksi, lock)
  |-- PostgreSQL (visitors, visits, departments, users)
  |-- Reverb private channels (department.{id}, admin.visits)
  v
Dashboard admin/staff (Inertia + React)
```

Face model: TinyFaceDetector + FaceLandmark68 + FaceRecognitionNet dari `@vladmandic/face-api`. Model disalin ke `public/models` saat build.

## Model Data

### departments

- `name`
- `code` unik, uppercase, 2–4 karakter
- `is_active`

Department tidak boleh dihapus jika dipakai user atau kunjungan. Nonaktifkan lewat `is_active`.

### users

- `name`, `email`, `password`
- `role`: `admin` atau `staff`
- `department_id` nullable; wajib untuk staff
- `email_verified_at` diisi saat admin membuat akun
- Fitur 2FA/passkey existing dipertahankan

### visitors

- `name`, `phone`, `origin`, `address?`, `email?`, `notes?`
- `photo_path?` di private disk
- `face_descriptors` encrypted array berisi 3 descriptor × 128 float
- `consent_at?`

### visits

- `visitor_id`, `department_id`, `purpose`
- `visit_date` tanggal Asia/Jakarta
- `queue_number` integer, `queue_label` snapshot `CODE-001`
- `status`: `waiting`, `serving`, `completed`
- `check_in_method`: `face`, `manual`
- `checked_in_at`, `serving_started_at?`, `completed_at?`
- `served_by?`, `created_by?`
- `public_token` UUID unik

Constraint: unik `(department_id, visit_date, queue_number)`. Index `visit_date`, `(visitor_id, visit_date)`, `(department_id, visit_date, status)`.

## Alur Kiosk

1. Tamu membuka `/kiosk`, menekan Mulai.
2. Kamera aktif. Wajah stabil ±1 detik menghasilkan descriptor.
3. Descriptor dikirim ke `POST /kiosk/recognize`.
4. Jika cocok:
   - Simpan visitor di session kiosk selama 10 menit.
   - Tampilkan nama, asal, jumlah kunjungan tahun ini.
   - Jika ada kunjungan aktif, tampilkan status dan blokir check-in baru.
   - Tamu mengisi tujuan + department lalu check-in.
5. Jika tidak cocok 3×:
   - Tawarkan pendaftaran tamu baru atau hubungi resepsionis.
6. Pendaftaran tamu baru:
   - Data diri → 3 sampel wajah + foto → consent → tujuan + department.
   - Submit membuat visitor + visit dalam satu transaksi.
   - Descriptor dicek duplikat. Jika cocok tamu lain, tolak dan arahkan check-in.
7. Sukses:
   - Tampilkan nomor antrian dan status live.
   - Polling status setiap 5 detik memakai `public_token`.
   - Setelah selesai, kembali idle 30 detik.

## Status Kunjungan

- Check-in → `waiting`
- Staff/admin menekan **Layani** → `serving`; gagal jika department masih memiliki `serving`.
- Staff/admin menekan **Selesai** → `completed`.
- Setelah selesai, staff memilih tamu `waiting` berikutnya.
- Staff hanya boleh mengubah kunjungan department sendiri; admin semua department.

## Auth dan Otorisasi

- `/` redirect ke `/kiosk`.
- Guest hanya akses kiosk dan halaman status bertoken.
- `/login` untuk admin/staff.
- Registrasi publik dinonaktifkan.
- Middleware `admin` untuk user/department dan data tamu.
- Routes staff: dashboard, antrian, riwayat milik department sendiri, export department sendiri.
- Manual check-in hanya admin.
- Admin terakhir tidak boleh dihapus/diturunkan.

## Realtime

- Event `VisitCheckedIn` dan `VisitStatusChanged`, broadcast setelah commit.
- Channel private: `department.{id}` dan `admin.visits`.
- Staff hanya berlangganan department sendiri.
- Notifikasi berupa toast berisi nama, asal, tujuan, nomor antrian.
- Daftar antrian diperbarui otomatis lewat event.
- Status tamu memakai polling, bukan channel publik.

## Keamanan dan Privasi

- CSRF pada semua request kiosk.
- Rate limit endpoint recognize/register/check-in.
- Descriptor divalidasi tepat 128 angka finite.
- Threshold `FACE_MATCH_THRESHOLD`, default `0.5`.
- Foto disimpan private; hanya admin dapat mengakses.
- Descriptor dienkripsi dengan cast `encrypted:array`.
- Consent wajib saat pendaftaran.
- Export tidak memuat foto atau descriptor.
- Manual check-in mencatat user pelaku.
- Risiko spoof diterima dan didokumentasikan.

## Hitungan Tahunan

- Tidak ada counter dan scheduled reset.
- Jumlah kunjungan tahun berjalan = count `visits` dengan `visit_date` antara 1 Januari dan 31 Desember tahun berjalan (Asia/Jakarta).
- Tanggal 1 Januari otomatis 0; riwayat tahun lalu tetap tersedia.
- Dashboard menampilkan statistik hari ini dan tahun ini.
- Daftar tamu menampilkan jumlah kunjungan tahun ini.
- Detail tamu menampilkan rekap per tahun.
- Riwayat dan export dapat difilter tahun.

## Error dan Fallback

- Izin kamera ditolak: instruksi aktifkan kamera.
- Model gagal dimuat: tombol coba lagi.
- Wajah tidak terdeteksi: ulangi dengan pencahayaan lebih baik.
- Wajah tidak cocok 3×: daftar baru atau resepsionis.
- Duplikat wajah: arahkan scan ulang untuk check-in.
- Kunjungan aktif ganda: tampilkan kunjungan yang ada.
- Dua staff melayani bersamaan: transaksi + lock menolak yang kedua.

## Testing

Backend diuji dengan PHPUnit/Pest:

- Registrasi + check-in tamu baru.
- Duplikat wajah.
- Match/no-match dan threshold.
- Nomor antrian harian.
- Satu layanan aktif per department.
- Scoping staff.
- Manual check-in.
- Reset tahunan pada batas 31 Desember/1 Januari.
- Export CSV.
- Foto private hanya admin.
- Unit Euclidean distance.

Frontend diverifikasi dengan TypeScript check dan production build. Kamera diuji manual karena tidak ada framework test JS.

## Verifikasi

- `vendor/bin/pint --dirty --format agent`
- `php artisan test --compact`
- `npm run types:check`
- `npm run build`
- Uji kamera manual pada perangkat kiosk.
