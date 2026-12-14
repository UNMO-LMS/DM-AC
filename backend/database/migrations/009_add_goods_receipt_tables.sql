CREATE TABLE goods_receipts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  po_id INT NOT NULL UNIQUE,
  grn_number VARCHAR(80) NOT NULL,
  received_date DATE NULL,
  received_by VARCHAR(120) NULL,
  status VARCHAR(40) DEFAULT 'Submitted',
  notes TEXT NULL,
  total_received_qty INT DEFAULT 0,
  total_accepted_qty INT DEFAULT 0,
  total_rejected_qty INT DEFAULT 0,
  attachments TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE goods_receipt_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  goods_receipt_id INT NOT NULL,
  po_item_id INT NULL,
  item_id INT NULL,
  ordered_qty INT DEFAULT 0,
  received_qty INT DEFAULT 0,
  accepted_qty INT DEFAULT 0,
  rejected_qty INT DEFAULT 0,
  quality_status VARCHAR(30) NULL,
  issue_notes TEXT NULL,
  attachments TEXT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_grn_item_grn FOREIGN KEY (goods_receipt_id) REFERENCES goods_receipts(id) ON DELETE CASCADE
);
