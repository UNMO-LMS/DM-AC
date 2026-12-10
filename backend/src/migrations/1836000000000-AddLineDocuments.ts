import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLineDocuments1836000000000 implements MigrationInterface {
  name = "AddLineDocuments1836000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("quotation_items", "documents"))) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` ADD \`documents\` json NULL`);
    }
    if (!(await queryRunner.hasColumn("sales_order_items", "documents"))) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` ADD \`documents\` json NULL`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("quotation_items", "documents")) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`documents\``);
    }
    if (await queryRunner.hasColumn("sales_order_items", "documents")) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP COLUMN \`documents\``);
    }
  }
}
