-- Migrasi: rute & itinerary tour. Jalankan sekali lewat phpMyAdmin kalau database sudah dibuat dari schema lama.
ALTER TABLE tours
  ADD COLUMN depart_at      INT UNSIGNED NULL,
  ADD COLUMN route_coords   MEDIUMTEXT   NULL,
  ADD COLUMN route_distance INT UNSIGNED NULL,
  ADD COLUMN route_duration INT UNSIGNED NULL;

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
