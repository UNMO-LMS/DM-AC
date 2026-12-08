import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationItemFreeIssueComponents1799200000000 implements MigrationInterface {
  name = "AddQuotationItemFreeIssueComponents1799200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(`
      SHOW COLUMNS FROM quotation_items LIKE 'free_issue_components'
    `);
    if (!rows.length) {
      await queryRunner.query(`
        ALTER TABLE quotation_items
        ADD COLUMN \`free_issue_components\` TEXT NULL
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(`
      SHOW COLUMNS FROM quotation_items LIKE 'free_issue_components'
    `);
    if (rows.length) {
      await queryRunner.query(`ALTER TABLE quotation_items DROP COLUMN \`free_issue_components\``);
    }
  }
}
