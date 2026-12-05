-- Migrasi 015: Token autentikasi mobile (Flutter Background GPS saat lock screen).
-- Non-destructive & idempotent: aman dijalankan berulang di phpMyAdmin (MySQL/MariaDB).

CREATE TABLE IF NOT EXISTS user_tokens (
  token_hash   CHAR(64)     NOT NULL PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  device_name  VARCHAR(80)  NOT NULL DEFAULT 'mobile',
  created_at   INT UNSIGNED NOT NULL,
  last_used_at INT UNSIGNED NOT NULL,
  expires_at   INT UNSIGNED NOT NULL,
  INDEX idx_ut_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
