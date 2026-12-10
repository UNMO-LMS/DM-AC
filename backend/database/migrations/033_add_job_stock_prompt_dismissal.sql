-- Add dismissed_stock_prompt for job stock prompt dismissal (edit-job, create-sales-order).
-- The SalesOrderItemJob entity maps this column; if it is missing, every /api/jobs query fails.
-- Idempotent: safe to run multiple times (checks INFORMATION_SCHEMA first).

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'sales_order_item_jobs'
    AND COLUMN_NAME = 'dismissed_stock_prompt'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE sales_order_item_jobs ADD COLUMN dismissed_stock_prompt TINYINT(1) NOT NULL DEFAULT 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
