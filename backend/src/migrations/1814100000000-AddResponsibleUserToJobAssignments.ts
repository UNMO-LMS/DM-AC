import { MigrationInterface, QueryRunner } from "typeorm";

export class AddResponsibleUserToJobAssignments1814100000000 implements MigrationInterface {
  name = "AddResponsibleUserToJobAssignments1814100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const cols = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'job_schedule_assignments'
          AND COLUMN_NAME = 'responsible_user_id'`
    );
    if (!cols?.length) {
      await queryRunner.query(`
        ALTER TABLE \`job_schedule_assignments\`
          ADD COLUMN \`responsible_user_id\` int NULL,
          ADD INDEX \`IDX_jsa_responsible_user\` (\`responsible_user_id\`)
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const cols = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'job_schedule_assignments'
          AND COLUMN_NAME = 'responsible_user_id'`
    );
    if (cols?.length) {
      await queryRunner.query(`
        ALTER TABLE \`job_schedule_assignments\` DROP COLUMN \`responsible_user_id\`
      `);
    }
  }
}
