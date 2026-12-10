import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds notes column to sales_order_items table if missing.
 */
export class AddSalesOrderItemNotes1822000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const soiTable = await queryRunner.getTable("sales_order_items");
    if (soiTable) {
      const existing = soiTable.findColumnByName("notes");
      if (!existing) {
        await queryRunner.addColumn(
          "sales_order_items",
          new TableColumn({ name: "notes", type: "text", isNullable: true })
        );
      }
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Omitted to prevent accidental data loss.
  }
}
