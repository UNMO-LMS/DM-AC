import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFulfillmentModeToSalesOrderItem1797000000000 implements MigrationInterface {
  name = "AddFulfillmentModeToSalesOrderItem1797000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns = await queryRunner.query(`
      SHOW COLUMNS FROM sales_order_items LIKE 'fulfillment_mode'
    `);
    if (columns.length === 0) {
      await queryRunner.query(`
        ALTER TABLE sales_order_items ADD COLUMN fulfillment_mode VARCHAR(50) NULL DEFAULT NULL
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE sales_order_items DROP COLUMN fulfillment_mode
    `);
  }
}
