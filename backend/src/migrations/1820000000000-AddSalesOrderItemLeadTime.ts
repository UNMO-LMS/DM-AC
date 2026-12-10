import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds lead_time column to sales_order_items table if missing.
 */
export class AddSalesOrderItemLeadTime1820000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const soiTable = await queryRunner.getTable("sales_order_items");
    if (soiTable) {
      const existing = soiTable.findColumnByName("lead_time");
      if (!existing) {
        await queryRunner.addColumn("sales_order_items", new TableColumn({ name: "lead_time", type: "varchar", length: "100", isNullable: true }));
      }
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Omitted to prevent accidental data loss.
  }
}
