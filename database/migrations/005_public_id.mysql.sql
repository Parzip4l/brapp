-- Migrasi: ID acak untuk tour supaya URL tidak memakai angka urut (/tour/1, /tour/2, ...).
-- Jalankan sekali lewat phpMyAdmin. Tour lama otomatis mendapat ID acak.
ALTER TABLE tours ADD COLUMN public_id VARCHAR(16) NULL;
UPDATE tours SET public_id = LOWER(SUBSTRING(REPLACE(UUID(), '-', ''), 1, 12)) WHERE public_id IS NULL;
-- UUID() berurutan menurut waktu; campur dengan MD5 acak supaya tidak bisa ditebak.
UPDATE tours SET public_id = LOWER(SUBSTRING(MD5(CONCAT(id, RAND(), public_id)), 1, 12));
ALTER TABLE tours MODIFY public_id VARCHAR(16) NOT NULL, ADD UNIQUE KEY uq_public_id (public_id);
