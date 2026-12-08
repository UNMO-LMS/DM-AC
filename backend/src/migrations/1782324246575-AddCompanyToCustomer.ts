import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Adds the `company` column to `customers`.
 *
 * NOTE: The original auto-generated version of this migration was a full
 * schema reconciliation that dropped dozens of foreign keys and columns
 * (clock photos, notification meta, blog tags, etc.). That was destructive
 * and unsafe, so it has been reduced to the single intended change.
 */
export class AddCompanyToCustomer1782324246575 implements MigrationInterface {
    name = 'AddCompanyToCustomer1782324246575'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const hasCompany = await queryRunner.hasColumn("customers", "company");
        if (!hasCompany) {
            await queryRunner.query(
                "ALTER TABLE `customers` ADD `company` varchar(150) NULL"
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const hasCompany = await queryRunner.hasColumn("customers", "company");
        if (hasCompany) {
            await queryRunner.query(
                "ALTER TABLE `customers` DROP COLUMN `company`"
            );
        }
    }
}
