# Historical Achievement Backfill Guide

Script CLI: `api/cli/backfill_achievements.php`

## Contoh Penggunaan

```bash
# 1. Uji dry-run tanpa mengubah database
php api/cli/backfill_achievements.php --dry-run

# 2. Uji pada 1 rider terlebih dahulu
php api/cli/backfill_achievements.php --user-id=1

# 3. Jalankan backfill penuh secara silent (default: tanpa spam notifikasi)
php api/cli/backfill_achievements.php --batch=50 --silent
```

## Jaminan Keamanan
- **Idempoten & Resumable:** Setiap tour-user dicatat di `processed_domain_events` dan setiap XP di `rider_xp_transactions` (`idempotency_key` unik). Menjalankan ulang script tidak akan menggandakan statistik, badge, atau XP.
- **Silent by default:** Tidak mengirim notifikasi massal ke rider saat backfill historis dijalankan (gunakan `--notify` hanya jika memang dibutuhkan).
- **Verified data only:** Hanya tour selesai dengan `tour_results` terverifikasi yang dihitung; data historis yang tidak ada tidak pernah dikarang.
