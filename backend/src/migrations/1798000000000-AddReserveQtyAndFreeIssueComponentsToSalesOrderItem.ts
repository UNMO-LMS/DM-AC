import { MigrationInterface, QueryRunner } from "typeorm";

export class AddReserveQtyAndFreeIssueComponentsToSalesOrderItem1798000000000 implements MigrationInterface {
  name = "AddReserveQtyAndFreeIssueComponentsToSalesOrderItem1798000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const reserveColumns = await queryRunner.query(`
      SHOW COLUMNS FROM sales_order_items LIKE 'reserve_qty'
    `);
    if (reserveColumns.length === 0) {
      await queryRunner.query(`
        ALTER TABLE sales_order_items ADD COLUMN reserve_qty INT NOT NULL DEFAULT 0
      `);
    }

    const fiColumns = await queryRunner.query(`
      SHOW COLUMNS FROM sales_order_items LIKE 'free_issue_components'
    `);
    if (fiColumns.length === 0) {
      await queryRunner.query(`
        ALTER TABLE sales_order_items ADD COLUMN free_issue_components TEXT NULL DEFAULT NULL
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE sales_order_items DROP COLUMN reserve_qty
    `);
    await queryRunner.query(`
      ALTER TABLE sales_order_items DROP COLUMN free_issue_components
    `);
  }
}
