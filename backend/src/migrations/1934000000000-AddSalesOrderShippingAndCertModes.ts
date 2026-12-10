import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSalesOrderShippingAndCertModes1934000000000
  implements MigrationInterface
{
  name = "AddSalesOrderShippingAndCertModes1934000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasShippingMode = await queryRunner.hasColumn(
      "sales_orders",
      "shipping_cost_mode"
    );
    if (!hasShippingMode) {
      await queryRunner.query(`
        ALTER TABLE \`sales_orders\`
        ADD \`shipping_cost_mode\` varchar(20) NOT NULL DEFAULT 'per_shipment'
      `);
    }

    const hasCertMode = await queryRunner.hasColumn(
      "sales_orders",
      "certifications_charge_mode"
    );
    if (!hasCertMode) {
      await queryRunner.query(`
        ALTER TABLE \`sales_orders\`
        ADD \`certifications_charge_mode\` varchar(20) NOT NULL DEFAULT 'overall'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasShippingMode = await queryRunner.hasColumn(
      "sales_orders",
      "shipping_cost_mode"
    );
    if (hasShippingMode) {
      await queryRunner.query(
        `ALTER TABLE \`sales_orders\` DROP COLUMN \`shipping_cost_mode\``
      );
    }

    const hasCertMode = await queryRunner.hasColumn(
      "sales_orders",
      "certifications_charge_mode"
    );
    if (hasCertMode) {
      await queryRunner.query(
        `ALTER TABLE \`sales_orders\` DROP COLUMN \`certifications_charge_mode\``
      );
    }
  }
}
