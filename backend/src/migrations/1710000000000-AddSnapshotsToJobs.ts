import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSnapshotsToJobs1710000000000 implements MigrationInterface {
    name = "AddSnapshotsToJobs1710000000000"

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("sales_order_item_jobs");
        if (table && !table.findColumnByName("bom_snapshot")) {
            await queryRunner.query(`ALTER TABLE sales_order_item_jobs ADD COLUMN bom_snapshot JSON NULL`);
        }
        if (table && !table.findColumnByName("routing_snapshot")) {
            await queryRunner.query(`ALTER TABLE sales_order_item_jobs ADD COLUMN routing_snapshot JSON NULL`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("sales_order_item_jobs");
        if (table && table.findColumnByName("routing_snapshot")) {
            await queryRunner.query(`ALTER TABLE sales_order_item_jobs DROP COLUMN routing_snapshot`);
        }
        if (table && table.findColumnByName("bom_snapshot")) {
            await queryRunner.query(`ALTER TABLE sales_order_item_jobs DROP COLUMN bom_snapshot`);
        }
    }
}