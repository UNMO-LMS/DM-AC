import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Extra BOM formula persistence for Round/Hollow scrap + Billet.
 * Does NOT touch existing unit_price values.
 */
export class AddBomMaterialFormulaFields1910000000002 implements MigrationInterface {
  name = "AddBomMaterialFormulaFields1910000000002";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const cols: Array<{ name: string; ddl: string }> = [
      {
        name: "min_reusable_mm",
        ddl: "ADD COLUMN `min_reusable_mm` decimal(12,4) NULL AFTER `price_per_kg`",
      },
      {
        name: "price_basis",
        ddl: "ADD COLUMN `price_basis` varchar(20) NULL AFTER `min_reusable_mm`",
      },
      {
        name: "parts_per_billet",
        ddl: "ADD COLUMN `parts_per_billet` int NULL AFTER `price_basis`",
      },
      {
        name: "base_unit_price",
        ddl: "ADD COLUMN `base_unit_price` decimal(14,4) NULL AFTER `parts_per_billet`",
      },
      {
        name: "scrap_cost",
        ddl: "ADD COLUMN `scrap_cost` decimal(14,4) NULL AFTER `base_unit_price`",
      },
      {
        name: "formula_qty",
        ddl: "ADD COLUMN `formula_qty` int NULL AFTER `scrap_cost`",
      },
      {
        name: "billet_x_mm",
        ddl: "ADD COLUMN `billet_x_mm` decimal(12,4) NULL AFTER `formula_qty`",
      },
      {
        name: "billet_y_mm",
        ddl: "ADD COLUMN `billet_y_mm` decimal(12,4) NULL AFTER `billet_x_mm`",
      },
      {
        name: "billet_z_mm",
        ddl: "ADD COLUMN `billet_z_mm` decimal(12,4) NULL AFTER `billet_y_mm`",
      },
    ];

    for (const col of cols) {
      await queryRunner.query(`
        SET @col_exists := (
          SELECT COUNT(*) FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'bom'
            AND COLUMN_NAME = '${col.name}'
        )
      `);
      await queryRunner.query(`
        SET @sql := IF(@col_exists = 0, 'ALTER TABLE \`bom\` ${col.ddl}', 'SELECT 1')
      `);
      await queryRunner.query(`PREPARE stmt FROM @sql`);
      await queryRunner.query(`EXECUTE stmt`);
      await queryRunner.query(`DEALLOCATE PREPARE stmt`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const name of [
      "billet_z_mm",
      "billet_y_mm",
      "billet_x_mm",
      "formula_qty",
      "scrap_cost",
      "base_unit_price",
      "parts_per_billet",
      "price_basis",
      "min_reusable_mm",
    ]) {
      await queryRunner.query(`
        SET @col_exists := (
          SELECT COUNT(*) FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'bom'
            AND COLUMN_NAME = '${name}'
        )
      `);
      await queryRunner.query(`
        SET @sql := IF(@col_exists > 0, 'ALTER TABLE \`bom\` DROP COLUMN \`${name}\`', 'SELECT 1')
      `);
      await queryRunner.query(`PREPARE stmt FROM @sql`);
      await queryRunner.query(`EXECUTE stmt`);
      await queryRunner.query(`DEALLOCATE PREPARE stmt`);
    }
  }
}
