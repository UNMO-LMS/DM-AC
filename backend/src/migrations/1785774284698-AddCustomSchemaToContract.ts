import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCustomSchemaToContract1785774284698 implements MigrationInterface {
    name = 'AddCustomSchemaToContract1785774284698'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`cr_custom_schema\` json NULL`);
        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`is_completed\` tinyint NOT NULL DEFAULT 0`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`is_completed\``);
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`cr_custom_schema\``);
    }
}
