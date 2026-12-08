import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAiChatSessions1781200000000 implements MigrationInterface {
  name = "AddAiChatSessions1781200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`ai_chat_sessions\` (
        \`id\` varchar(36) NOT NULL,
        \`user_id\` int NOT NULL,
        \`title\` varchar(120) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_ai_chat_sessions_user_updated\` (\`user_id\`, \`updated_at\`),
        CONSTRAINT \`FK_ai_chat_sessions_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await queryRunner.query(`
      ALTER TABLE \`ai_chat_history\`
      ADD COLUMN \`session_id\` varchar(36) NULL AFTER \`user_id\`,
      ADD INDEX \`IDX_ai_chat_history_session\` (\`session_id\`, \`created_at\`)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_history\`
      DROP INDEX \`IDX_ai_chat_history_session\`,
      DROP COLUMN \`session_id\`
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS \`ai_chat_sessions\``);
  }
}
