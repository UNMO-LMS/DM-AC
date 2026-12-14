-- Create internal_note_reads table for tracking message read receipts
CREATE TABLE IF NOT EXISTS internal_note_reads (
  id INT AUTO_INCREMENT PRIMARY KEY,
  note_id INT NOT NULL,
  user_id INT NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_note_user (note_id, user_id),
  KEY idx_note_id (note_id),
  CONSTRAINT fk_note_reads_note FOREIGN KEY (note_id) REFERENCES quotation_comments(id) ON DELETE CASCADE,
  CONSTRAINT fk_note_reads_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
