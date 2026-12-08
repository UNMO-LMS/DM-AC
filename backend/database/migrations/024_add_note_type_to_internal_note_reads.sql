-- Add note_type column and fix unique index for internal_note_reads

-- Add note_type column if it does not exist
SET @col_exists := (
  SELECT COUNT(*)
  FROM information_schema.columns
  WHERE table_schema = DATABASE()
    AND table_name = 'internal_note_reads'
    AND column_name = 'note_type'
);
SET @add_col_sql := IF(
  @col_exists = 0,
  'ALTER TABLE internal_note_reads ADD COLUMN note_type VARCHAR(50) DEFAULT ''quotation''',
  'SELECT 1'
);
PREPARE stmt FROM @add_col_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Drop old unique index names if present
SET @idx_exists := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'internal_note_reads'
    AND index_name = 'unique_note_user'
);
SET @drop_idx_sql := IF(
  @idx_exists > 0,
  'ALTER TABLE internal_note_reads DROP INDEX unique_note_user',
  'SELECT 1'
);
PREPARE stmt FROM @drop_idx_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @idx_exists := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'internal_note_reads'
    AND index_name = 'IDX_internal_note_reads_note_user_unique'
);
SET @drop_idx_sql := IF(
  @idx_exists > 0,
  'ALTER TABLE internal_note_reads DROP INDEX IDX_internal_note_reads_note_user_unique',
  'SELECT 1'
);
PREPARE stmt FROM @drop_idx_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Add composite unique index if missing
SET @new_idx_exists := (
  SELECT COUNT(*)
  FROM information_schema.statistics
  WHERE table_schema = DATABASE()
    AND table_name = 'internal_note_reads'
    AND index_name = 'IDX_internal_note_reads_composite_unique'
);
SET @add_idx_sql := IF(
  @new_idx_exists = 0,
  'ALTER TABLE internal_note_reads ADD UNIQUE INDEX IDX_internal_note_reads_composite_unique (note_id, user_id, note_type)',
  'SELECT 1'
);
PREPARE stmt FROM @add_idx_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
