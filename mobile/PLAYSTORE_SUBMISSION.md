# Panduan Upload & Copywriting Google Play Store — Brendy App

Semua file siap upload berada di dalam project ini:
- **File App Bundle (`.aab`, sudah ditandatangani Upload Keystore produksi):**
  `mobile/build/app/outputs/bundle/release/app-release.aab`
- **Backup Keystore (JANGAN HILANG & JANGAN UPLOAD KE GIT):**
  `~/brendy-upload-keystore.jks` dan `mobile/android/key.properties`
- **Aset Grafis Siap Upload (`mobile/playstore_assets/`):**
  - App Icon (`512 × 512`): `app-icon-512.png`
  - Feature Graphic (`1024 × 500`): `feature-graphic-1024x500.png`
  - 5 Screenshot HP (`1080 × 1920`): `01_beranda_touring.png` s.d. `05_paspor_nusantara.png`

---

## 1. Store Listing (Siap Copy-Paste)

- **App name (maks 30 karakter):**
  ```text
  Brendy App
  ```
- **Short description (maks 80 karakter — 78 karakter):**
  ```text
  Peta live rombongan, intercom suara, paspor touring & SOS darurat untuk rider.
  ```
- **Full description (maks 4.000 karakter):**
  ```text
  Brendy App adalah aplikasi pendamping touring motor yang dirancang khusus untuk rombongan maupun solo rider Indonesia. Tetap terhubung, aman, dan terkoordinasi sepanjang perjalanan—bahkan saat layar HP dikunci atau melewati jalur pegunungan dengan sinyal lemah.

  FITUR UNGGULAN BRENDY APP:

  1. PETA LIVE ROMBONGAN & NAVIGASI MOTOR NON-TOL
  • Pantau posisi, kecepatan, jarak, dan arah seluruh anggota rombongan secara real-time di peta.
  • Perencana rute khusus motor (menghindari jalan tol) lengkap dengan titik singgah, estimasi waktu tiba, dan auto-reroute saat melenceng dari jalur.
  • Mode Navigasi (heading-up) yang mendukung layar portrait maupun landscape di phone holder.

  2. GPS TETAP AKTIF DI LOCK SCREEN & TAHAN BLANK SPOT
  • Didukung Foreground Service sehingga rekaman GPS dan lokasi rombongan tetap berjalan mulus meski HP dikunci dan masuk saku.
  • Simpan peta koridor rute secara offline sebelum berangkat. Saat melewati area tanpa sinyal, titik GPS tetap tersimpan lokal dan otomatis tersinkronisasi saat koneksi kembali.

  3. INTERCOM SUARA ROMBONGAN
  • Komunikasi suara langsung antar-rider (WebRTC) dengan tombol mikrofon besar yang mudah dijangkau saat berkendara.
  • Indikator siapa yang sedang berbicara muncul langsung di peta maupun daftar rombongan.

  4. MODE SOS DARURAT 4 LAPISAN
  • Kirim sinyal SOS dengan pilihan kendala (ban bocor, mesin bermasalah, butuh bantuan medis, dll.) lengkap dengan koordinat GPS dan alarm peringatan ke seluruh rombongan.
  • Dilengkapi retry otomatis saat sinyal putus-sambung, tampilan koordinat mentah, serta tombol fallback SMS ke kontak darurat pribadi.

  5. DIGITAL TOURING PASSPORT & 52 RIDER ACHIEVEMENTS
  • Kunjungan kota, provinsi, pulau, dan destinasi populer Nusantara terdeteksi otomatis dari perjalanan GPS asli (dilengkapi verifikasi anti-Fake GPS).
  • Kumpulkan 52 badge dari tier Bronze hingga Legendary, raih XP, dan naikkan rank hingga Level 50 Legendary Rider.

  6. AUTO-GENERATE STORY WHATSAPP & INSTAGRAM
  • Bagikan ringkasan touring (lengkap dengan jalur GPS, jarak, kecepatan, motor & plat) serta kartu Achievement dalam format Story 9:16, Post 1:1, atau Stiker Transparan langsung ke WhatsApp Status & Instagram Story.

  7. MANAJEMEN LOBI, QR UNDANGAN & IURAN TOURING
  • Buat tour dalam hitungan detik, undang teman lewat kode 6 karakter atau QR code, catat pre-ride safety checklist, dan kelola patungan/iuran rombongan secara transparan.

  Ngeng! Ngeng! Ngeng! Selamat berkendara dan utamakan keselamatan di jalan.
  ```
- **App Category:** `Auto & Vehicles` (atau `Maps & Navigation`)
- **Tags:** `Motorcycle`, `Navigation`, `GPS`, `Social`, `Travel`
- **Contact Email:** `sobirinjamo33@gmail.com`
- **Website:** `https://brapp.gm-tekno.com`
- **Privacy Policy URL:** `https://brapp.gm-tekno.com/privacy.html`

---

## 2. Langkah Upload di Google Play Console

1. **Pull cPanel dulu** agar `https://brapp.gm-tekno.com/privacy.html` sudah aktif online!
2. Buka [Google Play Console](https://play.google.com/console) → klik **Create app**:
   - App name: `Brendy App`
   - Default language: `Indonesian (id)`
   - App or game: `App`
   - Free or paid: `Free`
3. Di menu kiri **Grow → Store presence → Main store listing**:
   - Isi **App name**, **Short description**, **Full description** dari bagian 1 di atas.
   - Upload `app-icon-512.png`, `feature-graphic-1024x500.png`, dan kelima file `01_*.png` s.d. `05_*.png` dari folder `mobile/playstore_assets/`.
4. Di menu kiri **Policy and programs → App content**, isi satu per satu:
   - **Privacy policy:** masukkan `https://brapp.gm-tekno.com/privacy.html`.
   - **Ads:** pilih **No, my app does not contain ads**.
   - **App access:** pilih **All or some functionality is restricted** → tambah 1 akun demo untuk reviewer Google (contoh email & password akun uji coba yang sudah kamu daftarkan di `brapp.gm-tekno.com`, plus 1 kode tour aktif bila perlu).
   - **Content ratings (IARC):** isi kuesioner (tidak ada kekerasan/judi/konten dewasa; ada fitur interaksi pengguna/suara dalam grup privat → biasanya mendapat rating **Everyone / 3+** atau **Teen / 12+**).
   - **Target audience:** pilih **18 and over** (pengendara motor ber-SIM).
   - **News apps / Government apps / Financial features / Health:** pilih **No**.
   - **Data safety (Keamanan Data):**
     - Does your app collect or share any of the required user data types? → **Yes**
     - Is all of the user data collected by your app encrypted in transit? → **Yes**
     - Provide a way for users to request that their data is deleted? → **Yes** (link ke `https://brapp.gm-tekno.com/privacy.html`)
     - Data types collected (Shared = **No**):
       - **Personal info → Name & Email address:** Collected, Required, Purpose: *App functionality, Account management*.
       - **Location → Precise location:** Collected, Optional (hanya saat ride), Purpose: *App functionality*.
       - **Audio → Voice or sound recordings:** **TIDAK perlu dicentang** (karena WebRTC intercom hanya streaming real-time, tidak direkam/disimpan).
   - **Location permissions (`ACCESS_BACKGROUND_LOCATION`):**
     - Centang pernyataan bahwa aplikasi membutuhkan lokasi latar belakang untuk fitur inti.
     - **App functionality description (siap copas):**
       ```text
       Brendy App is a motorcycle touring companion app. Background location access is strictly required only after the rider explicitly taps "Mulai ride" (Start Ride) inside an active tour, so that the rider's live GPS location continues to be shared with their riding group, route track is accurately recorded, and emergency SOS coordinates remain up-to-date while the phone is locked inside a pocket or jacket during motorcycle riding. A persistent foreground notification is displayed throughout the ride, and background tracking stops immediately when the rider taps "Selesai ride".
       ```
     - **Video demo (jika diminta Play Console):** Rekam layar HP 15–30 detik (upload ke YouTube Unlisted) yang memperlihatkan: buka tour → tekan *Mulai ride* → muncul permintaan izin lokasi & notifikasi Foreground Service → kunci layar sebentar → buka lagi → posisi tetap ter-update → tekan *Selesai*.
   - **Foreground service permissions (`FOREGROUND_SERVICE_LOCATION`):**
     - Pilih use case **Location** dan tempel penjelasan yang sama seperti di atas.
5. **Upload file `.aab`:**
   - Untuk akun Play Console Personal baru: masuk ke **Testing → Closed testing** (wajib minimal 12 tester aktif selama 14 hari sebelum Production terbuka), atau jika akun Organization langsung ke **Production**.
   - Klik **Create new release** → upload `mobile/build/app/outputs/bundle/release/app-release.aab`.
   - Release name: `1.0.0 (1)`
   - Release notes:
     ```text
     Rilis perdana Brendy App untuk Android!
     • Peta live rombongan touring & navigasi motor non-tol
     • GPS tetap aktif saat layar terkunci (Background Foreground Service)
     • Peta offline & sinkronisasi otomatis saat melewati area blank spot
     • Intercom suara rombongan & tombol SOS darurat 4 lapisan
     • Digital Touring Passport, 52 Rider Achievements & Story Share WA/IG
     ```
   - Klik **Save → Next → Start rollout / Send for review**!
