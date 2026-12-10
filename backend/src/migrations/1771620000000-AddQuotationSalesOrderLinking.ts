import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Add full linking structure: Quotation <-> Sales Order
 * Quotation: sales_order_id (nullable)
 * Sales Order: quotation_id (nullable)
 */
export class AddQuotationSalesOrderLinking1771620000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const quotationsTable = await queryRunner.getTable("quotations");
    if (quotationsTable && !quotationsTable.findColumnByName("sales_order_id")) {
      await queryRunner.query(`ALTER TABLE \`quotations\` ADD \`sales_order_id\` int NULL`);
    }

    const salesOrdersTable = await queryRunner.getTable("sales_orders");
    if (salesOrdersTable && !salesOrdersTable.findColumnByName("quotation_id")) {
      await queryRunner.query(`ALTER TABLE \`sales_orders\` ADD \`quotation_id\` int NULL`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const quotationsTable = await queryRunner.getTable("quotations");
    if (quotationsTable && quotationsTable.findColumnByName("sales_order_id")) {
      await queryRunner.query(`ALTER TABLE \`quotations\` DROP COLUMN \`sales_order_id\``);
    }

    const salesOrdersTable = await queryRunner.getTable("sales_orders");
    if (salesOrdersTable && salesOrdersTable.findColumnByName("quotation_id")) {
      await queryRunner.query(`ALTER TABLE \`sales_orders\` DROP COLUMN \`quotation_id\``);
    }
  }
}
