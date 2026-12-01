-- Migrasi: tombol darurat (SOS). Jalankan sekali lewat phpMyAdmin.
CREATE TABLE tour_alerts (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tour_id     INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  reason      VARCHAR(20)  NOT NULL,
  note        VARCHAR(200) NOT NULL DEFAULT '',
  lat         DOUBLE NULL,
  lng         DOUBLE NULL,
  acks        VARCHAR(500) NOT NULL DEFAULT '[]',
  created_at  INT UNSIGNED NOT NULL,
  resolved_at INT UNSIGNED NULL,
  INDEX idx_active (tour_id, resolved_at),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
