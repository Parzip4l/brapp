-- Migrasi 013: Nomor kontak darurat (SMS SOS saat offline) pada tabel users.
-- Non-destructive & idempoten (aman dijalankan ulang di MySQL/MariaDB).

SET @sql := IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'emergency_phone') = 0,
  'ALTER TABLE users ADD COLUMN emergency_phone VARCHAR(24) NOT NULL DEFAULT ''''', 'SELECT 1'
);
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
