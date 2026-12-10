import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Ensures every column declared on the PurchaseOrder entity actually exists on the
 * `purchase_orders` table.
 *
 * Several "loose" columns (currency_code, priority, shipping_method, payment_terms,
 * vendor_address, etc.) were only ever referenced by CHANGE statements wrapped in
 * safeQuery/try-catch in older migrations — they were never created by a real ADD.
 * On databases that were provisioned from an older schema import these columns are
 * missing, which breaks any TypeORM query that selects the full PurchaseOrder entity
 * (e.g. Quality Control inspections -> "Unknown column 'po.currency_code' in 'field list'").
 *
 * This migration is fully guarded (hasColumn), so it is safe/idempotent on any DB:
 * it only adds the columns that are actually missing.
 */
export class EnsurePurchaseOrderColumns1789000000000 implements MigrationInterface {
    name = "EnsurePurchaseOrderColumns1789000000000";

    private columns: Array<{ name: string; definition: string }> = [
        { name: "receiving_status", definition: "varchar(50) NULL" },
        { name: "notes_to_vendor", definition: "text NULL" },
        { name: "additional_note", definition: "text NULL" },
        { name: "ship_to", definition: "text NULL" },
        { name: "bill_to", definition: "text NULL" },
        { name: "lead_time_days", definition: "int NULL" },
        { name: "quote_ref", definition: "varchar(100) NULL" },
        { name: "currency_code", definition: "varchar(10) NULL" },
        { name: "priority", definition: "varchar(50) NULL" },
        { name: "shipping_method", definition: "varchar(100) NULL" },
        { name: "payment_terms", definition: "varchar(100) NULL" },
        { name: "vendor_address", definition: "text NULL" },
        { name: "vendor_specialty", definition: "varchar(255) NULL" },
        { name: "quickbooks_realm_id", definition: "varchar(50) NULL" },
        { name: "quickbooks_po_id", definition: "varchar(50) NULL" },
        { name: "quickbooks_po_sync_token", definition: "varchar(32) NULL" },
        { name: "xero_tenant_id", definition: "varchar(255) NULL" },
        { name: "xero_po_id", definition: "varchar(255) NULL" },
        { name: "xero_po_number", definition: "varchar(255) NULL" },
        { name: "point_of_contact", definition: "varchar(150) NULL" },
        { name: "required_documentation", definition: "text NULL" },
        { name: "sales_order_id", definition: "int NULL" },
        { name: "sales_order_item_job_id", definition: "int NULL" },
        { name: "job_schedule_assignment_id", definition: "int NULL" },
        { name: "include_tax", definition: "tinyint(1) NOT NULL DEFAULT 1" },
    ];

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (!(await queryRunner.hasTable("purchase_orders"))) return;
        for (const { name, definition } of this.columns) {
            if (await queryRunner.hasColumn("purchase_orders", name)) continue;
            await queryRunner.query(
                `ALTER TABLE \`purchase_orders\` ADD \`${name}\` ${definition}`
            );
        }
    }

    public async down(): Promise<void> {
        // No-op: these columns are required by the PurchaseOrder entity, so we do not
        // drop them on rollback (dropping would re-break the app).
    }
}
