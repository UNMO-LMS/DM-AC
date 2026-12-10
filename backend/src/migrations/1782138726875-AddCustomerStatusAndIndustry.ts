import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCustomerStatusAndIndustry1782138726875 implements MigrationInterface {
    name = 'AddCustomerStatusAndIndustry1782138726875'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`customers\` ADD \`status\` varchar(50) NULL DEFAULT 'Active'`);
        await queryRunner.query(`ALTER TABLE \`customers\` ADD \`industry\` varchar(150) NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`customers\` DROP COLUMN \`industry\``);
        await queryRunner.query(`ALTER TABLE \`customers\` DROP COLUMN \`status\``);
    }
}
