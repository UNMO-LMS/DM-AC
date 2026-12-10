import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDiscountToQuoteSoAndPo1805000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Quotations — new discount fields
    await queryRunner.query(`
      ALTER TABLE quotations
        ADD COLUMN discount DECIMAL(10, 2) NOT NULL DEFAULT 0,
        ADD COLUMN discount_type VARCHAR(20) NOT NULL DEFAULT 'amount',
        ADD COLUMN discount_value DECIMAL(10, 2) NOT NULL DEFAULT 0
    `);

    // Sales orders — new discount fields
    await queryRunner.query(`
      ALTER TABLE sales_orders
        ADD COLUMN discount DECIMAL(10, 2) NOT NULL DEFAULT 0,
        ADD COLUMN discount_type VARCHAR(20) NOT NULL DEFAULT 'amount',
        ADD COLUMN discount_value DECIMAL(10, 2) NOT NULL DEFAULT 0
    `);

    // Purchase orders — already have discount (GBP); add type + user-entered value
    await queryRunner.query(`
      ALTER TABLE purchase_orders
        ADD COLUMN discount_type VARCHAR(20) NOT NULL DEFAULT 'amount',
        ADD COLUMN discount_value DECIMAL(10, 2) NOT NULL DEFAULT 0
    `);

    // Backfill PO discount_value from existing discount amounts
    await queryRunner.query(`
      UPDATE purchase_orders
      SET discount_value = COALESCE(discount, 0)
      WHERE COALESCE(discount, 0) > 0
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE quotations
        DROP COLUMN discount,
        DROP COLUMN discount_type,
        DROP COLUMN discount_value
    `);
    await queryRunner.query(`
      ALTER TABLE sales_orders
        DROP COLUMN discount,
        DROP COLUMN discount_type,
        DROP COLUMN discount_value
    `);
    await queryRunner.query(`
      ALTER TABLE purchase_orders
        DROP COLUMN discount_type,
        DROP COLUMN discount_value
    `);
  }
}
