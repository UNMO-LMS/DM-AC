import { MigrationInterface, QueryRunner } from "typeorm";

export class ComprehensiveProductionAudit1777600000000 implements MigrationInterface {
  name = "ComprehensiveProductionAudit1777600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- 1. PURCHASE ORDERS ---
    await this.ensureColumn(queryRunner, "purchase_orders", "po_number", "varchar(50) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "vendor_id", "int NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "created_date", "datetime NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "status", "varchar(50) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "po_type", "varchar(50) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "receiving_status", "varchar(50) NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "notes_to_vendor", "text NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "additional_note", "text NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "discount", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "purchase_orders", "tax", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "purchase_orders", "received_quantity_total", "int NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "purchase_orders", "created_by_user_id", "int NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "ship_to", "text NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "bill_to", "text NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "lead_time_days", "int NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "quote_ref", "varchar(100) NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "quickbooks_realm_id", "varchar(50) NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "quickbooks_po_id", "varchar(50) NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "quickbooks_po_sync_token", "varchar(32) NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "point_of_contact", "varchar(150) NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "required_documentation", "text NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "sales_order_id", "int NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "sales_order_item_job_id", "int NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "job_schedule_assignment_id", "int NULL");
    await this.ensureColumn(queryRunner, "purchase_orders", "include_tax", "boolean NOT NULL DEFAULT 1");

    // --- 2. PURCHASE ORDER ITEMS ---
    await this.ensureColumn(queryRunner, "purchase_order_items", "item_number", "varchar(100) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "item_description", "varchar(255) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "unit_price", "decimal(10,2) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "order_quantity", "decimal(10,2) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "pieces", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "purchase_order_items", "subtotal", "decimal(10,2) NOT NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "accounting_code", "varchar(100) NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "item_notes", "text NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "expected_receive_date", "date NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "item_id", "int NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "standard_order_quantity", "decimal(10,2) NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "min_order_quantity", "decimal(10,2) NULL");
    await this.ensureColumn(queryRunner, "purchase_order_items", "add_to_calendar", "tinyint NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "purchase_order_items", "calendar_event_id", "int NULL");

    // --- 3. SALES ORDERS ---
    await this.ensureColumn(queryRunner, "sales_orders", "sales_order_number", "varchar(255) NOT NULL");
    await this.ensureColumn(queryRunner, "sales_orders", "customer_id", "int NULL");
    await this.ensureColumn(queryRunner, "sales_orders", "customer_name", "varchar(255) NULL");
    await this.ensureColumn(queryRunner, "sales_orders", "status", "varchar(255) NULL");
    await this.ensureColumn(queryRunner, "sales_orders", "subtotal", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "sales_orders", "tax_amount", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "sales_orders", "total_amount", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "sales_orders", "include_tax", "boolean NOT NULL DEFAULT 1");
    await this.ensureColumn(queryRunner, "sales_orders", "quotation_id", "int NULL");

    // --- 4. QUOTATIONS ---
    await this.ensureColumn(queryRunner, "quotations", "quotation_number", "varchar(50) NOT NULL");
    await this.ensureColumn(queryRunner, "quotations", "customer_id", "int NULL");
    await this.ensureColumn(queryRunner, "quotations", "subtotal", "decimal(10,2) NULL");
    await this.ensureColumn(queryRunner, "quotations", "tax_amount", "decimal(10,2) NULL");
    await this.ensureColumn(queryRunner, "quotations", "total_amount", "decimal(10,2) NULL");
    await this.ensureColumn(queryRunner, "quotations", "include_tax", "boolean NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "quotations", "markup_percent", "decimal(10,2) NOT NULL DEFAULT 0");

    // --- 5. ITEMS ---
    await this.ensureColumn(queryRunner, "items", "item_type", "varchar(50) NULL");
    await this.ensureColumn(queryRunner, "items", "lot_tracked", "boolean NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "items", "req_exp_date", "boolean NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "items", "shelf_life_days", "int NULL");
    await this.ensureColumn(queryRunner, "items", "hazardous_flag", "boolean NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "items", "storage_temperature", "varchar(100) NULL");
    await this.ensureColumn(queryRunner, "items", "unit_of_measure", "varchar(50) NULL DEFAULT 'Pieces'");

    // --- 6. GOODS RECEIPTS ---
    await this.ensureColumn(queryRunner, "goods_receipts", "lot_number", "varchar(100) NULL");
    await this.ensureColumn(queryRunner, "goods_receipts", "status", "varchar(50) NULL DEFAULT 'Pending'");
    await this.ensureColumn(queryRunner, "goods_receipts", "total_received_qty", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "goods_receipts", "total_accepted_qty", "decimal(10,2) NOT NULL DEFAULT 0");
    await this.ensureColumn(queryRunner, "goods_receipts", "total_rejected_qty", "decimal(10,2) NOT NULL DEFAULT 0");

    // --- 7. INTERNAL NOTE REACTIONS ---
    // Ensure unique index exists
    try {
        await queryRunner.query(`ALTER TABLE \`internal_note_reactions\` ADD UNIQUE INDEX \`IDX_note_reaction_unique\` (\`note_id\`, \`note_type\`, \`user_id\`)`);
    } catch (err: any) {
        // Skip if already exists
        if (err?.errno !== 1061) console.log("[Audit] Note reaction unique index skip or fail:", err?.message);
    }
  }

  private async ensureColumn(queryRunner: QueryRunner, tableName: string, columnName: string, columnSpec: string): Promise<void> {
    const has = await queryRunner.hasColumn(tableName, columnName);
    if (!has) {
      console.log(`[Audit] Adding missing column: ${tableName}.${columnName}`);
      await queryRunner.query(`ALTER TABLE \`${tableName}\` ADD \`${columnName}\` ${columnSpec}`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Audit migrations are usually one-way or very complex to revert safely.
  }
}
