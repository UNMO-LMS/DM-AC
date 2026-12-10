-- Add payment and shipped status fields to sales orders
ALTER TABLE sales_orders
  ADD COLUMN payment_status VARCHAR(50) NULL,
  ADD COLUMN shipped_status VARCHAR(50) NULL;

-- Add attachment path to sales order comments
ALTER TABLE sales_order_comments
  ADD COLUMN attachment_path TEXT NULL;