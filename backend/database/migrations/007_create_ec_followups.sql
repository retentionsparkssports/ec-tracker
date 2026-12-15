CREATE TABLE ec_followups (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    ec_account_id BIGINT UNSIGNED NOT NULL,
    trial_response_key VARCHAR(255)
        CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
    clicked_at DATETIME(3) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
        ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY uq_ec_followups_account_trial (ec_account_id, trial_response_key),
    KEY idx_ec_followups_account_clicked (ec_account_id, clicked_at),
    KEY idx_ec_followups_trial_key (trial_response_key)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;