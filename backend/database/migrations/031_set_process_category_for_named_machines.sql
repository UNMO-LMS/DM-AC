-- =============================================================================
-- Set category = 'process' for known process names (Milling, Debur, Inspection, Dispatch).
-- Run after 030_add_machines_category.sql. Safe to run multiple times.
-- =============================================================================

UPDATE machines
SET category = 'process'
WHERE LOWER(TRIM(name)) IN ('milling', 'debur', 'inspection', 'dispatch');
