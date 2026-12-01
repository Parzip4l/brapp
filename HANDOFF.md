# Catatan Serah Terima: Brendy App

Catatan untuk melanjutkan pengembangan (misalnya di Antigravity). Baca bersama `README.md`.

## Ringkasan

Brendy App (repo `brapp`) adalah aplikasi web PWA untuk rombongan touring motor: intercom suara, peta posisi live, rute & itinerary, SOS, dan riwayat touring.

- **Live:** https://brapp.gm-tekno.com (subdomain cPanel, server LiteSpeed)
- **Repo:** https://github.com/Parzip4l/brapp (branch `main`)
- **Bahasa UI:** Indonesia. Semua teks, pesan error, dan komentar kode memakai bahasa Indonesia.

## Arsitektur

```
HP ⇄ HP  : WebRTC peer-to-peer (mesh, maks 6 rider), suara Opus + GPS via data channel
HP → cPanel (PHP 8.1+ & MySQL) : login, profil, tour, rute, SOS, riwayat, signaling WebRTC lewat polling
```

- Tidak ada Node.js di server. Signaling memakai short polling ke PHP: 1 detik saat menyambung, 4 detik saat idle.
- Rider dengan user ID lebih kecil selalu menjadi pihak yang membuat offer (tidak ada tabrakan offer). Non-trickle ICE.
- Layanan gratis: peta OpenFreeMap (`positron` untuk siang, `dark` untuk malam), rute Valhalla publik (motor, tanpa tol), pencarian tempat Photon, STUN Google/Cloudflare. TURN opsional lewat `config.php`.

## Struktur

```
api/                 PHP tanpa framework. index.php = router; routes/*.php = handler
  lib/bootstrap.php  helper: db(), q(), json_out(), fail(), require_user(), tour_internal_id(), new_public_id()
  routes/            auth, profile (upload ikon + buang latar), tours, live (polling/signal/position),
                     route (rute & itinerary), sos, history (selesaikan tour & riwayat)
frontend/            Vite + React 18 + TypeScript + MapLibre
  src/transport/mesh.ts   inti P2P: koneksi, auto-reconnect, broadcast SOS, polling
  src/pages/              AuthPage, HomePage, ProfilePage, RidePage (lobi + ride), RoutePage, HistoryPage, JoinPage
  src/components/         RideMap, Bike, Header, Sos, InviteQr
  src/lib/                api, types, geo, bikes (SVG motor), routing (Valhalla/Photon/itinerary), theme (siang/malam),
                          sos, audio, mapRoute, invite
  dist/                   HASIL BUILD IKUT DI-COMMIT (cPanel tidak bisa build)
database/schema.*.sql     skema lengkap (mysql untuk cPanel, sqlite untuk lokal)
database/migrations/      002_route, 003_sos, 004_history, 005_public_id
.htaccess (root)          sajikan frontend/dist, teruskan /api ke PHP, blokir file repo, paksa HTTPS
dev/router.php            router untuk server PHP lokal
```

## Menjalankan lokal

```bash
php -S 127.0.0.1:8000 dev/router.php        # dari root repo; api/config.php memakai SQLite dev/brapp.sqlite
cd frontend && npm install && npm run dev    # http://localhost:5173, proxy /api ke :8000
```

- `api/config.php` dan `dev/brapp.sqlite` tidak ada di git. Buat dari `api/config.example.php` dan `database/schema.sqlite.sql`.
- Akun tes lokal (hanya di SQLite lokal): `raka@test.local`, `dimas@test.local`, `budi@test.local`, semua dengan password `rahasia123`.
- Untuk menguji dua rider di satu laptop: tab `localhost:5173` dan `127.0.0.1:5173` (cookie terpisah).
- Mic dan GPS diblokir di browser preview, jadi uji GPS memakai mock `navigator.geolocation.watchPosition`.

## Alur kerja deploy (WAJIB diikuti)

1. Ubah kode, lalu `cd frontend && npx tsc --noEmit -p . && npx vite build`.
2. Commit, termasuk `frontend/dist`, lalu `git push`.
3. Di cPanel: **Git Version Control → Manage → Pull or Deploy → Update from Remote**. Jangan klik Deploy (`.cpanel.yml` sengaja tidak melakukan apa-apa).
4. Kalau ada file baru di `database/migrations/`, import lewat phpMyAdmin secara berurutan.

Repo di cPanel di-clone **langsung ke Document Root** `brapp.gm-tekno.com`. Jangan edit file di server; semua perubahan lewat GitHub.

## Status migrasi di server

Belum dipastikan. Minta pemilik mengecek bahwa `003_sos`, `004_history`, dan `005_public_id` sudah di-import. Tanpa `005`, halaman tour akan error.

## Fitur yang sudah jadi

- Login/daftar (session cookie, header CSRF `X-Brapp: 1`), tombol lihat password.
- Profil: jenis motor (6 SVG tampak atas), warna tangki, plat, upload ikon. Latar polos dibuang otomatis di server; ikon tanpa bingkai dan ikut berputar di peta.
- Tour: ID acak 12 karakter di URL (`#/tour/<id>`), kode undangan 6 karakter, **QR undangan** dan link `#/gabung/KODE` (login/daftar lalu otomatis bergabung).
- Ride: intercom P2P, peta live dengan label kecepatan, kartu detail rider, panel bawah bisa dilipat, kecepatan diestimasi kalau GPS tidak mengirimnya, Wake Lock.
- Rute & itinerary (hanya pembuat tour yang bisa edit), peta layar penuh, titik singgah berikutnya diproyeksikan ke garis rute.
- SOS: kirim via P2P + server (retry) + SMS berisi link Google Maps; alert bunyi/getar; "Saya ke sana"; "Saya sudah aman".
- Selesaikan tour (pembuat tour) → ringkasan per rider dihitung sekali, posisi mentah dihapus → halaman riwayat berisi jejak, statistik, dan catatan SOS.
- Tema siang/malam/otomatis (berdasarkan matahari terbit/terbenam di lokasi GPS).
- Branding Brendy App: `frontend/public/logo-badge.png` (login), `icon-*.png` (header, favicon, PWA).

## Batasan & ide lanjutan

- Web app berhenti kirim GPS saat layar dikunci, terutama di iOS. Solusi jangka panjang: bungkus dengan Capacitor.
- Mesh P2P maksimal sekitar 6 rider. Untuk rombongan besar, ganti `transport/mesh.ts` dengan LiveKit (SFU).
- TURN belum dikonfigurasi di server. Kalau ada rider yang tidak bisa saling dengar di data seluler, isi `ice_servers` di `api/config.php`.
- Server Valhalla publik hanya untuk pemakaian ringan.
- Belum ada rate limit login (hanya jeda 0,4 detik), belum ada lupa password, dan belum ada hapus/edit akun.
- Getar SOS tidak didukung di Safari iOS.
- Suara asli belum pernah dites di dua HP sungguhan. Prioritas berikutnya: uji intercom dan GPS di lapangan.

## Konvensi desain

- Token warna di `:root` dan `:root[data-theme='dark']` (`styles.css`): `--ink`, `--surface`, `--fill-strong`, `--marking` (kuning), `--sos` (merah). Jangan memakai warna hardcode.
- Font: Barlow dan Barlow Semi Condensed.
- Hindari gaya "template AI": tidak ada label ALL CAPS, tidak ada pemisah titik tengah (·), dan tidak ada tanda → di akhir tombol.
