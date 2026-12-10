import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCustomerContactToSalesOrder1818000000000 implements MigrationInterface {
  name = "AddCustomerContactToSalesOrder1818000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_orders' AND COLUMN_NAME = 'customer_contact'`
    );
    if (!exists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`sales_orders\` ADD COLUMN \`customer_contact\` varchar(150) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_orders' AND COLUMN_NAME = 'customer_contact'`
    );
    if (exists?.length) {
      await queryRunner.query(`ALTER TABLE \`sales_orders\` DROP COLUMN \`customer_contact\``);
    }
  }
}
