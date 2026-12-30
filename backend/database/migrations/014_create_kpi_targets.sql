-- Dijalankan MANUAL oleh pemilik, hanya sekali (setelah 001-013).
-- Target KPI bulanan, satu baris per bulan, berlaku untuk semua EC.
-- Diisi lewat POST /api/sync/targets (upsert). Bila bulan berjalan belum punya baris,
-- backend memakai angka cadangan, jadi migrasi ini boleh dijalankan kapan saja.
CREATE TABLE IF NOT EXISTS kpi_targets (
    `month` CHAR(7) NOT NULL,
    daily_leads INT UNSIGNED NOT NULL,
    daily_bookings INT UNSIGNED NOT NULL,
    monthly_leads INT UNSIGNED NOT NULL,
    monthly_bookings INT UNSIGNED NOT NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`month`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
