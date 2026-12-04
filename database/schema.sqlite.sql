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
  stay_min     INTEGER NOT NULL DEFAULT 0,
  note         TEXT NOT NULL DEFAULT '',
  leg_distance INTEGER NULL,
  leg_duration INTEGER NULL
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
  track      TEXT NULL,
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
