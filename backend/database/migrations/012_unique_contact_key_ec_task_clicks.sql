-- JANGAN dijalankan sebelum backfill tanpa konflik. Dijalankan manual oleh pemilik.
-- Syarat: kedua query ini harus mengembalikan 0 baris / nilai 0.
--   SELECT COUNT(*) FROM ec_task_clicks WHERE contact_key IS NULL;
--   SELECT ec_account_id, contact_key, task_type, COUNT(*) AS n
--     FROM ec_task_clicks GROUP BY ec_account_id, contact_key, task_type HAVING n > 1;
-- Satu statement agar atomik: jika salah satu langkah gagal, UNIQUE lama tidak hilang.
-- trial_response_key tetap disimpan sebagai riwayat, tetapi tidak lagi unik.
ALTER TABLE ec_task_clicks
    MODIFY contact_key CHAR(64) NOT NULL,
    DROP INDEX uq_ec_task_clicks_account_trial_type,
    ADD UNIQUE KEY uq_ec_task_clicks_account_contact_type
        (ec_account_id, contact_key, task_type);
