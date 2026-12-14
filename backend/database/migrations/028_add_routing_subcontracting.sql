-- Add subcontracting columns to routing table
-- Run on live if TypeORM migrations are not used. Ignore "Duplicate column" if already applied.
ALTER TABLE routing ADD COLUMN is_subcontracted TINYINT NOT NULL DEFAULT 0;
ALTER TABLE routing ADD COLUMN vendor_id INT NULL;
ALTER TABLE routing ADD COLUMN expected_lead_time_days INT NULL;
