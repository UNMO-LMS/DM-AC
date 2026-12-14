-- Add calendar toggle fields for purchase order items
ALTER TABLE purchase_order_items
  ADD COLUMN add_to_calendar TINYINT(1) NOT NULL DEFAULT 0 AFTER expected_receive_date,
  ADD COLUMN calendar_event_id INT NULL AFTER add_to_calendar;
