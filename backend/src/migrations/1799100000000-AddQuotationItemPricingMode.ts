import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationItemPricingMode1799100000000 implements MigrationInterface {
  name = "AddQuotationItemPricingMode1799100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(`
      SHOW COLUMNS FROM quotation_items LIKE 'pricing_mode'
    `);
    if (!rows.length) {
      await queryRunner.query(`
        ALTER TABLE quotation_items
        ADD COLUMN \`pricing_mode\` VARCHAR(20) NULL
      `);
    }

    // Backfill from existing signals so draft-optional manual lines stay identifiable.
    await queryRunner.query(`
      UPDATE quotation_items
      SET pricing_mode = CASE
        WHEN is_subcontracted = 1 THEN 'subcon'
        WHEN subcontract_document IS NOT NULL AND subcontract_document != '' THEN 'manual'
        ELSE 'calculator'
      END
      WHERE pricing_mode IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(`
      SHOW COLUMNS FROM quotation_items LIKE 'pricing_mode'
    `);
    if (rows.length) {
      await queryRunner.query(`ALTER TABLE quotation_items DROP COLUMN \`pricing_mode\``);
    }
  }
}
