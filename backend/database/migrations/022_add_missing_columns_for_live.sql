-- =============================================================================
-- Add missing columns for live DB (when TypeORM synchronize is off or fails)
-- Run this on live MySQL. If a column already exists you'll get "Duplicate column"
-- for that line - safe to ignore and continue, or run statements one-by-one.
-- =============================================================================

-- ---------- purchase_orders (PO form / PDF: ship to, bill to, lead time, quote ref, required docs) ----------
ALTER TABLE purchase_orders ADD COLUMN ship_to TEXT NULL;
ALTER TABLE purchase_orders ADD COLUMN bill_to TEXT NULL;
ALTER TABLE purchase_orders ADD COLUMN lead_time_days INT NULL;
ALTER TABLE purchase_orders ADD COLUMN quote_ref VARCHAR(100) NULL;
ALTER TABLE purchase_orders ADD COLUMN required_documentation TEXT NULL;

-- ---------- sales_orders ----------
ALTER TABLE sales_orders ADD COLUMN shipping_method VARCHAR(255) NULL;
ALTER TABLE sales_orders ADD COLUMN attachments TEXT NULL;

-- ---------- sales_order_items (timeline + item_id link) ----------
ALTER TABLE sales_order_items ADD COLUMN ordered_date DATE NULL;
ALTER TABLE sales_order_items ADD COLUMN production_due_date DATE NULL;
ALTER TABLE sales_order_items ADD COLUMN ship_by_date DATE NULL;
ALTER TABLE sales_order_items ADD COLUMN delivery_due_date DATE NULL;
ALTER TABLE sales_order_items ADD COLUMN estimated_low_priority_date DATE NULL;
ALTER TABLE sales_order_items ADD COLUMN estimated_moderate_priority_date DATE NULL;
ALTER TABLE sales_order_items ADD COLUMN item_id INT NULL;

-- ---------- sales_order_item_jobs (scheduling/cost columns) ----------
ALTER TABLE sales_order_item_jobs ADD COLUMN job_type VARCHAR(50) NOT NULL DEFAULT 'Scheduling';
ALTER TABLE sales_order_item_jobs ADD COLUMN material_cost_actual DECIMAL(10,2) NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN labor_cost_actual DECIMAL(10,2) NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN total_cost_actual DECIMAL(10,2) NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN margin_actual DECIMAL(10,2) NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN resources_allocated TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE sales_order_item_jobs ADD COLUMN allocation_date DATETIME NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN estimated_setup_time_minutes INT NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN estimated_runtime_minutes INT NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN required_machine_type VARCHAR(255) NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN scheduling_priority INT NOT NULL DEFAULT 0;
ALTER TABLE sales_order_item_jobs ADD COLUMN can_split TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE sales_order_item_jobs ADD COLUMN earliest_start_date DATE NULL;
ALTER TABLE sales_order_item_jobs ADD COLUMN latest_completion_date DATE NULL;
