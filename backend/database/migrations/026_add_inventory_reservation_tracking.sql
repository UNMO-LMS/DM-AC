ALTER TABLE sales_order_item_jobs
  ADD COLUMN inventory_reserved_at DATETIME NULL,
  ADD COLUMN inventory_shipped_at DATETIME NULL;
