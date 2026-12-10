import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Quotation gate for Round/Hollow/Billet formula pricing.
 * Default false — existing quotes keep legacy bom.unitPrice × qty path.
 */
export class AddQuotationUseMaterialFormulaPricing1912000000000 implements MigrationInterface {
  name = "AddQuotationUseMaterialFormulaPricing1912000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'quotations'
          AND COLUMN_NAME = 'use_material_formula_pricing'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists = 0,
        'ALTER TABLE \`quotations\` ADD COLUMN \`use_material_formula_pricing\` tinyint(1) NOT NULL DEFAULT 0',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);

    // Existing rows stay false (DEFAULT 0 already applied on ADD).
    await queryRunner.query(`
      UPDATE \`quotations\`
      SET \`use_material_formula_pricing\` = 0
      WHERE \`use_material_formula_pricing\` IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'quotations'
          AND COLUMN_NAME = 'use_material_formula_pricing'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists > 0,
        'ALTER TABLE \`quotations\` DROP COLUMN \`use_material_formula_pricing\`',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);
  }
}
