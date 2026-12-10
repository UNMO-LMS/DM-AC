import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAiChatHistoryFeedbackAndConfidence1824000000000 implements MigrationInterface {
  name = "AddAiChatHistoryFeedbackAndConfidence1824000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("ai_chat_history");
    if (table) {
      const hasFeedback = table.findColumnByName("feedback");
      if (!hasFeedback) {
        await queryRunner.query(
          `ALTER TABLE \`ai_chat_history\` ADD COLUMN \`feedback\` varchar(20) NULL DEFAULT NULL`
        );
      }

      const hasConfidence = table.findColumnByName("confidence_score");
      if (!hasConfidence) {
        await queryRunner.query(
          `ALTER TABLE \`ai_chat_history\` ADD COLUMN \`confidence_score\` decimal(4,2) NULL DEFAULT NULL`
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("ai_chat_history");
    if (table) {
      const hasConfidence = table.findColumnByName("confidence_score");
      if (hasConfidence) {
        await queryRunner.query(
          `ALTER TABLE \`ai_chat_history\` DROP COLUMN \`confidence_score\``
        );
      }

      const hasFeedback = table.findColumnByName("feedback");
      if (hasFeedback) {
        await queryRunner.query(
          `ALTER TABLE \`ai_chat_history\` DROP COLUMN \`feedback\``
        );
      }
    }
  }
}
