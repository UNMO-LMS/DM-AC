CREATE TABLE IF NOT EXISTS item_cad_models (
  id INT AUTO_INCREMENT PRIMARY KEY,
  item_id INT NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  step_path VARCHAR(512) NOT NULL,
  revision VARCHAR(100) NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  thumbnail_path VARCHAR(512) NULL,
  uploaded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  uploaded_by INT NULL,
  INDEX idx_item_cad_models_item_id (item_id),
  CONSTRAINT fk_item_cad_models_item
    FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
) ENGINE=InnoDB;
