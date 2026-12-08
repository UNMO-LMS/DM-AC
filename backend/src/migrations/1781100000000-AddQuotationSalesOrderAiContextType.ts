import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationSalesOrderAiContextType1781100000000 implements MigrationInterface {
  name = "AddQuotationSalesOrderAiContextType1781100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_history\`
      MODIFY COLUMN \`context_type\` enum(
        'greeting','quick','job','machine','quotation','sales_order','invoice','delivery','general'
      ) NOT NULL DEFAULT 'general'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_history\`
      MODIFY COLUMN \`context_type\` enum(
        'greeting','quick','job','machine','general'
      ) NOT NULL DEFAULT 'general'
    `);
  }
}
