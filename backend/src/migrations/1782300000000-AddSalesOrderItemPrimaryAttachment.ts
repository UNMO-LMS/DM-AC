import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSalesOrderItemPrimaryAttachment1782300000000 implements MigrationInterface {
  name = "AddSalesOrderItemPrimaryAttachment1782300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`sales_order_items\`
      ADD COLUMN \`primary_attachment_ref\` json NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`sales_order_items\`
      DROP COLUMN \`primary_attachment_ref\`
    `);
  }
}
