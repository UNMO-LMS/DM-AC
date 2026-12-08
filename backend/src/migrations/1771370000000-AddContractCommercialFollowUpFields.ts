import { MigrationInterface, QueryRunner } from "typeorm";

export class AddContractCommercialFollowUpFields1771370000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("contract_commercial_review");
        const hasPartsQty = table?.findColumnByName("parts_in_stock_quantity");
        const hasCommApproved = table?.findColumnByName("comm_approved_by");

        if (!hasPartsQty) {
            await queryRunner.query(`
                ALTER TABLE contract_commercial_review
                ADD COLUMN parts_in_stock_quantity INT NULL AFTER partsInStock;
            `);
        }

        if (!hasCommApproved) {
            await queryRunner.query(`
                ALTER TABLE contract_commercial_review
                ADD COLUMN comm_approved_by INT NULL AFTER status;
            `);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE contract_commercial_review DROP COLUMN IF EXISTS parts_in_stock_quantity`);
        await queryRunner.query(`ALTER TABLE contract_commercial_review DROP COLUMN IF EXISTS comm_approved_by`);
    }
}
