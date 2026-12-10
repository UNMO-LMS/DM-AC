import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMarkupPercentToQuotation1776500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const cols = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'markup_percent'`
    );
    if (cols.length === 0) {
      await queryRunner.query(
        `ALTER TABLE \`quotations\` ADD \`markup_percent\` decimal(10,2) NOT NULL DEFAULT 0`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`quotations\` DROP COLUMN \`markup_percent\``
    );
  }
}
