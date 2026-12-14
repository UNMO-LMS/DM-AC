-- =============================================================================
-- Add category to machines (for Routing + Scheduling: Machine / Process / Subcontractor)
-- Run this on live MySQL if the column does not exist (e.g. TypeORM migration not run).
-- If you get "Duplicate column name 'category'", the column already exists - skip.
-- After running: set category = 'process' for process resources, 'subcontractor' for
-- subcontractors; leave as 'machine' (default) for physical machines.
-- =============================================================================

ALTER TABLE machines
  ADD COLUMN category ENUM('machine', 'process', 'subcontractor') NOT NULL DEFAULT 'machine'
  AFTER status;
