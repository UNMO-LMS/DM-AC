import { MigrationInterface, QueryRunner } from "typeorm";

export class AddNotesToVendor1793000000005 implements MigrationInterface {
  name = "AddNotesToVendor1793000000005";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'notes'`
    );
    if (!exists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`vendors\` ADD COLUMN \`notes\` TEXT DEFAULT NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'notes'`
    );
    if (exists?.length) {
      await queryRunner.query(`ALTER TABLE \`vendors\` DROP COLUMN \`notes\``);
    }
  }
}
