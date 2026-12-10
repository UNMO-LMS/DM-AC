CREATE TABLE IF NOT EXISTS clock_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  date DATE NOT NULL,
  clock_in_at DATETIME NULL,
  clock_out_at DATETIME NULL,
  total_minutes INT NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  UNIQUE KEY uq_clock_records_user_date (user_id, date),
  CONSTRAINT fk_clock_records_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);
