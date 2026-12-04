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
  stay_min     SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  note         VARCHAR(300) NOT NULL DEFAULT '',
  leg_distance INT UNSIGNED NULL,
  leg_duration INT UNSIGNED NULL,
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
  track      MEDIUMTEXT NULL,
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
