import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * A previous auto-generated migration (AddCustomerTierAndCurrencyCode1783348179498)
 * accidentally DROPPED `quotations.quotation_type`, but the Quotation entity and
 * controllers still use it — causing "Unknown column 'quotation.quotation_type'".
 * This restores the column. Idempotent so it is safe on DBs where it still exists.
 */
export class RestoreQuotationType1788000000000 implements MigrationInterface {
    name = 'RestoreQuotationType1788000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("quotations");
        const hasColumn = table?.columns.some((c) => c.name === "quotation_type");
        if (!hasColumn) {
            await queryRunner.query(
                "ALTER TABLE `quotations` ADD `quotation_type` varchar(30) NULL DEFAULT 'calculator'"
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("quotations");
        const hasColumn = table?.columns.some((c) => c.name === "quotation_type");
        if (hasColumn) {
            await queryRunner.query("ALTER TABLE `quotations` DROP COLUMN `quotation_type`");
        }
    }
}
