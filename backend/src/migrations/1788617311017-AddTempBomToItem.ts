import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTempBomToItem1788617311017 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`items\` ADD \`temp_bom\` json NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`temp_bom\``);
    }

}
