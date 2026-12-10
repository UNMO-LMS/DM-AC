import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Add inventory_posted_at to track when production was posted to inventory.
 * Prevents duplicate stock when job status is toggled Completed/Active/Completed.
 */
export class AddInventoryPostedAtToJob1771630000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_item_jobs");
    if (table && !table.findColumnByName("inventory_posted_at")) {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_item_jobs\` ADD \`inventory_posted_at\` datetime NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_item_jobs");
    if (table && table.findColumnByName("inventory_posted_at")) {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_item_jobs\` DROP COLUMN \`inventory_posted_at\``
      );
    }
  }
}
