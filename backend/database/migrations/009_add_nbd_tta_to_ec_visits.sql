-- SUDAH ADA di produksi. Jangan dijalankan di database yang sudah punya kolom ini.
-- Migrasi dokumentasi: hanya untuk database baru yang dibuat dari migrasi 001-008.
ALTER TABLE ec_visits
    ADD COLUMN `NBD` DATETIME NULL AFTER `no_paid_reason`,
    ADD COLUMN `TTA` INT NULL AFTER `NBD`;

ALTER TABLE ec_visits_staging
    ADD COLUMN `NBD` DATETIME NULL AFTER `no_paid_reason`,
    ADD COLUMN `TTA` INT NULL AFTER `NBD`;
