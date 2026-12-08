import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBomPartsPerSheetOverride1915000000000 implements MigrationInterface {
  name = "AddBomPartsPerSheetOverride1915000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'bom'
          AND COLUMN_NAME = 'parts_per_sheet_override'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists = 0,
        'ALTER TABLE \`bom\` ADD COLUMN \`parts_per_sheet_override\` int NULL AFTER \`calculated_nesting_yield\`',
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
          AND COLUMN_NAME = 'parts_per_sheet_override'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists > 0,
        'ALTER TABLE \`bom\` DROP COLUMN \`parts_per_sheet_override\`',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);
  }
}
