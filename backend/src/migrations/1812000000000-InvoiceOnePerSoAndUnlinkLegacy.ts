import { MigrationInterface, QueryRunner, TableIndex } from "typeorm";

/**
 * - Unlink all invoices from sales orders (legacy migration auto-linked Xero invoices;
 *   users reconnect intentionally via Connect).
 * - Remove AmpraCore-only draft invoices using old IN-{SO}-NN numbering.
 * - Enforce at most one invoice per sales_order_id (unique nullable).
 */
export class InvoiceOnePerSoAndUnlinkLegacy1812000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasInvoices = await queryRunner.hasTable("invoices");
    if (!hasInvoices) return;

    // Drop legacy AmpraCore drafts (no Xero id, old IN-*-NN numbers)
    await queryRunner.query(`
      DELETE FROM invoice_items
      WHERE invoice_id IN (
        SELECT id FROM (
          SELECT id FROM invoices
          WHERE (xero_invoice_id IS NULL OR TRIM(xero_invoice_id) = '')
            AND invoice_number LIKE 'IN-%'
        ) t
      )
    `);
    await queryRunner.query(`
      DELETE FROM invoices
      WHERE (xero_invoice_id IS NULL OR TRIM(xero_invoice_id) = '')
        AND invoice_number LIKE 'IN-%'
    `);

    // Unlink every invoice so Connect is available; keep Xero-synced rows
    await queryRunner.query(`
      UPDATE invoices
      SET sales_order_id = NULL,
          sales_order_number = NULL
      WHERE sales_order_id IS NOT NULL
    `);

    // Prefer Xero invoice number as display number when still on old IN- pattern
    await queryRunner.query(`
      UPDATE invoices
      SET invoice_number = xero_invoice_number
      WHERE xero_invoice_number IS NOT NULL
        AND TRIM(xero_invoice_number) <> ''
        AND invoice_number LIKE 'IN-%'
    `);

    // Unique: one linked invoice per SO (MySQL allows multiple NULLs)
    try {
      await queryRunner.createIndex(
        "invoices",
        new TableIndex({
          name: "UQ_invoice_sales_order_id",
          columnNames: ["sales_order_id"],
          isUnique: true,
        })
      );
    } catch {
      /* already exists */
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.dropIndex("invoices", "UQ_invoice_sales_order_id");
    } catch {
      /* ignore */
    }
  }
}
