import { MigrationInterface, QueryRunner } from "typeorm";

export class AddShippingAndCertifications1785778826767 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const tables = ["quotations", "sales_orders", "purchase_orders"];
        for (const table of tables) {
            await queryRunner.query(`ALTER TABLE ${table} ADD COLUMN shipping_cost DECIMAL(10, 2) DEFAULT 0`);
            await queryRunner.query(`ALTER TABLE ${table} ADD COLUMN certifications_charge DECIMAL(10, 2) DEFAULT 0`);
            await queryRunner.query(`ALTER TABLE ${table} ADD COLUMN certifications_title VARCHAR(255) DEFAULT NULL`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const tables = ["quotations", "sales_orders", "purchase_orders"];
        for (const table of tables) {
            await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN shipping_cost`);
            await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN certifications_charge`);
            await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN certifications_title`);
        }
    }

}
