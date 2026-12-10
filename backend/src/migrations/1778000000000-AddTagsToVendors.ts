import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddTagsToVendors1778000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("vendors");
        const hasColumn = table?.findColumnByName("tags");
        if (!hasColumn) {
            await queryRunner.addColumn(
                "vendors",
                new TableColumn({
                    name: "tags",
                    type: "text",
                    isNullable: true,
                })
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("vendors");
        const hasColumn = table?.findColumnByName("tags");
        if (hasColumn) {
            await queryRunner.dropColumn("vendors", "tags");
        }
    }
}
