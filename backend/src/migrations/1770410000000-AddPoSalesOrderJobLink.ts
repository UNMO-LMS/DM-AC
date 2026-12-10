import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Link Purchase Order to Sales Order and Job when PO is created from job shortage flow.
 */
export class AddPoSalesOrderJobLink1770410000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("purchase_orders");
    if (!table) return;

    const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
      const existing = table.findColumnByName(name);
      if (!existing) {
        await queryRunner.addColumn("purchase_orders", new TableColumn({ name, ...col } as TableColumn));
      }
    };

    await addIfMissing("sales_order_id", { type: "int", isNullable: true });
    await addIfMissing("sales_order_item_job_id", { type: "int", isNullable: true });
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("purchase_orders");
    if (!table) return;
    if (table.findColumnByName("sales_order_item_job_id")) {
      await queryRunner.dropColumn("purchase_orders", "sales_order_item_job_id");
    }
    if (table.findColumnByName("sales_order_id")) {
      await queryRunner.dropColumn("purchase_orders", "sales_order_id");
    }
  }
}
