# Achievement & Gamification Architecture (System-Defined)

Brendy App menggunakan arsitektur gamifikasi **system-defined** (tanpa admin panel / dynamic rule builder) yang selaras dengan hosting cPanel PHP 8.1+ & MySQL/SQLite.

## Komponen Backend (`api/lib/gamification/`)
- **`Catalog.php`**: Single source of truth untuk 8 kategori utama, 5 tier (`Bronze`–`Legendary`), 40 badge utama, 12 special badge (total 52), 50 individual level threshold, 7 global rider rank, XP rewards, dan threshold kualifikasi anti-cheat.
- **`XpService.php`**: Ledger transaksi XP idempoten (`rider_xp_transactions.idempotency_key`), kalkulasi ulang level & rank dari ledger, dan query pagination riwayat XP.
- **`Evaluator.php`**: Evaluasi terarah hanya untuk metric yang berubah pada event tertentu. Progress disimpan ke `rider_achievement_progress`; badge terbuka dicatat ke `rider_achievements` tanpa pernah menghapus pencapaian historis.
- **`AchievementService.php`**: Orkestrasi atomik per rider pada `onTourFinished()` (dipanggil dari `tours_finish()` di `api/routes/history.php`) dan `ensureAccountBadges()`, lengkap dengan idempotency guard (`processed_domain_events`), anti-cheat classification (`verified`/`flagged`/`rejected`), dan notifikasi konsolidasi (`rider_notifications`).

## Komponen Frontend (`frontend/src/`)
- **`components/BadgeIcon.tsx`**: Generator 52 badge SVG skalabel (simbol unik per kategori, bentuk & ornamen unik per tier, kompatibel tema siang/malam + state terkunci).
- **`pages/AchievementsPage.tsx`**: Dashboard Pencapaian (`#/pencapaian`), Koleksi berfilter, Detail Kategori (`#/pencapaian/kategori/:code`), Detail Badge (`#/pencapaian/:code`), Riwayat XP, dan pemilih maks 3 Featured Badges.
- **`components/NotificationBell.tsx`**: Inbox notifikasi in-app di `Header.tsx` (tidak ditampilkan saat live ride).
- **`pages/ProfilePage.tsx`**: Strip Global Rank, Level, XP bar, Featured Badges, dan menu menuju `#/pencapaian`.
