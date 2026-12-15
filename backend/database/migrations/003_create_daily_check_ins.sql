CREATE TABLE daily_check_ins (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ec_id BIGINT UNSIGNED NOT NULL,
    check_in_date DATE NOT NULL,
    checked_in_at DATETIME NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_daily_checkin_ec_date (ec_id, check_in_date),
    KEY idx_daily_checkin_date (check_in_date),

    CONSTRAINT fk_daily_checkins_ec
        FOREIGN KEY (ec_id)
        REFERENCES ec_accounts(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
