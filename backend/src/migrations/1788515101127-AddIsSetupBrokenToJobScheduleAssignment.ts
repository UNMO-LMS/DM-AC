import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsSetupBrokenToJobScheduleAssignment1788515101127 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` ADD \`is_setup_broken\` tinyint NOT NULL DEFAULT 0`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` DROP COLUMN \`is_setup_broken\``);
    }

}
