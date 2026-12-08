import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEmployeeBreakMinutes1782400000000 implements MigrationInterface {
  name = "AddEmployeeBreakMinutes1782400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`users\`
      ADD COLUMN \`break_minutes\` int NOT NULL DEFAULT 0
    `);
    await queryRunner.query(`
      ALTER TABLE \`clock_sessions\`
      ADD COLUMN \`break_minutes_applied\` int NULL
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`employee_break_time_audits\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`changed_by_user_id\` int NOT NULL,
        \`target_employee_id\` int NOT NULL,
        \`old_value\` int NOT NULL,
        \`new_value\` int NOT NULL,
        \`changed_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_break_audit_target\` (\`target_employee_id\`, \`changed_at\`),
        CONSTRAINT \`FK_break_audit_changed_by\` FOREIGN KEY (\`changed_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_break_audit_target\` FOREIGN KEY (\`target_employee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`employee_break_time_audits\``);
    await queryRunner.query(`
      ALTER TABLE \`clock_sessions\`
      DROP COLUMN \`break_minutes_applied\`
    `);
    await queryRunner.query(`
      ALTER TABLE \`users\`
      DROP COLUMN \`break_minutes\`
    `);
  }
}
