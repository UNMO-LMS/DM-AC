import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationItemNotes1829000000000 implements MigrationInterface {
    name = 'AddQuotationItemNotes1829000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // We use try/catch or IF NOT EXISTS to prevent error if the column already exists
        const hasColumn = await queryRunner.hasColumn("quotation_items", "notes");
        if (!hasColumn) {
            await queryRunner.query(`ALTER TABLE \`quotation_items\` ADD \`notes\` text NULL`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const hasColumn = await queryRunner.hasColumn("quotation_items", "notes");
        if (hasColumn) {
            await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`notes\``);
        }
    }
}
