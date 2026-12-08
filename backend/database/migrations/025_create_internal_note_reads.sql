-- Create internal_note_reads table if missing

CREATE TABLE IF NOT EXISTS internal_note_reads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  note_id INT NOT NULL,
  user_id INT NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  note_type VARCHAR(50) DEFAULT 'quotation',
  UNIQUE INDEX IDX_internal_note_reads_composite_unique (note_id, user_id, note_type),
  INDEX idx_note_id (note_id),
  INDEX idx_user_id (user_id),
  INDEX idx_note_type (note_type)
);
