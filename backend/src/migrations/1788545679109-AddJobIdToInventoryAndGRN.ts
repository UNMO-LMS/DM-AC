import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddJobIdToInventoryAndGRN1788545679109 implements MigrationInterface {
    name = 'AddJobIdToInventoryAndGRN1788545679109'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn("goods_receipts", new TableColumn({
            name: "job_id",
            type: "int",
            isNullable: true
        }));

        await queryRunner.addColumn("item_inventory", new TableColumn({
            name: "job_id",
            type: "int",
            isNullable: true
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("item_inventory", "job_id");
        await queryRunner.dropColumn("goods_receipts", "job_id");
    }

}
