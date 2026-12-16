-- JANGAN dijalankan sebelum disetujui pemilik proyek.
-- Klik tombol halaman Tugas, satu baris per (akun EC, trial, jenis tombol).
-- WA Confirm tidak disimpan di sini karena statusnya hanya dari sheet.
CREATE TABLE ec_task_clicks (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    ec_account_id BIGINT UNSIGNED NOT NULL,
    trial_response_key VARCHAR(255)
        CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    task_type ENUM(
        'book_confirm',
        'h3_reminder',
        'h1_reminder',
        'fu_after_trial'
    ) NOT NULL,
    class_date DATE NOT NULL COMMENT 'ClassDate saat diklik, untuk deteksi reschedule',
    clicked_date DATE NOT NULL COMMENT 'Tanggal klik per kalender WIB',
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY uq_ec_task_clicks_account_trial_type
        (ec_account_id, trial_response_key, task_type)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
