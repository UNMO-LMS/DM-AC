-- =====================================================
-- Quality Control Tables - Verification Script
-- =====================================================
-- This script verifies that all Quality Control tables
-- have been created successfully.
-- =====================================================

-- Check if tables exist
SELECT 
    'quality_inspections' AS table_name,
    COUNT(*) AS table_exists
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'quality_inspections'

UNION ALL

SELECT 
    'quality_inspection_checklist' AS table_name,
    COUNT(*) AS table_exists
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'quality_inspection_checklist'

UNION ALL

SELECT 
    'quality_inspection_tests' AS table_name,
    COUNT(*) AS table_exists
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'quality_inspection_tests'

UNION ALL

SELECT 
    'quality_non_conformances' AS table_name,
    COUNT(*) AS table_exists
FROM information_schema.TABLES 
WHERE TABLE_SCHEMA = DATABASE() 
  AND TABLE_NAME = 'quality_non_conformances';

-- Check table structures
DESCRIBE `quality_inspections`;
DESCRIBE `quality_inspection_checklist`;
DESCRIBE `quality_inspection_tests`;
DESCRIBE `quality_non_conformances`;

-- Check indexes
SHOW INDEXES FROM `quality_inspections`;
SHOW INDEXES FROM `quality_inspection_checklist`;
SHOW INDEXES FROM `quality_inspection_tests`;
SHOW INDEXES FROM `quality_non_conformances`;

-- Check foreign keys
SELECT 
    TABLE_NAME,
    COLUMN_NAME,
    CONSTRAINT_NAME,
    REFERENCED_TABLE_NAME,
    REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME LIKE 'quality_%'
  AND REFERENCED_TABLE_NAME IS NOT NULL
ORDER BY TABLE_NAME, CONSTRAINT_NAME;

