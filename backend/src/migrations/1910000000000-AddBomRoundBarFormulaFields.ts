import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Adds Round Bar formula persistence fields.
 * Does NOT touch existing unit_price values (nullable density/stock only;
 * unit_price scale widened — existing rows keep stored amounts).
 */
export class AddBomRoundBarFormulaFields1910000000000 implements MigrationInterface {
  name = "AddBomRoundBarFormulaFields1910000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`bom\`
        ADD COLUMN \`density_g_cm3\` decimal(12,4) NULL AFTER \`calculated_weight_kg\`,
        ADD COLUMN \`stock_length_mm\` decimal(12,4) NULL AFTER \`density_g_cm3\`,
        ADD COLUMN \`price_per_kg\` decimal(14,4) NULL AFTER \`stock_length_mm\`
    `);
    // Widen store precision for formula unit prices (4 dp). Existing values unchanged.
    await queryRunner.query(`
      ALTER TABLE \`bom\`
        MODIFY COLUMN \`unit_price\` decimal(14,4) NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`bom\`
        MODIFY COLUMN \`unit_price\` decimal(12,2) NULL
    `);
    await queryRunner.query(`
      ALTER TABLE \`bom\`
        DROP COLUMN \`price_per_kg\`,
        DROP COLUMN \`stock_length_mm\`,
        DROP COLUMN \`density_g_cm3\`
    `);
  }
}
