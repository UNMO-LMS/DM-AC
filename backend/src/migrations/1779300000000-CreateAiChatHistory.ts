import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAiChatHistory1779300000000 implements MigrationInterface {
  name = "CreateAiChatHistory1779300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`ai_chat_history\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` int NOT NULL,
        \`message\` text NOT NULL,
        \`response\` text NULL,
        \`context_type\` enum('greeting','quick','job','machine','general') NOT NULL DEFAULT 'general',
        \`tokens_used\` int NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_ai_chat_history_user_created\` (\`user_id\`, \`created_at\`),
        CONSTRAINT \`FK_ai_chat_history_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`ai_chat_history\``);
  }
}
