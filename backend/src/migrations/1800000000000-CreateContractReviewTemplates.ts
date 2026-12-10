import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateContractReviewTemplates1800000000000 implements MigrationInterface {
    name = 'CreateContractReviewTemplates1800000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE \`contract_review_templates\` (
                \`id\` int NOT NULL AUTO_INCREMENT,
                \`version\` int NOT NULL,
                \`schema_json\` json NOT NULL,
                \`is_active\` tinyint NOT NULL DEFAULT 1,
                \`created_by\` varchar(255) NOT NULL,
                \`created_at\` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB
        `);

        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`cr_template_version_id\` int NULL`);
        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`commercial_dynamic_responses\` json NULL`);
        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`production_dynamic_responses\` json NULL`);
        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`quality_dynamic_responses\` json NULL`);
        await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`supply_chain_dynamic_responses\` json NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`supply_chain_dynamic_responses\``);
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`quality_dynamic_responses\``);
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`production_dynamic_responses\``);
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`commercial_dynamic_responses\``);
        await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`cr_template_version_id\``);
        
        await queryRunner.query(`DROP TABLE \`contract_review_templates\``);
    }
}
