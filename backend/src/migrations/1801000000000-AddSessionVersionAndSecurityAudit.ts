import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSessionVersionAndSecurityAudit1801000000000 implements MigrationInterface {
  name = "AddSessionVersionAndSecurityAudit1801000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
      ADD COLUMN session_version INT NOT NULL DEFAULT 0
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS security_audit_logs (
        id CHAR(36) NOT NULL PRIMARY KEY,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        action VARCHAR(64) NOT NULL,
        actor_user_id INT NULL,
        target_user_id INT NULL,
        message VARCHAR(512) NOT NULL,
        meta JSON NULL,
        ip_address VARCHAR(64) NULL,
        user_agent VARCHAR(512) NULL,
        INDEX idx_security_audit_action_created (action, created_at),
        INDEX idx_security_audit_target (target_user_id, created_at),
        INDEX idx_security_audit_actor (actor_user_id, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS security_audit_logs`);
    await queryRunner.query(`ALTER TABLE users DROP COLUMN session_version`);
  }
}
