import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAdditionalNoteToPurchaseOrder1771617996198 implements MigrationInterface {
    name = 'AddAdditionalNoteToPurchaseOrder1771617996198'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Attempt to add the column. Ignore if it already exists.
        const table = await queryRunner.getTable("purchase_orders");
        if (table && !table.findColumnByName("additional_note")) {
            await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD \`additional_note\` text NULL`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("purchase_orders");
        if (table && table.findColumnByName("additional_note")) {
            await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP COLUMN \`additional_note\``);
        }
    }
}
