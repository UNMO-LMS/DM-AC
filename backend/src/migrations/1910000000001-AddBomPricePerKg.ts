import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Line-level Round Bar formula £/kg. Safe if 1910000000000 already ran
 * without this column; no-op-friendly via information_schema check.
 * Does NOT touch existing unit_price values.
 */
export class AddBomPricePerKg1910000000001 implements MigrationInterface {
  name = "AddBomPricePerKg1910000000001";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'bom'
          AND COLUMN_NAME = 'price_per_kg'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists = 0,
        'ALTER TABLE \`bom\` ADD COLUMN \`price_per_kg\` decimal(14,4) NULL AFTER \`stock_length_mm\`',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'bom'
          AND COLUMN_NAME = 'price_per_kg'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists > 0,
        'ALTER TABLE \`bom\` DROP COLUMN \`price_per_kg\`',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);
  }
}
