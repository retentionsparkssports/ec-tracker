CREATE TABLE sync_runs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,

    sync_id CHAR(36) NOT NULL,
    source_name VARCHAR(100) NOT NULL,

    status ENUM('processing', 'success', 'failed') NOT NULL DEFAULT 'processing',

    total_records INT UNSIGNED NOT NULL DEFAULT 0,
    inserted_records INT UNSIGNED NOT NULL DEFAULT 0,
    updated_records INT UNSIGNED NOT NULL DEFAULT 0,
    deactivated_records INT UNSIGNED NOT NULL DEFAULT 0,

    payload_hash VARCHAR(64) NULL,
    error_message TEXT NULL,

    started_at DATETIME NOT NULL,
    completed_at DATETIME NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_sync_runs_sync_id (sync_id),
    KEY idx_sync_runs_status (status),
    KEY idx_sync_runs_started_at (started_at)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
