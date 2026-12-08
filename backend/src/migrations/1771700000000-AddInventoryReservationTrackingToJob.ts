import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Add inventory reservation/shipping timestamps for finished goods control.
 */
export class AddInventoryReservationTrackingToJob1771700000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_item_jobs");
    if (table && !table.findColumnByName("inventory_reserved_at")) {
      await queryRunner.query(
        "ALTER TABLE `sales_order_item_jobs` ADD `inventory_reserved_at` datetime NULL"
      );
    }
    if (table && !table.findColumnByName("inventory_shipped_at")) {
      await queryRunner.query(
        "ALTER TABLE `sales_order_item_jobs` ADD `inventory_shipped_at` datetime NULL"
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_item_jobs");
    if (table && table.findColumnByName("inventory_reserved_at")) {
      await queryRunner.query(
        "ALTER TABLE `sales_order_item_jobs` DROP COLUMN `inventory_reserved_at`"
      );
    }
    if (table && table.findColumnByName("inventory_shipped_at")) {
      await queryRunner.query(
        "ALTER TABLE `sales_order_item_jobs` DROP COLUMN `inventory_shipped_at`"
      );
    }
  }
}
