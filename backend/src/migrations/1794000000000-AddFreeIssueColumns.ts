import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFreeIssueColumns1794000000000 implements MigrationInterface {
  name = "AddFreeIssueColumns1794000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // quotation_items table
    const qiFreeExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue'`
    );
    if (!qiFreeExists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`quotation_items\` ADD COLUMN \`free_issue\` tinyint NOT NULL DEFAULT 0`
      );
    }

    const qiEtaExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue_eta'`
    );
    if (!qiEtaExists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`quotation_items\` ADD COLUMN \`free_issue_eta\` date NULL`
      );
    }

    // sales_order_items table
    const soiFreeExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'free_issue'`
    );
    if (!soiFreeExists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_items\` ADD COLUMN \`free_issue\` tinyint NOT NULL DEFAULT 0`
      );
    }

    const soiEtaExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'free_issue_eta'`
    );
    if (!soiEtaExists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_items\` ADD COLUMN \`free_issue_eta\` date NULL`
      );
    }

    const soiRecQtyExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'received_qty'`
    );
    if (!soiRecQtyExists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_items\` ADD COLUMN \`received_qty\` int NOT NULL DEFAULT 0`
      );
    }

    const soiGrnExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'grn_number'`
    );
    if (!soiGrnExists?.length) {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_items\` ADD COLUMN \`grn_number\` varchar(150) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // quotation_items table
    const qiFreeExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue'`
    );
    if (qiFreeExists?.length) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`free_issue\``);
    }

    const qiEtaExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue_eta'`
    );
    if (qiEtaExists?.length) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`free_issue_eta\``);
    }

    // sales_order_items table
    const soiFreeExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'free_issue'`
    );
    if (soiFreeExists?.length) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP COLUMN \`free_issue\``);
    }

    const soiEtaExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'free_issue_eta'`
    );
    if (soiEtaExists?.length) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP COLUMN \`free_issue_eta\``);
    }

    const soiRecQtyExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'received_qty'`
    );
    if (soiRecQtyExists?.length) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP COLUMN \`received_qty\``);
    }

    const soiGrnExists = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_order_items' AND COLUMN_NAME = 'grn_number'`
    );
    if (soiGrnExists?.length) {
      await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP COLUMN \`grn_number\``);
    }
  }
}
