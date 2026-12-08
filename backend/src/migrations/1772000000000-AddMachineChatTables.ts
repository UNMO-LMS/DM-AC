import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMachineChatTables1772000000000 implements MigrationInterface {
  name = "AddMachineChatTables1772000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 60)}... (${err.code || err})`);
      }
    };

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`chat_rooms\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`name\` varchar(255) NULL,
        \`room_id\` varchar(100) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_chat_rooms_room_id\` (\`room_id\`)
      ) ENGINE=InnoDB;
    `);

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`chat_room_participants\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`room_id\` int NOT NULL,
        \`user_id\` int NOT NULL,
        \`last_seen_at\` datetime NULL,
        \`joined_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_chat_participant_room_user\` (\`room_id\`, \`user_id\`),
        INDEX \`IDX_chat_participants_user_id\` (\`user_id\`),
        CONSTRAINT \`FK_chat_participants_room\` FOREIGN KEY (\`room_id\`) REFERENCES \`chat_rooms\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_chat_participants_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB;
    `);

    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`chat_messages\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`room_id\` int NOT NULL,
        \`sender_id\` int NOT NULL,
        \`body\` text NOT NULL,
        \`mention_user_ids\` json NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_chat_messages_room_id\` (\`room_id\`),
        INDEX \`IDX_chat_messages_created_at\` (\`created_at\`),
        CONSTRAINT \`FK_chat_messages_room\` FOREIGN KEY (\`room_id\`) REFERENCES \`chat_rooms\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_chat_messages_sender\` FOREIGN KEY (\`sender_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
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
    await safeQuery("DROP TABLE IF EXISTS `chat_messages`");
    await safeQuery("DROP TABLE IF EXISTS `chat_room_participants`");
    await safeQuery("DROP TABLE IF EXISTS `chat_rooms`");
  }
}
