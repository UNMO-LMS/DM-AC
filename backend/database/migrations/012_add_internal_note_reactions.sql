-- Add reactions for internal notes (quotation/sales_order)
CREATE TABLE IF NOT EXISTS internal_note_reactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  note_id INT NOT NULL,
  note_type VARCHAR(30) NOT NULL,
  user_id INT NOT NULL,
  emoji VARCHAR(20) NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_note_reaction (note_id, note_type, user_id),
  INDEX idx_note_type (note_type),
  INDEX idx_note_id (note_id),
  INDEX idx_user_id (user_id)
);
