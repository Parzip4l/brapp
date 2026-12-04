-- Migrasi 011: Digital Touring Passport & Wilayah Eksplorasi (Phase 3).
-- Non-destructive & idempoten. Jalankan lewat phpMyAdmin setelah migrasi 010.

CREATE TABLE IF NOT EXISTS rider_visited_regions (
  user_id               INT UNSIGNED NOT NULL,
  region_id             VARCHAR(32)  NOT NULL,
  region_name           VARCHAR(100) NOT NULL,
  province_id           VARCHAR(16)  NOT NULL,
  province_name         VARCHAR(100) NOT NULL,
  island_code           VARCHAR(24)  NOT NULL,
  first_visit_at        INT UNSIGNED NOT NULL,
  last_visit_at         INT UNSIGNED NOT NULL,
  visit_count           INT UNSIGNED NOT NULL DEFAULT 1,
  source_tour_public_id VARCHAR(16)  NULL,
  PRIMARY KEY (user_id, region_id),
  INDEX idx_rvr_prov (user_id, province_id),
  INDEX idx_rvr_island (user_id, island_code),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS passport_stamps (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id               INT UNSIGNED NOT NULL,
  stamp_key             VARCHAR(140) NOT NULL,
  stamp_type            VARCHAR(20)  NOT NULL DEFAULT 'region',
  label                 VARCHAR(120) NOT NULL,
  region_or_dest_id     VARCHAR(120) NOT NULL,
  province_name         VARCHAR(100) NOT NULL DEFAULT '',
  island_code           VARCHAR(24)  NOT NULL DEFAULT '',
  destination_type      VARCHAR(24)  NOT NULL DEFAULT '',
  lat                   DOUBLE       NULL,
  lng                   DOUBLE       NULL,
  first_visit_at        INT UNSIGNED NOT NULL,
  last_visit_at         INT UNSIGNED NOT NULL,
  visit_count           INT UNSIGNED NOT NULL DEFAULT 1,
  source_tour_public_id VARCHAR(16)  NULL,
  UNIQUE KEY uq_user_stamp (user_id, stamp_key),
  INDEX idx_stamp_user (user_id, last_visit_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
