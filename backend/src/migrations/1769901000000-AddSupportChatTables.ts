import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSupportChatTables1769901000000 implements MigrationInterface {
  name = "AddSupportChatTables1769901000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 60)}... (${err.code || err})`);
      }
    };

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`support_conversations\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`userId\` int NULL,
        \`guestToken\` varchar(64) NULL,
        \`guestName\` varchar(255) NULL,
        \`guestEmail\` varchar(255) NULL,
        \`status\` varchar(32) NOT NULL DEFAULT 'open',
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_support_guestToken\` (\`guestToken\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB;
    `);

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`support_messages\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`conversationId\` int NOT NULL,
        \`senderType\` varchar(32) NOT NULL,
        \`body\` text NOT NULL,
        \`emailMessageId\` varchar(255) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_support_message_conversation\` (\`conversationId\`),
        CONSTRAINT \`FK_support_message_conversation\`
          FOREIGN KEY (\`conversationId\`) REFERENCES \`support_conversations\`(\`id\`)
          ON DELETE CASCADE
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
    await safeQuery("DROP TABLE IF EXISTS `support_messages`");
    await safeQuery("DROP TABLE IF EXISTS `support_conversations`");
  }
}
