import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * NOTE (rewritten to be safe/idempotent):
 *
 * The original version of this file was an auto-generated `migration:generate`
 * dump (~1000 lines). It captured the full drift between a dev database and the
 * entities, which made it:
 *   - DESTRUCTIVE: it dropped columns the app still uses (e.g. quotations.quotation_type,
 *     sales_orders.feedback_*), and
 *   - FRAGILE: it dropped/re-added foreign keys and CHANGEd columns on tables that do
 *     not exist yet on every database (e.g. `vendor_tag_assignments`, which is only
 *     created later by CreateSharedTagsAndSubcontractDocument1785000000000), causing
 *     `ER_NO_SUCH_TABLE` on production.
 *
 * The genuine intent of this migration (per its name + the Customer entity) plus the
 * only NEW columns it introduced are additive. This rewrite keeps ONLY those additive
 * columns, each guarded so it is safe to run on any database state. All the destructive
 * DROPs, the FK drop/re-add churn, and the cosmetic CHANGE statements were removed.
 *
 * Databases that already ran the original migration will NOT re-run this one (TypeORM
 * tracks it by name in the `migrations` table), so this change only affects databases
 * where it is still pending.
 */
export class AddCustomerTierAndCurrencyCode1783348179498 implements MigrationInterface {
    name = 'AddCustomerTierAndCurrencyCode1783348179498'

    private additiveColumns: Array<{ table: string; column: string; definition: string }> = [
        { table: "customers", column: "currencyCode", definition: "varchar(10) NULL" },
        { table: "customers", column: "customerTier", definition: "varchar(50) NULL" },
        { table: "contracts", column: "attachments", definition: "json NULL" },
        { table: "calendar_events", column: "guests", definition: "json NULL" },
        { table: "calendar_events", column: "attachments", definition: "json NULL" },
        { table: "notifications", column: "meta", definition: "json NULL" },
        { table: "cad_dimensions", column: "meta", definition: "json NULL" },
        { table: "chat_messages", column: "mention_user_ids", definition: "json NULL" },
        { table: "machinist_requests", column: "requested_machine_ids", definition: "json NULL" },
        { table: "blogs", column: "images", definition: "json NULL" },
        { table: "blogs", column: "tags", definition: "json NULL" },
    ];

    public async up(queryRunner: QueryRunner): Promise<void> {
        for (const { table, column, definition } of this.additiveColumns) {
            if (!(await queryRunner.hasTable(table))) continue;
            if (await queryRunner.hasColumn(table, column)) continue;
            await queryRunner.query(
                `ALTER TABLE \`${table}\` ADD \`${column}\` ${definition}`
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        for (const { table, column } of [...this.additiveColumns].reverse()) {
            if (!(await queryRunner.hasTable(table))) continue;
            if (!(await queryRunner.hasColumn(table, column))) continue;
            await queryRunner.query(
                `ALTER TABLE \`${table}\` DROP COLUMN \`${column}\``
            );
        }
    }

}
