-- Migrasi 010: Extended Achievements Phase 2 (Pre-ride Safety Checklist & Destination Check-in).
-- Non-destructive migration. Jalankan lewat phpMyAdmin setelah migrasi 009.

CREATE TABLE IF NOT EXISTS tour_safety_checklists (
  tour_id      INT UNSIGNED NOT NULL,
  user_id      INT UNSIGNED NOT NULL,
  items_json   VARCHAR(500) NOT NULL DEFAULT '[]',
  completed_at INT UNSIGNED NOT NULL,
  counted_at   INT UNSIGNED NULL,
  PRIMARY KEY (tour_id, user_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rider_visited_destinations (
  user_id               INT UNSIGNED NOT NULL,
  destination_uid       VARCHAR(120) NOT NULL,
  name                  VARCHAR(120) NOT NULL,
  destination_type      VARCHAR(24)  NOT NULL DEFAULT 'other',
  lat                   DOUBLE       NOT NULL,
  lng                   DOUBLE       NOT NULL,
  visited_at            INT UNSIGNED NOT NULL,
  source_tour_public_id VARCHAR(16)  NULL,
  PRIMARY KEY (user_id, destination_uid),
  INDEX idx_rvd_type (user_id, destination_type),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
