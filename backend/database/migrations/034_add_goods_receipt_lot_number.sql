-- Align goods_receipts with GoodsReceipt entity (lot_number). Without this, any query
-- loading GRNs fails with: Unknown column 'GoodsReceipt.lot_number' in 'field list'.
-- Jobs and PO screens often join allocations → grnItem → goodsReceipt.

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'goods_receipts'
    AND COLUMN_NAME = 'lot_number'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE goods_receipts ADD COLUMN lot_number VARCHAR(80) NULL AFTER grn_number',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
