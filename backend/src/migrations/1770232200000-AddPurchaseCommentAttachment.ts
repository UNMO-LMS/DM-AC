import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddPurchaseCommentAttachment1770232200000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("purchase_comments");
        if (table) {
            const column = table.findColumnByName("attachment_path");
            if (!column) {
                await queryRunner.addColumn("purchase_comments", new TableColumn({
                    name: "attachment_path",
                    type: "text",
                    isNullable: true
                }));
            }
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("purchase_comments");
        if (table) {
            const column = table.findColumnByName("attachment_path");
            if (column) {
                await queryRunner.dropColumn("purchase_comments", "attachment_path");
            }
        }
    }

}
