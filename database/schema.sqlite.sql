-- Schema SQLite, hanya untuk development lokal (php -S).
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  bike_name     TEXT NOT NULL DEFAULT '',
  bike_type     TEXT NOT NULL DEFAULT 'matic',
  bike_color    TEXT NOT NULL DEFAULT '#E0452B',
  plate         TEXT NOT NULL DEFAULT '',
  emergency_phone TEXT NOT NULL DEFAULT '',
  is_monitor    INTEGER NOT NULL DEFAULT 0,
  icon_url      TEXT NULL,
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tours (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  public_id   TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL,
  invite_code TEXT NOT NULL UNIQUE,
  owner_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  INTEGER NOT NULL,
  depart_at      INTEGER NULL,
  route_coords   TEXT NULL,
  route_distance INTEGER NULL,
  route_duration INTEGER NULL,
  ended_at       INTEGER NULL
);

CREATE TABLE IF NOT EXISTS tour_members (
  tour_id   INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL DEFAULT 0,
  sid       TEXT NOT NULL DEFAULT '',
  lat       REAL NULL,
  lng       REAL NULL,
  heading   REAL NULL,
  speed     REAL NULL,
  pos_at    INTEGER NULL,
  PRIMARY KEY (tour_id, user_id)
);

CREATE TABLE IF NOT EXISTS signals (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id    INTEGER NOT NULL,
  from_user  INTEGER NOT NULL,
  to_user    INTEGER NOT NULL,
  kind       TEXT NOT NULL,
  payload    TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_inbox ON signals (tour_id, to_user);

CREATE TABLE IF NOT EXISTS positions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id     INTEGER NOT NULL,
  user_id     INTEGER NOT NULL,
  lat         REAL NOT NULL,
  lng         REAL NOT NULL,
  heading     REAL NULL,
  speed       REAL NULL,
  accuracy    REAL NULL,
  altitude    REAL NULL,
  motion      REAL NULL,
  recorded_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_track ON positions (tour_id, user_id, recorded_at);

CREATE TABLE IF NOT EXISTS tour_stops (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id      INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  seq          INTEGER NOT NULL,
  name         TEXT NOT NULL,
  kind         TEXT NOT NULL DEFAULT 'rest',
  lat          REAL NOT NULL,
  lng          REAL NOT NULL,
  stay_min         INTEGER NOT NULL DEFAULT 0,
  note             TEXT NOT NULL DEFAULT '',
  destination_type TEXT NOT NULL DEFAULT '',
  leg_distance     INTEGER NULL,
  leg_duration     INTEGER NULL
);
CREATE INDEX IF NOT EXISTS idx_stops ON tour_stops (tour_id, seq);

CREATE TABLE IF NOT EXISTS tour_alerts (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id     INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL,
  reason      TEXT NOT NULL,
  note        TEXT NOT NULL DEFAULT '',
  lat         REAL NULL,
  lng         REAL NULL,
  acks        TEXT NOT NULL DEFAULT '[]',
  created_at  INTEGER NOT NULL,
  resolved_at INTEGER NULL
);
CREATE INDEX IF NOT EXISTS idx_alerts ON tour_alerts (tour_id, resolved_at);

CREATE TABLE IF NOT EXISTS tour_results (
  tour_id    INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL,
  distance_m INTEGER NOT NULL DEFAULT 0,
  moving_s   INTEGER NOT NULL DEFAULT 0,
  avg_kmh    REAL NOT NULL DEFAULT 0,
  max_kmh    REAL NOT NULL DEFAULT 0,
  first_at   INTEGER NULL,
  last_at    INTEGER NULL,
  track               TEXT NULL,
  verification_status TEXT NOT NULL DEFAULT 'verified',
  cheat_score         INTEGER NOT NULL DEFAULT 0,
  cheat_flags         TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (tour_id, user_id)
);

CREATE TABLE IF NOT EXISTS tour_dues (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  tour_id    INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  title      TEXT NOT NULL,
  amount     INTEGER NOT NULL,
  note       TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_dues ON tour_dues (tour_id);

CREATE TABLE IF NOT EXISTS tour_due_payments (
  due_id      INTEGER NOT NULL REFERENCES tour_dues(id) ON DELETE CASCADE,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'unpaid',
  amount      INTEGER NOT NULL DEFAULT 0,
  claimed_at  INTEGER NULL,
  verified_at INTEGER NULL,
  PRIMARY KEY (due_id, user_id)
);

CREATE TABLE IF NOT EXISTS password_resets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_resets ON password_resets (user_id);

CREATE TABLE IF NOT EXISTS rider_statistics (
  user_id               INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  total_xp              INTEGER NOT NULL DEFAULT 0,
  level                 INTEGER NOT NULL DEFAULT 1,
  rank_code             TEXT NOT NULL DEFAULT 'rookie_rider',
  total_distance_m      INTEGER NOT NULL DEFAULT 0,
  completed_tours       INTEGER NOT NULL DEFAULT 0,
  completed_group_rides INTEGER NOT NULL DEFAULT 0,
  organized_tours       INTEGER NOT NULL DEFAULT 0,
  visited_cities        INTEGER NOT NULL DEFAULT 0,
  visited_provinces     INTEGER NOT NULL DEFAULT 0,
  visited_islands       INTEGER NOT NULL DEFAULT 0,
  visited_destinations  INTEGER NOT NULL DEFAULT 0,
  completed_checklists  INTEGER NOT NULL DEFAULT 0,
  active_months         INTEGER NOT NULL DEFAULT 0,
  featured_badges       TEXT NOT NULL DEFAULT '[]',
  updated_at            INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rider_achievements (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_code      TEXT NOT NULL,
  rule_version          TEXT NOT NULL DEFAULT '1.0',
  unlocked_at           INTEGER NOT NULL,
  source_event_id       TEXT NOT NULL DEFAULT '',
  source_tour_public_id TEXT NULL,
  xp_awarded            INTEGER NOT NULL DEFAULT 0,
  UNIQUE (user_id, achievement_code)
);
CREATE INDEX IF NOT EXISTS idx_rider_unlocked ON rider_achievements (user_id, unlocked_at);

CREATE TABLE IF NOT EXISTS rider_achievement_progress (
  user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_code TEXT NOT NULL,
  current_value    INTEGER NOT NULL DEFAULT 0,
  target_value     INTEGER NOT NULL DEFAULT 0,
  updated_at       INTEGER NOT NULL,
  PRIMARY KEY (user_id, achievement_code)
);

CREATE TABLE IF NOT EXISTS rider_xp_transactions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  source_event    TEXT NOT NULL,
  reference_id    TEXT NOT NULL DEFAULT '',
  amount          INTEGER NOT NULL,
  note            TEXT NOT NULL DEFAULT '',
  created_at      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_xp_user ON rider_xp_transactions (user_id, created_at);

CREATE TABLE IF NOT EXISTS processed_domain_events (
  event_key    TEXT PRIMARY KEY,
  event_type   TEXT NOT NULL,
  user_id      INTEGER NOT NULL,
  processed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_pde_user ON processed_domain_events (user_id, processed_at);

CREATE TABLE IF NOT EXISTS rider_active_months (
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ym            TEXT NOT NULL,
  first_tour_id INTEGER NULL,
  created_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, ym)
);

CREATE TABLE IF NOT EXISTS rider_notifications (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind         TEXT NOT NULL,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL DEFAULT '',
  payload_json TEXT NULL,
  deep_link    TEXT NOT NULL DEFAULT '',
  read_at      INTEGER NULL,
  created_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notif_user ON rider_notifications (user_id, read_at, created_at);

CREATE TABLE IF NOT EXISTS tour_safety_checklists (
  tour_id      INTEGER NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  items_json   TEXT NOT NULL DEFAULT '[]',
  completed_at INTEGER NOT NULL,
  counted_at   INTEGER NULL,
  PRIMARY KEY (tour_id, user_id)
);

CREATE TABLE IF NOT EXISTS rider_visited_destinations (
  user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  destination_uid       TEXT NOT NULL,
  name                  TEXT NOT NULL,
  destination_type      TEXT NOT NULL DEFAULT 'other',
  lat                   REAL NOT NULL,
  lng                   REAL NOT NULL,
  visited_at            INTEGER NOT NULL,
  source_tour_public_id TEXT NULL,
  PRIMARY KEY (user_id, destination_uid)
);
CREATE INDEX IF NOT EXISTS idx_rvd_type ON rider_visited_destinations (user_id, destination_type);

CREATE TABLE IF NOT EXISTS rider_visited_regions (
  user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  region_id             TEXT NOT NULL,
  region_name           TEXT NOT NULL,
  province_id           TEXT NOT NULL,
  province_name         TEXT NOT NULL,
  island_code           TEXT NOT NULL,
  first_visit_at        INTEGER NOT NULL,
  last_visit_at         INTEGER NOT NULL,
  visit_count           INTEGER NOT NULL DEFAULT 1,
  source_tour_public_id TEXT NULL,
  PRIMARY KEY (user_id, region_id)
);
CREATE INDEX IF NOT EXISTS idx_rvr_prov ON rider_visited_regions (user_id, province_id);
CREATE INDEX IF NOT EXISTS idx_rvr_island ON rider_visited_regions (user_id, island_code);

CREATE TABLE IF NOT EXISTS passport_stamps (
  id                    INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stamp_key             TEXT NOT NULL,
  stamp_type            TEXT NOT NULL DEFAULT 'region',
  label                 TEXT NOT NULL,
  region_or_dest_id     TEXT NOT NULL,
  province_name         TEXT NOT NULL DEFAULT '',
  island_code           TEXT NOT NULL DEFAULT '',
  destination_type      TEXT NOT NULL DEFAULT '',
  lat                   REAL NULL,
  lng                   REAL NULL,
  first_visit_at        INTEGER NOT NULL,
  last_visit_at         INTEGER NOT NULL,
  visit_count           INTEGER NOT NULL DEFAULT 1,
  source_tour_public_id TEXT NULL,
  UNIQUE (user_id, stamp_key)
);
CREATE INDEX IF NOT EXISTS idx_stamp_user ON passport_stamps (user_id, last_visit_at);

CREATE TABLE IF NOT EXISTS user_tokens (
  token_hash   TEXT PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_name  TEXT    NOT NULL DEFAULT 'mobile',
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  expires_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ut_user ON user_tokens (user_id);
