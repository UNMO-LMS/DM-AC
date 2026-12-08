import { MigrationInterface, QueryRunner } from "typeorm";

export class AddShipmentInvoiceNumberBase1837000000000 implements MigrationInterface {
  name = "AddShipmentInvoiceNumberBase1837000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sales_orders' AND COLUMN_NAME = 'shipment_invoice_number_base'`
    );
    if (!Array.isArray(rows) || rows.length === 0) {
      await queryRunner.query(
        `ALTER TABLE \`sales_orders\` ADD \`shipment_invoice_number_base\` varchar(100) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner
      .query(`ALTER TABLE \`sales_orders\` DROP COLUMN \`shipment_invoice_number_base\``)
      .catch(() => {});
  }
}
