# Brendy App

Intercom suara dan peta posisi untuk rombongan touring motor (maksimal 6 rider, nyaman untuk 4).
Berjalan di browser HP, di-hosting di cPanel biasa (PHP + MySQL), tanpa Node.js di server dan tanpa biaya server suara.

## Cara kerja

```
HP ⇄ HP (WebRTC peer-to-peer)  : suara Opus + GPS lewat data channel
HP → cPanel (HTTPS polling)    : login, profil, tour, signaling WebRTC, cadangan posisi
```

- Signaling memakai short polling ke PHP: 1 detik saat menyambung, 4 detik saat semua sudah terhubung.
- Rider dengan ID lebih kecil selalu memulai koneksi, jadi tidak ada tabrakan offer.
- Auto-reconnect: ICE restart saat sinyal hilang, koneksi dibuat ulang kalau gagal, dan polling memakai jeda bertahap saat internet putus.
- Posisi dikirim langsung ke rider lain tiap ±1 detik, dan disimpan ke server tiap 15 detik (riwayat rute + cadangan).
- Rute & itinerary: pembuat tour menyusun titik kumpul, tempat singgah, dan tujuan di halaman "Rute & itinerary". Garis rute mengikuti jalan khusus motor tanpa tol (Valhalla), pencarian tempat memakai Photon, dan jam tiba tiap titik dihitung dari waktu berangkat, waktu tempuh rute tersebut, dan lama berhenti.
- Tombol SOS di layar ride: pilih masalah (atau terkirim otomatis dalam 10 detik kalau tidak sempat memilih). SOS dikirim lewat tiga jalur: langsung ke HP rider lain (P2P), lewat server dengan kirim ulang sampai berhasil, dan SMS berisi link Google Maps untuk saat internet mati. Rider lain mendapat bunyi, getar, dan peringatan dengan jarak & arah, lalu bisa menekan "Saya ke sana".
- Selesai & riwayat: pembuat tour menekan "Selesai" lalu "Selesaikan tour untuk semua" (atau tombol di halaman tour). Posisi mentah tiap rider diringkas sekali (jarak, waktu bergerak, kecepatan rata-rata & maksimum), jejaknya disederhanakan, lalu posisi mentah dihapus supaya database tetap kecil. Riwayat tampil di beranda dengan peta jejak tiap rider dan catatan SOS.
- Di peta ride, kecepatan tiap rider tampil di atas ikonnya. Ketuk ikon (atau nama di daftar) untuk melihat detail: kecepatan, jarak dari kamu, arah, jarak ke titik singgah berikutnya, dan status koneksi.

## Struktur

```
api/            PHP API → upload ke public_html/api
frontend/       Vite + React → hasil build (frontend/dist) upload ke public_html
database/       schema.mysql.sql (cPanel) dan schema.sqlite.sql (lokal)
uploads/icons/  folder ikon motor → public_html/uploads/icons
dev/router.php  router untuk server PHP lokal
```

## Menjalankan di laptop

```bash
cp api/config.example.php api/config.php   # lalu ganti db_dsn ke baris SQLite
sqlite3 dev/brapp.sqlite < database/schema.sqlite.sql
php -S 127.0.0.1:8000 dev/router.php
```

Di terminal lain:

```bash
cd frontend && npm install && npm run dev
```

Buka http://localhost:5173. Untuk menguji dua rider di satu laptop, buka tab kedua di http://127.0.0.1:5173 (cookie-nya terpisah, jadi bisa login dengan akun lain).

## Deploy ke cPanel

1. **PHP**: di "MultiPHP Manager", pilih PHP 8.1 atau lebih baru. Ekstensi `pdo_mysql` dan `gd` harus aktif.
2. **Database**: di "MySQL Databases", buat database + user, beri user semua hak akses ke database itu. Lalu import `database/schema.mysql.sql` lewat phpMyAdmin. Kalau database sudah dibuat dari versi lama, import file di `database/migrations/` yang belum pernah dijalankan, berurutan: `002_route.mysql.sql` (rute), `003_sos.mysql.sql` (tombol SOS), `004_history.mysql.sql` (riwayat touring), `005_public_id.mysql.sql` (ID acak di URL tour).
3. **Build frontend** di laptop:
   ```bash
   cd frontend && npm run build
   ```
4. **Upload** lewat File Manager atau FTP:
   - isi `frontend/dist/` → `public_html/`
   - folder `api/` → `public_html/api/`
   - folder `uploads/` → `public_html/uploads/` (pastikan `uploads/icons` bisa ditulis, permission 755)
5. **Konfigurasi**: di `public_html/api/`, salin `config.example.php` menjadi `config.php`, lalu isi nama database, user, dan password.
6. **HTTPS wajib**: aktifkan AutoSSL di cPanel. Tanpa HTTPS, browser tidak mengizinkan mikrofon dan GPS.
7. **TURN (disarankan)**: operator seluler di Indonesia banyak memakai CGNAT, sehingga sebagian koneksi langsung antar-HP gagal. Daftar TURN gratis (Metered atau Cloudflare Realtime), lalu isi bagian `ice_servers` atau `cloudflare_turn_*` di `config.php`.

## Deploy lewat Git (cPanel "Git Version Control")

Cara paling sederhana: clone repo **langsung ke Document Root** domain/subdomain (misalnya folder `brapp.gm-tekno.com`). File `.htaccess` di root repo akan:
- menyajikan aplikasi dari `frontend/dist`,
- meneruskan `/api` ke PHP dan `/uploads` ke folder ikon,
- memblokir semua isi repo lain (`.git`, `dev`, `database`, kode sumber) dari publik,
- memaksa HTTPS.

Hasil build frontend (`frontend/dist`) ikut di-commit karena cPanel tidak bisa menjalankan `npm run build`. Jadi setiap kali mengubah frontend, jalankan `npm run build` di laptop sebelum commit.

Langkah:
1. **Git Version Control** → **Create** → Clone URL repo, Repository Path = Document Root subdomain.
2. Pertama kali saja: buat `api/config.php` dari `api/config.example.php`, lalu import database (langkah 2 dan 5 di atas). `config.php` dan ikon upload tidak ikut di Git, jadi tidak tertimpa saat update.
3. Update berikutnya: **Manage** → **Pull or Deploy** → **Update from Remote**. Tombol "Deploy HEAD Commit" tidak perlu dipakai (`.cpanel.yml` sengaja tidak melakukan apa-apa).

## Batasan yang perlu diketahui

- Aplikasi web berhenti mengirim GPS dan bisa kehilangan suara saat layar dikunci atau browser ditutup (terutama di iPhone). Biarkan aplikasi terbuka; layar dijaga menyala otomatis lewat Wake Lock API. Untuk berjalan di background, PWA ini bisa dibungkus Capacitor menjadi aplikasi native.
- Mode peer-to-peer cocok untuk rombongan kecil. Untuk lebih dari 6 rider, ganti `frontend/src/transport/mesh.ts` dengan transport berbasis LiveKit (SFU).
- Perhitungan rute memakai server Valhalla publik FOSSGIS (profil motor, hindari tol; gratis, untuk pemakaian ringan). Kalau pemakaian sudah besar, ganti `VALHALLA_URL` di `frontend/src/lib/routing.ts` ke server Valhalla sendiri.
- Belum ada pembatasan percobaan login (rate limit) selain jeda 0,4 detik per percobaan gagal.
