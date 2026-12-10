import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLinePriceTiers1836100000000 implements MigrationInterface {
  name = "AddLinePriceTiers1836100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("quotation_items", "price_tiers"))) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` ADD \`price_tiers\` json NULL`);
    }
    if (!(await queryRunner.hasColumn("sales_order_items", "price_tiers"))) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` ADD \`price_tiers\` json NULL`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("quotation_items", "price_tiers")) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`price_tiers\``);
    }
    if (await queryRunner.hasColumn("sales_order_items", "price_tiers")) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP COLUMN \`price_tiers\``);
    }
  }
}
