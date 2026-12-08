import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPoCustomerVendorAiContextType1781300000000 implements MigrationInterface {
  name = "AddPoCustomerVendorAiContextType1781300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_history\`
      MODIFY COLUMN \`context_type\` enum(
        'greeting','quick','job','machine','quotation','sales_order',
        'purchase_order','customer','vendor','general'
      ) NOT NULL DEFAULT 'general'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`ai_chat_history\`
      MODIFY COLUMN \`context_type\` enum(
        'greeting','quick','job','machine','quotation','sales_order','general'
      ) NOT NULL DEFAULT 'general'
    `);
  }
}
