import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationShippingCostMode1932000000000 implements MigrationInterface {
  name = "AddQuotationShippingCostMode1932000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasColumn("quotations", "shipping_cost_mode");
    if (!has) {
      await queryRunner.query(`
        ALTER TABLE \`quotations\`
        ADD \`shipping_cost_mode\` varchar(20) NOT NULL DEFAULT 'per_shipment'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasColumn("quotations", "shipping_cost_mode");
    if (has) {
      await queryRunner.query(`ALTER TABLE \`quotations\` DROP COLUMN \`shipping_cost_mode\``);
    }
  }
}