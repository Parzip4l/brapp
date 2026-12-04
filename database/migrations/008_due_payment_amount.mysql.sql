-- Migrasi 008: Nominal dinamis per pembayaran rider pada iuran touring.
-- Jalankan lewat phpMyAdmin di database yang sudah ada.

ALTER TABLE tour_due_payments
  ADD COLUMN amount INT UNSIGNED NOT NULL DEFAULT 0 AFTER status;
