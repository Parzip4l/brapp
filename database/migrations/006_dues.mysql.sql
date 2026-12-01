-- Migrasi 006: Iuran touring dan verifikasi pembayaran anggota.
-- Jalankan lewat phpMyAdmin di database yang sudah ada.

CREATE TABLE IF NOT EXISTS tour_dues (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tour_id    INT UNSIGNED NOT NULL,
  title      VARCHAR(100) NOT NULL,
  amount     INT UNSIGNED NOT NULL,
  note       VARCHAR(300) NOT NULL DEFAULT '',
  created_at INT UNSIGNED NOT NULL,
  INDEX idx_tour (tour_id),
  FOREIGN KEY (tour_id) REFERENCES tours(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tour_due_payments (
  due_id      INT UNSIGNED NOT NULL,
  user_id     INT UNSIGNED NOT NULL,
  status      VARCHAR(16)  NOT NULL DEFAULT 'unpaid',
  claimed_at  INT UNSIGNED NULL,
  verified_at INT UNSIGNED NULL,
  PRIMARY KEY (due_id, user_id),
  FOREIGN KEY (due_id) REFERENCES tour_dues(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
