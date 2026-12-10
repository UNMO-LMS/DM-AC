-- Link Purchase Order to Sales Order and Job (when PO created from job shortage flow)
-- Run on live if TypeORM migrations are not used. Ignore "Duplicate column" if already applied.

ALTER TABLE purchase_orders ADD COLUMN sales_order_id INT NULL;
ALTER TABLE purchase_orders ADD COLUMN sales_order_item_job_id INT NULL;
