-- Dijalankan MANUAL oleh pemilik, hanya sekali.
-- TIDAK perlu dijalankan agar kode baru berfungsi: tidak ada kode yang membaca atau menulis `role`.
-- Baris yang sudah ada otomatis bernilai 'EC' (DEFAULT).
ALTER TABLE ec_accounts ADD COLUMN role ENUM('EC') NOT NULL DEFAULT 'EC';
