-- Migrasi 014: Hak akses Mode Monitor (Live Control Center read-only tanpa masuk rombongan & tanpa voice).
-- Non-destructive & idempotent: aman dijalankan berulang di phpMyAdmin (MySQL/MariaDB).

SET @has_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_monitor'
);
SET @sql := IF(
  @has_col = 0,
  'ALTER TABLE users ADD COLUMN is_monitor TINYINT(1) NOT NULL DEFAULT 0 AFTER emergency_phone',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Contoh aktivasi akun monitor (ganti dengan email akunmu di tab SQL phpMyAdmin):
-- UPDATE users SET is_monitor = 1 WHERE LOWER(email) = 'email-monitor@contoh.com';
