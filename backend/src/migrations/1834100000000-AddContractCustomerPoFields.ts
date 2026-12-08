import { MigrationInterface, QueryRunner } from "typeorm";

export class AddContractCustomerPoFields1834100000000 implements MigrationInterface {
  name = "AddContractCustomerPoFields1834100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasPo = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contracts' AND COLUMN_NAME = 'has_customer_po'`
    );
    if (!hasPo?.length) {
      await queryRunner.query(
        `ALTER TABLE \`contracts\` ADD \`has_customer_po\` enum('Yes','No') NOT NULL DEFAULT 'No'`
      );
    }
    const hasRfq = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contracts' AND COLUMN_NAME = 'customer_rfq'`
    );
    if (!hasRfq?.length) {
      await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`customer_rfq\` varchar(255) NULL`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`customer_rfq\``).catch(() => {});
    await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`has_customer_po\``).catch(() => {});
  }
}
