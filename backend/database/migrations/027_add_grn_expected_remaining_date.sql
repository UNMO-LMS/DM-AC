-- Add expected_remaining_date to goods_receipt_items for partial receiving
ALTER TABLE goods_receipt_items ADD COLUMN expected_remaining_date DATE NULL AFTER issue_notes;
