import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationCustomerContact1793400000000 implements MigrationInterface {
  name = "AddQuotationCustomerContact1793400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'customer_contact'`
    );
    if (!exists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`quotations\` ADD COLUMN \`customer_contact\` varchar(150) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'customer_contact'`
    );
    if (exists?.length) {
      await queryRunner.query(`ALTER TABLE \`quotations\` DROP COLUMN \`customer_contact\``);
    }
  }
}
