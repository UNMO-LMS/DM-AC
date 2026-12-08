import { MigrationInterface, QueryRunner } from "typeorm";

export class AddContractSalesOrderLink1837200000000 implements MigrationInterface {
  name = "AddContractSalesOrderLink1837200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasSoId = await queryRunner.hasColumn("contracts", "sales_order_id");
    if (!hasSoId) {
      await queryRunner.query(`
        ALTER TABLE contracts
        ADD COLUMN sales_order_id INT NULL,
        ADD INDEX idx_contracts_sales_order_id (sales_order_id)
      `);
    }
    const hasSoItemId = await queryRunner.hasColumn("contracts", "sales_order_item_id");
    if (!hasSoItemId) {
      await queryRunner.query(`
        ALTER TABLE contracts
        ADD COLUMN sales_order_item_id INT NULL,
        ADD INDEX idx_contracts_sales_order_item_id (sales_order_item_id)
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("contracts", "sales_order_item_id")) {
      await queryRunner.query(`ALTER TABLE contracts DROP COLUMN sales_order_item_id`);
    }
    if (await queryRunner.hasColumn("contracts", "sales_order_id")) {
      await queryRunner.query(`ALTER TABLE contracts DROP COLUMN sales_order_id`);
    }
  }
}
