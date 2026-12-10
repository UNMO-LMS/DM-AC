-- Items: category + material/BOM-related fields (idempotent — safe if partly applied already)
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'item_category');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN item_category ENUM(\'Raw Material\', \'Consumable Tool\', \'Asset Tool\') NULL AFTER item_type',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'material_grade_spec');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN material_grade_spec VARCHAR(255) NULL AFTER grade',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'shelf_life_days');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN shelf_life_days INT NULL AFTER material_grade_spec',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'hazardous_flag');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN hazardous_flag TINYINT(1) NOT NULL DEFAULT 0 AFTER shelf_life_days',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'storage_temperature');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN storage_temperature VARCHAR(50) NULL AFTER hazardous_flag',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'material_notes');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN material_notes TEXT NULL AFTER storage_temperature',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'items' AND COLUMN_NAME = 'supplier_notes');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE items ADD COLUMN supplier_notes TEXT NULL AFTER material_notes',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- BOM: raw material snapshot fields (idempotent)
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bom' AND COLUMN_NAME = 'raw_shelf_life_days');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE bom ADD COLUMN raw_shelf_life_days INT NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bom' AND COLUMN_NAME = 'raw_hazardous_flag');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE bom ADD COLUMN raw_hazardous_flag TINYINT(1) NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bom' AND COLUMN_NAME = 'raw_storage_temperature');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE bom ADD COLUMN raw_storage_temperature VARCHAR(50) NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bom' AND COLUMN_NAME = 'raw_material_grade_spec');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE bom ADD COLUMN raw_material_grade_spec VARCHAR(255) NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bom' AND COLUMN_NAME = 'raw_material_notes');
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE bom ADD COLUMN raw_material_notes TEXT NULL',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
