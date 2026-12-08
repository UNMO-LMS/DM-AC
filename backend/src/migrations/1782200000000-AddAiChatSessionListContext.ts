import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAiChatSessionListContext1782200000000 implements MigrationInterface {
  name = "AddAiChatSessionListContext1782200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_sessions\`
      ADD COLUMN \`last_list_context\` json NULL AFTER \`title\`
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_sessions\`
      DROP COLUMN \`last_list_context\`
    `);
  }
}
