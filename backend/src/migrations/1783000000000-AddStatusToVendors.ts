import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds a `status` column to vendors, mirroring customers (Active/Pending/
 * Inactive/Draft/New). Safe + idempotent: only adds if missing, and backfills
 * existing rows to "Active" so the segmentation chart isn't all "Draft".
 */
export class AddStatusToVendors1783000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("vendors");
        const hasColumn = table?.findColumnByName("status");
        if (!hasColumn) {
            await queryRunner.addColumn(
                "vendors",
                new TableColumn({
                    name: "status",
                    type: "varchar",
                    length: "50",
                    isNullable: true,
                })
            );
            await queryRunner.query(
                "UPDATE `vendors` SET `status` = 'Active' WHERE `status` IS NULL OR `status` = ''"
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("vendors");
        const hasColumn = table?.findColumnByName("status");
        if (hasColumn) {
            await queryRunner.dropColumn("vendors", "status");
        }
    }
}
