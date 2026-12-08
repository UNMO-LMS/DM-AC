import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Same root cause as EnsurePurchaseOrderColumns1789000000000: a number of columns on
 * `vendors` and `sales_orders` were only ever referenced by CHANGE statements wrapped
 * in safeQuery/try-catch (which no-op when the column is missing) and never created by
 * a real ADD. On databases provisioned from an older schema import these columns are
 * absent, breaking any TypeORM query that selects the full entity — e.g. Quality
 * Control inspections eager-loads Vendor and joins SalesOrder ("so").
 *
 * Fully guarded (hasColumn) so it only adds what is missing; safe/idempotent anywhere.
 *
 * NOTE: Vendor uses TypeORM's default (camelCase) column names for un-named @Column()s
 * (e.g. `profilePicture`, `shippingMethod`), so those names are intentional here.
 */
export class EnsureVendorAndSalesOrderColumns1790000000000 implements MigrationInterface {
    name = "EnsureVendorAndSalesOrderColumns1790000000000";

    private vendorColumns: Array<{ name: string; definition: string }> = [
        { name: "pointOfContact", definition: "varchar(150) NULL" },
        { name: "points_of_contact", definition: "text NULL" },
        { name: "emailAddress", definition: "varchar(150) NULL" },
        { name: "shippingMethod", definition: "varchar(100) NULL" },
        { name: "address", definition: "text NULL" },
        { name: "shippingAddress", definition: "text NULL" },
        { name: "billingAddress", definition: "text NULL" },
        { name: "paymentTerms", definition: "varchar(100) NULL" },
        { name: "status", definition: "varchar(50) NULL" },
        { name: "speciality", definition: "text NULL" },
        { name: "attachments", definition: "text NULL" },
        { name: "lead_time_days", definition: "int NULL" },
        { name: "profilePicture", definition: "text NULL" },
        { name: "tags", definition: "text NULL" },
    ];

    private salesOrderColumns: Array<{ name: string; definition: string }> = [
        { name: "customer_id", definition: "int NULL" },
        { name: "customer_name", definition: "varchar(255) NULL" },
        { name: "customer_phone", definition: "varchar(255) NULL" },
        { name: "customer_email", definition: "varchar(255) NULL" },
        { name: "customer_address", definition: "varchar(255) NULL" },
        { name: "shipping_method", definition: "varchar(255) NULL" },
        { name: "payment_terms", definition: "varchar(255) NULL" },
        { name: "customer_po", definition: "varchar(255) NULL" },
        { name: "customer_notes", definition: "varchar(255) NULL" },
        { name: "status", definition: "varchar(255) NULL" },
        { name: "priority", definition: "varchar(255) NULL" },
        { name: "payment_status", definition: "varchar(255) NULL" },
        { name: "shipped_status", definition: "varchar(255) NULL" },
        { name: "currency_code", definition: "varchar(255) NULL" },
        { name: "customer_tier", definition: "varchar(255) NULL" },
        { name: "sales_person", definition: "varchar(255) NULL" },
        { name: "subtotal", definition: "decimal(10,2) NOT NULL DEFAULT 0" },
        { name: "tax_amount", definition: "decimal(10,2) NOT NULL DEFAULT 0" },
        { name: "total_amount", definition: "decimal(10,2) NOT NULL DEFAULT 0" },
        { name: "attachments", definition: "text NULL" },
        { name: "quotation_id", definition: "int NULL" },
        { name: "include_tax", definition: "tinyint(1) NOT NULL DEFAULT 1" },
        { name: "quickbooks_realm_id", definition: "varchar(50) NULL" },
        { name: "quickbooks_sales_order_id", definition: "varchar(50) NULL" },
        { name: "quickbooks_so_sync_token", definition: "varchar(32) NULL" },
        { name: "quickbooks_total_amt", definition: "decimal(14,2) NULL" },
        { name: "quickbooks_balance", definition: "decimal(14,2) NULL" },
        { name: "quickbooks_remote_updated_at", definition: "datetime NULL" },
        { name: "quickbooks_invoice_id", definition: "varchar(50) NULL" },
        { name: "quickbooks_invoice_doc_number", definition: "varchar(100) NULL" },
        { name: "xero_tenant_id", definition: "varchar(255) NULL" },
        { name: "xero_invoice_id", definition: "varchar(255) NULL" },
        { name: "xero_invoice_number", definition: "varchar(255) NULL" },
    ];

    private async ensureColumns(
        queryRunner: QueryRunner,
        table: string,
        columns: Array<{ name: string; definition: string }>
    ): Promise<void> {
        if (!(await queryRunner.hasTable(table))) return;
        for (const { name, definition } of columns) {
            if (await queryRunner.hasColumn(table, name)) continue;
            await queryRunner.query(`ALTER TABLE \`${table}\` ADD \`${name}\` ${definition}`);
        }
    }

    public async up(queryRunner: QueryRunner): Promise<void> {
        await this.ensureColumns(queryRunner, "vendors", this.vendorColumns);
        await this.ensureColumns(queryRunner, "sales_orders", this.salesOrderColumns);
    }

    public async down(): Promise<void> {
        // No-op: these columns are required by the entities; dropping would re-break the app.
    }
}
