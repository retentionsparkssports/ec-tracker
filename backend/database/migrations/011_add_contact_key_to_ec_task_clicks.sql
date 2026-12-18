-- Dijalankan manual oleh pemilik. LANGKAH PERTAMA: kolom ini harus ada sebelum
-- backend/scripts/backfill-contact-key.ts dijalankan. (Catatan: JANGAN dijalankan sebelum
-- backfill selesai berlaku untuk 012, bukan file ini.)
-- Urutan: 011 -> backfill dry-run -> backfill --apply -> cek konflik -> 012.
-- UNIQUE key lama tidak diubah di sini; itu dilakukan 012.
ALTER TABLE ec_task_clicks
    ADD COLUMN contact_key CHAR(64) NULL
        COMMENT 'sha256(nomor|anak|BU|TimeStamp), lihat backend/src/utils/contactKey.ts'
        AFTER ec_account_id;
