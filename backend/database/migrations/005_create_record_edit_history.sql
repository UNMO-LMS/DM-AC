CREATE TABLE IF NOT EXISTS record_edit_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  record_type VARCHAR(50) NOT NULL,
  record_id INT NOT NULL,
  action VARCHAR(20) NOT NULL,
  updated_by VARCHAR(255) NULL,
  updated_by_user_id INT NULL,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_record_history_record ON record_edit_history (record_type, record_id, updated_at);
