CREATE TABLE sync_batches (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    sync_id CHAR(36) NOT NULL,
    batch_number INT UNSIGNED NOT NULL,
    total_batches INT UNSIGNED NOT NULL,
    status ENUM('processing', 'success', 'failed')
        NOT NULL DEFAULT 'processing',
    payload_hash CHAR(64) NOT NULL,
    total_records INT UNSIGNED NOT NULL DEFAULT 0,
    inserted_records INT UNSIGNED NOT NULL DEFAULT 0,
    updated_records INT UNSIGNED NOT NULL DEFAULT 0,
    error_message TEXT NULL,
    started_at DATETIME NOT NULL,
    completed_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_sync_batches_number (sync_id, batch_number),
    KEY idx_sync_batches_status (status),

    CONSTRAINT fk_sync_batches_run
        FOREIGN KEY (sync_id)
        REFERENCES sync_runs(sync_id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
