-- JANGAN dijalankan oleh siapa pun selain pemilik proyek; dijalankan MANUAL.
-- Untuk tombol Hari H Reminder dan Tugas Leads:
--   (i)  task_type ENUM: 4 nilai lama (urutan sama) + h0_reminder, leads_fu_h1/h3/h5.
--        Nilai baru ditambahkan DI AKHIR daftar, sehingga indeks nilai lama tidak bergeser
--        dan baris klik yang sudah ada tidak berubah.
--   (ii) class_date menjadi NULL: klik Leads tidak punya ClassDate.
-- MODIFY tidak menyentuh kolom lain maupun UNIQUE KEY
-- uq_ec_task_clicks_account_contact_type (ec_account_id, contact_key, task_type).
-- Booking tetap selalu mengisi class_date; hanya klik Leads yang NULL.
ALTER TABLE ec_task_clicks
    MODIFY task_type ENUM(
        'book_confirm',
        'h3_reminder',
        'h1_reminder',
        'fu_after_trial',
        'h0_reminder',
        'leads_fu_h1',
        'leads_fu_h3',
        'leads_fu_h5'
    ) NOT NULL,
    MODIFY class_date DATE NULL
        COMMENT 'ClassDate saat diklik (deteksi reschedule); NULL untuk klik Leads';
