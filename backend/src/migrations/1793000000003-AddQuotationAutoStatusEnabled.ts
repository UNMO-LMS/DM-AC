import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationAutoStatusEnabled1793000000003 implements MigrationInterface {
  name = "AddQuotationAutoStatusEnabled1793000000003";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'auto_status_enabled'`
    );
    if (!exists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`quotations\` ADD COLUMN \`auto_status_enabled\` tinyint NOT NULL DEFAULT 1`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'auto_status_enabled'`
    );
    if (exists?.length) {
      await queryRunner.query(`ALTER TABLE \`quotations\` DROP COLUMN \`auto_status_enabled\``);
    }
  }
}
