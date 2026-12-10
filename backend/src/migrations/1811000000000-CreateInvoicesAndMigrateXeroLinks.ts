import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateInvoicesAndMigrateXeroLinks1811000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const invoicesExists = await queryRunner.hasTable("invoices");
    if (!invoicesExists) {
      await queryRunner.createTable(
        new Table({
          name: "invoices",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "invoice_number", type: "varchar", length: "100" },
            { name: "sales_order_id", type: "int", isNullable: true },
            { name: "customer_id", type: "int", isNullable: true },
            { name: "customer_name", type: "varchar", length: "255", isNullable: true },
            { name: "customer_email", type: "varchar", length: "255", isNullable: true },
            { name: "customer_phone", type: "varchar", length: "100", isNullable: true },
            { name: "customer_po", type: "varchar", length: "255", isNullable: true },
            { name: "billing_address", type: "text", isNullable: true },
            { name: "shipping_address", type: "text", isNullable: true },
            { name: "payment_terms", type: "varchar", length: "255", isNullable: true },
            { name: "carrier_name", type: "varchar", length: "255", isNullable: true },
            { name: "shipment_ref", type: "varchar", length: "255", isNullable: true },
            { name: "issue_date", type: "date", isNullable: true },
            { name: "due_date", type: "date", isNullable: true },
            { name: "subtotal", type: "decimal", precision: 14, scale: 2, default: "0" },
            { name: "tax_amount", type: "decimal", precision: 14, scale: 2, default: "0" },
            { name: "total_amount", type: "decimal", precision: 14, scale: 2, default: "0" },
            { name: "amount_due", type: "decimal", precision: 14, scale: 2, default: "0" },
            { name: "amount_paid", type: "decimal", precision: 14, scale: 2, default: "0" },
            { name: "currency_code", type: "varchar", length: "10", isNullable: true, default: "'GBP'" },
            { name: "status", type: "varchar", length: "50", isNullable: true, default: "'DRAFT'" },
            { name: "include_tax", type: "tinyint", default: 1 },
            { name: "xero_tenant_id", type: "varchar", length: "255", isNullable: true },
            { name: "xero_invoice_id", type: "varchar", length: "255", isNullable: true },
            { name: "xero_invoice_number", type: "varchar", length: "255", isNullable: true },
            { name: "xero_reference", type: "varchar", length: "255", isNullable: true },
            { name: "xero_branding_theme", type: "varchar", length: "255", isNullable: true },
            { name: "hs_hts_code", type: "varchar", length: "50", isNullable: true },
            { name: "eori_number", type: "varchar", length: "50", isNullable: true, default: "'GB044729115000'" },
            { name: "country_of_origin", type: "varchar", length: "50", isNullable: true, default: "'UK'" },
            { name: "sales_order_number", type: "varchar", length: "100", isNullable: true },
            { name: "notes", type: "text", isNullable: true },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );

      await queryRunner.createIndex(
        "invoices",
        new TableIndex({ name: "IDX_invoice_sales_order", columnNames: ["sales_order_id"] })
      );
      await queryRunner.createIndex(
        "invoices",
        new TableIndex({
          name: "UQ_invoice_xero_tenant_invoice",
          columnNames: ["xero_tenant_id", "xero_invoice_id"],
          isUnique: true,
        })
      );

      try {
        await queryRunner.createForeignKey(
          "invoices",
          new TableForeignKey({
            columnNames: ["sales_order_id"],
            referencedTableName: "sales_orders",
            referencedColumnNames: ["id"],
            onDelete: "SET NULL",
          })
        );
      } catch {
        /* FK optional if SO table naming differs */
      }
    }

    const itemsExists = await queryRunner.hasTable("invoice_items");
    if (!itemsExists) {
      await queryRunner.createTable(
        new Table({
          name: "invoice_items",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "invoice_id", type: "int" },
            { name: "line_number", type: "int", default: 1 },
            { name: "product", type: "varchar", length: "255", isNullable: true },
            { name: "description", type: "text", isNullable: true },
            { name: "quantity", type: "decimal", precision: 14, scale: 4, default: "1" },
            { name: "unit", type: "varchar", length: "50", isNullable: true, default: "'ea'" },
            { name: "unit_price", type: "decimal", precision: 14, scale: 4, default: "0" },
            { name: "discount", type: "decimal", precision: 14, scale: 4, default: "0" },
            { name: "account_code", type: "varchar", length: "50", isNullable: true },
            { name: "tax_rate", type: "varchar", length: "100", isNullable: true },
            { name: "tax_amount", type: "decimal", precision: 14, scale: 4, default: "0" },
            { name: "region", type: "varchar", length: "100", isNullable: true },
            { name: "project", type: "varchar", length: "100", isNullable: true },
            { name: "subtotal", type: "decimal", precision: 14, scale: 4, default: "0" },
            { name: "item_id", type: "int", isNullable: true },
            { name: "xero_item_id", type: "varchar", length: "255", isNullable: true },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "invoice_items",
        new TableIndex({ name: "IDX_invoice_items_invoice_id", columnNames: ["invoice_id"] })
      );
      try {
        await queryRunner.createForeignKey(
          "invoice_items",
          new TableForeignKey({
            columnNames: ["invoice_id"],
            referencedTableName: "invoices",
            referencedColumnNames: ["id"],
            onDelete: "CASCADE",
          })
        );
      } catch {
        /* ignore */
      }
    }

    // Backfill: SOs that already have a Xero invoice link → Invoice rows
    const sos: Array<Record<string, any>> = await queryRunner.query(`
      SELECT id, sales_order_number, customer_id, customer_name, customer_email, customer_phone,
             customer_address, customer_po, payment_terms, shipping_method,
             subtotal, tax_amount, total_amount, currency_code, include_tax,
             xero_tenant_id, xero_invoice_id, xero_invoice_number, created_at
      FROM sales_orders
      WHERE xero_invoice_id IS NOT NULL AND TRIM(xero_invoice_id) <> ''
    `);

    for (const so of sos) {
      const soNum = String(so.sales_order_number || so.id);
      const invNum = `IN-${soNum}-01`;
      const existing: Array<{ id: number }> = await queryRunner.query(
        `SELECT id FROM invoices WHERE xero_tenant_id = ? AND xero_invoice_id = ? LIMIT 1`,
        [so.xero_tenant_id, so.xero_invoice_id]
      );
      if (existing.length) continue;

      const result = await queryRunner.query(
        `INSERT INTO invoices (
          invoice_number, sales_order_id, customer_id, customer_name, customer_email, customer_phone,
          customer_po, billing_address, shipping_address, payment_terms, carrier_name,
          issue_date, subtotal, tax_amount, total_amount, amount_due, amount_paid, currency_code,
          status, include_tax, xero_tenant_id, xero_invoice_id, xero_invoice_number, xero_reference,
          sales_order_number, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?, 0, ?, ?, 'AUTHORISED', ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          invNum,
          so.id,
          so.customer_id,
          so.customer_name,
          so.customer_email,
          so.customer_phone,
          so.customer_po,
          so.customer_address,
          so.customer_address,
          so.payment_terms,
          so.shipping_method,
          so.subtotal || 0,
          so.tax_amount || 0,
          so.total_amount || 0,
          so.total_amount || 0,
          so.currency_code || "GBP",
          so.include_tax == null ? 1 : so.include_tax ? 1 : 0,
          so.xero_tenant_id,
          so.xero_invoice_id,
          so.xero_invoice_number,
          soNum,
          soNum,
        ]
      );
      const invoiceId = result.insertId;
      if (!invoiceId) continue;

      const lines: Array<Record<string, any>> = await queryRunner.query(
        `SELECT item_title, item_subtitle, price, quantity, total, item_id
         FROM sales_order_items WHERE sales_order_id = ? ORDER BY id ASC`,
        [so.id]
      );
      let lineNo = 1;
      for (const line of lines) {
        await queryRunner.query(
          `INSERT INTO invoice_items (
            invoice_id, line_number, product, description, quantity, unit, unit_price,
            discount, subtotal, item_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, 'ea', ?, 0, ?, ?, NOW(), NOW())`,
          [
            invoiceId,
            lineNo++,
            line.item_title || "Item",
            line.item_subtitle || line.item_title || "Item",
            line.quantity || 1,
            line.price || 0,
            line.total || 0,
            line.item_id,
          ]
        );
      }
    }

    // Clear legacy SO xero invoice links (Invoice owns them now)
    await queryRunner.query(`
      UPDATE sales_orders
      SET xero_invoice_id = NULL, xero_invoice_number = NULL
      WHERE xero_invoice_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("invoice_items")) {
      await queryRunner.dropTable("invoice_items", true);
    }
    if (await queryRunner.hasTable("invoices")) {
      await queryRunner.dropTable("invoices", true);
    }
  }
}
