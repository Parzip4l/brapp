-- Migrasi 009: Core Rider Achievement & Gamification System (Phase 1).
-- Non-destructive & idempoten (aman dijalankan ulang di MySQL/MariaDB lewat phpMyAdmin).

SET @has_col := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'tour_results'
    AND COLUMN_NAME = 'verification_status'
);
SET @sql := IF(
  @has_col = 0,
  'ALTER TABLE tour_results ADD COLUMN verification_status VARCHAR(16) NOT NULL DEFAULT ''verified''',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS rider_statistics (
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

CREATE TABLE IF NOT EXISTS rider_achievements (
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

CREATE TABLE IF NOT EXISTS rider_achievement_progress (
  user_id          INT UNSIGNED NOT NULL,
  achievement_code VARCHAR(64)  NOT NULL,
  current_value    BIGINT UNSIGNED NOT NULL DEFAULT 0,
  target_value     BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at       INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, achievement_code),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rider_xp_transactions (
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

CREATE TABLE IF NOT EXISTS processed_domain_events (
  event_key    VARCHAR(160) NOT NULL PRIMARY KEY,
  event_type   VARCHAR(64)  NOT NULL,
  user_id      INT UNSIGNED NOT NULL,
  processed_at INT UNSIGNED NOT NULL,
  INDEX idx_pde_user (user_id, processed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rider_active_months (
  user_id       INT UNSIGNED NOT NULL,
  ym            CHAR(7)      NOT NULL,
  first_tour_id INT UNSIGNED NULL,
  created_at    INT UNSIGNED NOT NULL,
  PRIMARY KEY (user_id, ym),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rider_notifications (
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
