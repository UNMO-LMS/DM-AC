import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSubcontractDocumentAndPricingModeToSalesOrderItems1785784499423 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE sales_order_items ADD COLUMN subcontract_document VARCHAR(255) NULL`);
        await queryRunner.query(`ALTER TABLE sales_order_items ADD COLUMN pricing_mode VARCHAR(20) NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE sales_order_items DROP COLUMN subcontract_document`);
        await queryRunner.query(`ALTER TABLE sales_order_items DROP COLUMN pricing_mode`);
    }

}
