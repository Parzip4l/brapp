-- Brapp schema untuk MySQL / MariaDB (cPanel).
-- Import lewat phpMyAdmin: pilih database → Import → file ini.
-- Semua waktu disimpan sebagai unix timestamp (INT) agar sama di MySQL dan SQLite.

SET NAMES utf8mb4;

CREATE TABLE users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name          VARCHAR(60)  NOT NULL,
  bike_name     VARCHAR(60)  NOT NULL DEFAULT '',
  bike_type     VARCHAR(20)  NOT NULL DEFAULT 'matic',
  bike_color    VARCHAR(7)   NOT NULL DEFAULT '#E0452B',
  plate         VARCHAR(10)  NOT NULL DEFAULT '',
  emergency_phone VARCHAR(24) NOT NULL DEFAULT '',
  is_monitor    TINYINT(1)   NOT NULL DEFAULT 0,
  icon_url      VARCHAR(255) NULL,
  created_at    INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE tours (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  public_id   VARCHAR(16)  NOT NULL UNIQUE,
  name        VARCHAR(80)  NOT NULL,
  invite_code VARCHAR(8)   NOT NULL UNIQUE,
  owner_id    INT UNSIGNED NOT NULL,
  created_at  INT UNSIGNED NOT NULL,
  depart_at      INT UNSIGNED NULL,
  route_coords   MEDIUMTEXT   NULL,
  route_distance INT UNSIGNED NULL,
  route_duration INT UNSIGNED NULL,
  ended_at       INT UNSIGNED NULL,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE tour_members (
  tour_id   INT UNSIGNED NOT NULL,
  user_id   INT UNSIGNED NOT NULL,
  joined_at INT UNSIGNED NOT NULL,
  last_seen INT UNSIGNED NOT NULL DEFAULT 0,
  sid       VARCHAR(40)  NOT NULL DEFAULT '',
  lat       DOUBLE NULL,
  lng       DOUBLE NULL,
  heading   FLOAT  NULL,
  speed     FLOAT  NULL,
  pos_at    INT UNSIGNED NULL,
  PRIMARY KEY (tour_id, user_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Kotak pesan signaling WebRTC (offer/answer). Dihapus setelah dibaca.
CREATE TABLE signals (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tour_id    INT UNSIGNED NOT NULL,
  from_user  INT UNSIGNED NOT NULL,
  to_user    INT UNSIGNED NOT NULL,
  kind       VARCHAR(20)  NOT NULL,
  payload    MEDIUMTEXT   NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  INDEX idx_inbox (tour_id, to_user),
  INDEX idx_age (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Riwayat rute (disimpan tiap ±15 detik per rider).
CREATE TABLE positions (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tour_id     INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  lat         DOUBLE NOT NULL,
  lng         DOUBLE NOT NULL,
  heading     FLOAT  NULL,
  speed       FLOAT  NULL,
  accuracy    FLOAT  NULL,
  altitude    FLOAT  NULL,
  motion      FLOAT  NULL,
  recorded_at INT UNSIGNED NOT NULL,
  INDEX idx_track (tour_id, user_id, recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Titik-titik rute (titik kumpul, rest area, SPBU, makan, foto, hotel, tujuan) berurutan.
CREATE TABLE tour_stops (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tour_id      INT UNSIGNED NOT NULL,
  seq          SMALLINT UNSIGNED NOT NULL,
  name         VARCHAR(120) NOT NULL,
  kind         VARCHAR(12)  NOT NULL DEFAULT 'rest',
  lat          DOUBLE NOT NULL,
  lng          DOUBLE NOT NULL,
  stay_min         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  note             VARCHAR(300) NOT NULL DEFAULT '',
  destination_type VARCHAR(24)  NOT NULL DEFAULT '',
  leg_distance     INT UNSIGNED NULL,
  leg_duration     INT UNSIGNED NULL,
  INDEX idx_tour (tour_id, seq),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Permintaan bantuan darurat (SOS) dari rider. acks = daftar ID rider yang menuju lokasi.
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

-- Ringkasan per rider setelah tour diselesaikan. track = jejak yang sudah disederhanakan [[lng,lat],...].
CREATE TABLE tour_results (
  tour_id    INT UNSIGNED NOT NULL,
  user_id    INT UNSIGNED NOT NULL,
  distance_m INT UNSIGNED NOT NULL DEFAULT 0,
  moving_s   INT UNSIGNED NOT NULL DEFAULT 0,
  avg_kmh    FLOAT NOT NULL DEFAULT 0,
  max_kmh    FLOAT NOT NULL DEFAULT 0,
  first_at   INT UNSIGNED NULL,
  last_at    INT UNSIGNED NULL,
  track               MEDIUMTEXT NULL,
  verification_status VARCHAR(16) NOT NULL DEFAULT 'verified',
  cheat_score         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  cheat_flags         VARCHAR(300) NOT NULL DEFAULT '[]',
  PRIMARY KEY (tour_id, user_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Iuran touring yang dibuat pemilik tour, beserta status pembayaran tiap anggota.
CREATE TABLE tour_dues (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tour_id    INT UNSIGNED NOT NULL,
  title      VARCHAR(100) NOT NULL,
  amount     INT UNSIGNED NOT NULL,
  note       VARCHAR(300) NOT NULL DEFAULT '',
  created_at INT UNSIGNED NOT NULL,
  INDEX idx_tour (tour_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE tour_due_payments (
  due_id      INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  status      VARCHAR(16)  NOT NULL DEFAULT 'unpaid',
  amount      INT UNSIGNED NOT NULL DEFAULT 0,
  claimed_at  INT UNSIGNED NULL,
  verified_at INT UNSIGNED NULL,
  PRIMARY KEY (due_id, user_id),
  FOREIGN KEY (due_id) REFERENCES tour_dues(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Kode reset password (lupa password), berlaku 15 menit.
CREATE TABLE password_resets (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id    INT UNSIGNED NOT NULL,
  code_hash  VARCHAR(64)  NOT NULL,
  attempts   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at INT UNSIGNED NOT NULL,
  created_at INT UNSIGNED NOT NULL,
  INDEX idx_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Core Gamification & Achievement System (Phase 1)
CREATE TABLE rider_statistics (
  user_id               INT UNSIGNED NOT NULL PRIMARY KEY,
  total_xp              INT UNSIGNED NOT NULL DEFAULT 0,
  level                 SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  rank_code             VARCHAR(32) NOT NULL DEFAULT 'rookie_rider',
  total_distance_m      BIGINT UNSIGNED NOT NULL DEFAULT 0,
  completed_tours       INT UNSIGNED NOT NULL DEFAULT 0,
  completed_group_rides INT UNSIGNED NOT NULL DEFAULT 0,
  organized_tours       INT UNSIGNED NOT NULL DEFAULT 0,
  visited_cities        INT UNSIGNED NOT NULL DEFAULT 0,
  visited_provinces     INT UNSIGNED NOT NULL DEFAULT 0,
  visited_islands       INT UNSIGNED NOT NULL DEFAULT 0,
  visited_destinations  INT UNSIGNED NOT NULL DEFAULT 0,
  completed_checklists  INT UNSIGNED NOT NULL DEFAULT 0,
  active_months         INT UNSIGNED NOT NULL DEFAULT 0,
  featured_badges       VARCHAR(255) NOT NULL DEFAULT '[]',
  updated_at            INT UNSIGNED NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rider_achievements (
  id                    INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id               INT UNSIGNED NOT NULL,
  achievement_code      VARCHAR(64)  NOT NULL,
  rule_version          VARCHAR(16)  NOT NULL DEFAULT '1.0',
  unlocked_at           INT UNSIGNED NOT NULL,
  source_event_id       VARCHAR(120) NOT NULL DEFAULT '',
  source_tour_public_id VARCHAR(16)  NULL,
  xp_awarded            INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_rider_ach (user_id, achievement_code),
  INDEX idx_rider_unlocked (user_id, unlocked_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rider_achievement_progress (
  user_id          INT UNSIGNED NOT NULL,
  achievement_code VARCHAR(64)  NOT NULL,
  current_value    BIGINT UNSIGNED NOT NULL DEFAULT 0,
  target_value     BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at       INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, achievement_code),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rider_xp_transactions (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id         INT UNSIGNED NOT NULL,
  idempotency_key VARCHAR(160) NOT NULL UNIQUE,
  source_event    VARCHAR(64)  NOT NULL,
  reference_id    VARCHAR(100) NOT NULL DEFAULT '',
  amount          INT          NOT NULL,
  note            VARCHAR(200) NOT NULL DEFAULT '',
  created_at      INT UNSIGNED NOT NULL,
  INDEX idx_xp_user (user_id, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE processed_domain_events (
  event_key    VARCHAR(160) NOT NULL PRIMARY KEY,
  event_type   VARCHAR(64)  NOT NULL,
  user_id      INT UNSIGNED NOT NULL,
  processed_at INT UNSIGNED NOT NULL,
  INDEX idx_pde_user (user_id, processed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rider_active_months (
  user_id       INT UNSIGNED NOT NULL,
  ym            CHAR(7)      NOT NULL,
  first_tour_id INT UNSIGNED NULL,
  created_at    INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, ym),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rider_notifications (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  kind         VARCHAR(40)  NOT NULL,
  title        VARCHAR(140) NOT NULL,
  body         VARCHAR(300) NOT NULL DEFAULT '',
  payload_json MEDIUMTEXT   NULL,
  deep_link    VARCHAR(160) NOT NULL DEFAULT '',
  read_at      INT UNSIGNED NULL,
  created_at   INT UNSIGNED NOT NULL,
  INDEX idx_notif_user (user_id, read_at, created_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Extended Achievements Phase 2: Pre-ride Safety Checklist & Destination Check-in
CREATE TABLE tour_safety_checklists (
  tour_id      INT UNSIGNED NOT NULL,
  user_id      INT UNSIGNED NOT NULL,
  items_json   VARCHAR(500) NOT NULL DEFAULT '[]',
  completed_at INT UNSIGNED NOT NULL,
  counted_at   INT UNSIGNED NULL,
  PRIMARY KEY (tour_id, user_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE rider_visited_destinations (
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

-- Digital Touring Passport & Wilayah Eksplorasi (Phase 3)
CREATE TABLE rider_visited_regions (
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

CREATE TABLE passport_stamps (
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

-- Token Bearer untuk aplikasi mobile (background GPS saat layar terkunci).
CREATE TABLE user_tokens (
  token_hash   CHAR(64)     NOT NULL PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  device_name  VARCHAR(80)  NOT NULL DEFAULT 'mobile',
  created_at   INT UNSIGNED NOT NULL,
  last_used_at INT UNSIGNED NOT NULL,
  expires_at   INT UNSIGNED NOT NULL,
  INDEX idx_ut_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
