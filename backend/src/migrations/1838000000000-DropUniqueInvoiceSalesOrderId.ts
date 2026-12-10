import { MigrationInterface, QueryRunner } from "typeorm";

export class DropUniqueInvoiceSalesOrderId1838000000000 implements MigrationInterface {
  name = "DropUniqueInvoiceSalesOrderId1838000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasInvoices = await queryRunner.hasTable("invoices");
    if (!hasInvoices) return;

    // Drop unique constraint on sales_order_id so multiple invoices (one per despatch note) can exist per sales order
    const uqIndexes = await queryRunner.query(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'UQ_invoice_sales_order_id'`
    );
    if (Array.isArray(uqIndexes) && uqIndexes.length > 0) {
      await queryRunner.query(`ALTER TABLE \`invoices\` DROP INDEX \`UQ_invoice_sales_order_id\``);
    }

    // Ensure non-unique index exists for performance
    const regularIdx = await queryRunner.query(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'IDX_invoice_sales_order'`
    );
    if (!Array.isArray(regularIdx) || regularIdx.length === 0) {
      await queryRunner.query(`CREATE INDEX \`IDX_invoice_sales_order\` ON \`invoices\` (\`sales_order_id\`)`).catch(() => {});
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasInvoices = await queryRunner.hasTable("invoices");
    if (!hasInvoices) return;

    await queryRunner.query(`ALTER TABLE \`invoices\` DROP INDEX \`IDX_invoice_sales_order\``).catch(() => {});
    await queryRunner.query(`ALTER TABLE \`invoices\` ADD UNIQUE INDEX \`UQ_invoice_sales_order_id\` (\`sales_order_id\`)`).catch(() => {});
  }
}
