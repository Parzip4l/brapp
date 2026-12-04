# Achievement Implementation Status

## Phase 1 — Core Achievement System (SELESAI)
- [x] Migrasi `database/migrations/009_gamification_core.mysql.sql` + `schema.mysql.sql` & `schema.sqlite.sql`
- [x] Centralized catalog (`api/lib/gamification/Catalog.php`): 8 kategori, 5 tier, 40 main + 12 special = 52 badge, 50 level, 7 rank, XP rules
- [x] XP Ledger idempoten (`XpService.php`), Evaluator terarah (`Evaluator.php`), Orkestrasi & anti-cheat (`AchievementService.php`)
- [x] Hook evaluasi otomatis di `tours_finish()` (`api/routes/history.php`)
- [x] Rider-facing API (`api/routes/achievements.php`): summary, collection, detail, category, featured, xp history, notifications
- [x] CLI Historical Backfill (`api/cli/backfill_achievements.php`) dengan `--dry-run`, `--user-id`, `--batch`, `--silent`
- [x] Frontend: `BadgeIcon.tsx` (52 SVG), `AchievementsPage.tsx`, `NotificationBell.tsx`, integrasi Rank/Level & Featured Badges di `ProfilePage.tsx`
- [x] Automated tests (`tests/gamification_test.php`): 28/28 test lulus

## Phase 2 — Extended Achievements & Social Experience (SELESAI)
- [x] Migrasi `database/migrations/010_gamification_extended.mysql.sql` (`tour_safety_checklists`, `rider_visited_destinations`)
- [x] Pre-ride Safety Checklist interaktif (`api/routes/checklist.php`, `TourExtras.tsx`) → `Responsible Rider` (+20 XP saat tour selesai)
- [x] Destination Check-in dengan validasi geofence GPS (`api/routes/checkins.php`, `TourExtras.tsx`) → `Destination Collector`, `Mountain Hunter`, `Coastal Rider`, `Camping Rider`
- [x] Integrasi `Helping Hand` saat `sos_resolve` (`api/routes/sos.php`)
- [x] Achievement Unlock Modal animasi ringan (`AchievementUnlockModal.tsx`, otomatis nonaktif saat di `/tour/`)
- [x] Shareable Achievement Card (`ShareAchievementCard.tsx`, export PNG 1:1 & 9:16 via Canvas)
- [x] Public Rider Showcase (`GET /api/riders/{id}/showcase`, `RiderShowcaseModal.tsx`) dengan proteksi privasi
- [x] Automated tests (`tests/gamification_test.php`): seluruh skenario Phase 1 + Phase 2 lulus

## Phase 3 — Digital Touring Passport (SELESAI)
- [x] Migrasi `database/migrations/011_passport_regions.mysql.sql` (`rider_visited_regions`, `passport_stamps`)
- [x] Dataset referensi wilayah Indonesia (`api/lib/gamification/data/regions_id.json`, 38 provinsi, 514 kab/kota, 7 kepulauan) & `RegionLookup.php`
- [x] `PassportService.php` & endpoint `/api/passport`, `/api/passport/stamps`, `/api/passport/timeline`
- [x] Evaluasi otomatis `Territory Hunter`, `Island Hopper`, `Border Crosser`, +50 XP kota baru, & stempel destinasi/wilayah
- [x] Frontend `PassportPage.tsx` (`#/paspor`): Cover Paspor, % Eksplorasi Indonesia, Stempel berfilter + pagination, Peta Eksplorasi MapLibre, dan Timeline perjalanan
- [x] Automated tests (`tests/gamification_test.php`): 44/44 test (Phase 1 + Phase 2 + Phase 3) lulus
