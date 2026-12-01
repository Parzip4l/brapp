-- Migrasi: menyelesaikan tour & riwayat. Jalankan sekali lewat phpMyAdmin.
ALTER TABLE tours ADD COLUMN ended_at INT UNSIGNED NULL;

CREATE TABLE tour_results (
  tour_id    INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  distance_m INT UNSIGNED NOT NULL DEFAULT 0,
  moving_s   INT UNSIGNED NOT NULL DEFAULT 0,
  avg_kmh    FLOAT NOT NULL DEFAULT 0,
  max_kmh    FLOAT NOT NULL DEFAULT 0,
  first_at   INT UNSIGNED NULL,
  last_at    INT UNSIGNED NULL,
  track      MEDIUMTEXT NULL,
  PRIMARY KEY (tour_id, user_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
