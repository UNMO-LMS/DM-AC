import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from "typeorm";

export class SyncPoAndQuotationColumns1775924000000 implements MigrationInterface {
    name = "SyncPoAndQuotationColumns1775924000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Update purchase_orders table
        const poTable = await queryRunner.getTable("purchase_orders");
        if (poTable) {
            const hasPoc = poTable.findColumnByName("point_of_contact");
            if (!hasPoc) {
                await queryRunner.addColumn(
                    "purchase_orders",
                    new TableColumn({
                        name: "point_of_contact",
                        type: "varchar",
                        length: "150",
                        isNullable: true,
                    })
                );
            }
        }

        // 2. Update quotation_items table
        const qiTable = await queryRunner.getTable("quotation_items");
        if (qiTable) {
            const hasSub = qiTable.findColumnByName("is_subcontracted");
            if (!hasSub) {
                await queryRunner.addColumn(
                    "quotation_items",
                    new TableColumn({
                        name: "is_subcontracted",
                        type: "tinyint",
                        width: 1,
                        default: 0,
                        isNullable: false,
                    })
                );
            }

            const hasVendor = qiTable.findColumnByName("vendor_id");
            if (!hasVendor) {
                await queryRunner.addColumn(
                    "quotation_items",
                    new TableColumn({
                        name: "vendor_id",
                        type: "int",
                        isNullable: true,
                    })
                );

                // Add Foreign Key for vendor_id
                await queryRunner.createForeignKey(
                    "quotation_items",
                    new TableForeignKey({
                        name: "FK_quotation_items_vendor",
                        columnNames: ["vendor_id"],
                        referencedColumnNames: ["id"],
                        referencedTableName: "vendors",
                        onDelete: "NO ACTION",
                        onUpdate: "NO ACTION",
                    })
                );
            }
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const qiTable = await queryRunner.getTable("quotation_items");
        if (qiTable) {
            const hasVendor = qiTable.findColumnByName("vendor_id");
            if (hasVendor) {
                // Drop Foreign Key first
                const table = await queryRunner.getTable("quotation_items");
                const foreignKey = table?.foreignKeys.find(
                    (fk) => fk.columnNames.indexOf("vendor_id") !== -1
                );
                if (foreignKey) {
                    await queryRunner.dropForeignKey("quotation_items", foreignKey);
                }
                await queryRunner.dropColumn("quotation_items", "vendor_id");
            }

            const hasSub = qiTable.findColumnByName("is_subcontracted");
            if (hasSub) {
                await queryRunner.dropColumn("quotation_items", "is_subcontracted");
            }
        }

        const poTable = await queryRunner.getTable("purchase_orders");
        if (poTable) {
            const hasPoc = poTable.findColumnByName("point_of_contact");
            if (hasPoc) {
                await queryRunner.dropColumn("purchase_orders", "point_of_contact");
            }
        }
    }
}
