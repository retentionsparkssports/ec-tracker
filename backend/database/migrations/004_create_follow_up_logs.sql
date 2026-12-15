CREATE TABLE follow_up_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    ec_id BIGINT UNSIGNED NOT NULL,
    ec_visit_id BIGINT UNSIGNED NOT NULL,

    child_name VARCHAR(255) NOT NULL,
    parent_name VARCHAR(255) NULL,
    parent_whatsapp VARCHAR(50) NOT NULL,

    clicked_at DATETIME NOT NULL,
    clicked_date DATE NOT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE KEY uq_followup_ec_visit (ec_id, ec_visit_id),
    KEY idx_followup_clicked_date (clicked_date),
    KEY idx_followup_visit (ec_visit_id),

    CONSTRAINT fk_followup_ec
        FOREIGN KEY (ec_id)
        REFERENCES ec_accounts(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_followup_visit
        FOREIGN KEY (ec_visit_id)
        REFERENCES ec_visits(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
