import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRfqDueDate1793000000004 implements MigrationInterface {
  name = "AddRfqDueDate1793000000004";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rfqs' AND COLUMN_NAME = 'dueDate'`
    );
    if (!exists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`rfqs\` ADD COLUMN \`dueDate\` VARCHAR(255) DEFAULT NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rfqs' AND COLUMN_NAME = 'dueDate'`
    );
    if (exists?.length) {
      await queryRunner.query(`ALTER TABLE \`rfqs\` DROP COLUMN \`dueDate\``);
    }
  }
}
