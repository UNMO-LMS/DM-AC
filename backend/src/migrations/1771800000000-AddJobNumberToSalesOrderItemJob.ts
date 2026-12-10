import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddJobNumberToSalesOrderItemJob1771800000000 implements MigrationInterface {
    name = 'AddJobNumberToSalesOrderItemJob1771800000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        try {
            await queryRunner.addColumn("sales_order_item_jobs", new TableColumn({
                name: "job_number",
                type: "varchar",
                length: "100",
                isNullable: true,
            }));
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: job_number column already exists");
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("sales_order_item_jobs", "job_number");
    }
}
