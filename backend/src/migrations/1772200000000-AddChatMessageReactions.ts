import { MigrationInterface, QueryRunner } from "typeorm";

export class AddChatMessageReactions1772200000000 implements MigrationInterface {
  name = "AddChatMessageReactions1772200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 60)}... (${err.code || err})`);
      }
    };
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`chat_message_reactions\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`message_id\` int NOT NULL,
        \`user_id\` int NOT NULL,
        \`emoji\` varchar(20) NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_chat_message_reaction_user_message\` (\`message_id\`, \`user_id\`),
        INDEX \`IDX_chat_message_reactions_message_id\` (\`message_id\`),
        CONSTRAINT \`FK_chat_message_reactions_message\` FOREIGN KEY (\`message_id\`) REFERENCES \`chat_messages\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_chat_message_reactions_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 60)}... (${err.code || err})`);
      }
    };
    await safeQuery("DROP TABLE IF EXISTS `chat_message_reactions`");
  }
}
