import { MigrationInterface, QueryRunner } from "typeorm";

export class AddChatMessageAttachments1772100000000 implements MigrationInterface {
  name = "AddChatMessageAttachments1772100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 60)}... (${err.code || err})`);
      }
    };
    await safeQuery("ALTER TABLE `chat_messages` ADD COLUMN `attachment_url` varchar(512) NULL");
    await safeQuery("ALTER TABLE `chat_messages` ADD COLUMN `attachment_file_name` varchar(255) NULL");
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 60)}... (${err.code || err})`);
      }
    };
    await safeQuery("ALTER TABLE `chat_messages` DROP COLUMN `attachment_url`");
    await safeQuery("ALTER TABLE `chat_messages` DROP COLUMN `attachment_file_name`");
  }
}
