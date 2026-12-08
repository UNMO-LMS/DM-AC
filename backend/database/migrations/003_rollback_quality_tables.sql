-- =====================================================
-- Quality Control Tables - Rollback Script
-- =====================================================
-- WARNING: This script will DELETE all Quality Control data
-- and remove all tables. Use with extreme caution!
-- =====================================================

-- Disable foreign key checks temporarily
SET FOREIGN_KEY_CHECKS = 0;

-- Drop tables in reverse order (children first)
DROP TABLE IF EXISTS `quality_non_conformances`;
DROP TABLE IF EXISTS `quality_inspection_tests`;
DROP TABLE IF EXISTS `quality_inspection_checklist`;
DROP TABLE IF EXISTS `quality_inspections`;

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS = 1;

-- Verification
SELECT 
    'Rollback complete. All Quality Control tables removed.' AS status;

