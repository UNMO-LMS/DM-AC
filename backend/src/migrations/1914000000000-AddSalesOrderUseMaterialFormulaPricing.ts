import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSalesOrderUseMaterialFormulaPricing1914000000000 implements MigrationInterface {
  name = "AddSalesOrderUseMaterialFormulaPricing1914000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'sales_orders'
          AND COLUMN_NAME = 'use_material_formula_pricing'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists = 0,
        'ALTER TABLE \`sales_orders\` ADD COLUMN \`use_material_formula_pricing\` tinyint(1) NOT NULL DEFAULT 0',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);

    await queryRunner.query(`
      UPDATE \`sales_orders\`
      SET \`use_material_formula_pricing\` = 0
      WHERE \`use_material_formula_pricing\` IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'sales_orders'
          AND COLUMN_NAME = 'use_material_formula_pricing'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists > 0,
        'ALTER TABLE \`sales_orders\` DROP COLUMN \`use_material_formula_pricing\`',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);
  }
}
