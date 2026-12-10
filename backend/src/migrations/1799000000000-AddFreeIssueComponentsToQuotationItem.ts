import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFreeIssueComponentsToQuotationItem1799000000000 implements MigrationInterface {
  name = "AddFreeIssueComponentsToQuotationItem1799000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const qiFiComp = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue_components'`
    );
    if (!qiFiComp?.length) {
      await queryRunner.query(
        `ALTER TABLE \`quotation_items\` ADD COLUMN \`free_issue_components\` TEXT NULL DEFAULT NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const qiFiComp = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue_components'`
    );
    if (qiFiComp?.length) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`free_issue_components\``);
    }
  }
}
