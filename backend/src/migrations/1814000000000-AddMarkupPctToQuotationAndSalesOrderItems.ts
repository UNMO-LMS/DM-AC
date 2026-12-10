import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMarkupPctToQuotationAndSalesOrderItems1814000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        const quoteCols = await queryRunner.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'markup_pct'`
        );
        if (quoteCols.length === 0) {
            await queryRunner.query(
                `ALTER TABLE \`quotation_items\` ADD \`markup_pct\` decimal(10,2) NULL`
            );
        }

        const soCols = await queryRunner.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'markup_pct'`
        );
        if (soCols.length === 0) {
            await queryRunner.query(
                `ALTER TABLE \`sales_order_items\` ADD \`markup_pct\` decimal(10,2) NULL`
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE \`quotation_items\` DROP COLUMN \`markup_pct\``
        );
        await queryRunner.query(
            `ALTER TABLE \`sales_order_items\` DROP COLUMN \`markup_pct\``
        );
    }
}
