import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddPurchaseOrderVendorPhone1938000000000 implements MigrationInterface {
  name = "AddPurchaseOrderVendorPhone1938000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("purchase_orders");
    if (!table) return;
    if (!table.findColumnByName("vendor_phone")) {
      await queryRunner.addColumn(
        "purchase_orders",
        new TableColumn({
          name: "vendor_phone",
          type: "varchar",
          length: "50",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("purchase_orders");
    if (!table) return;
    if (table.findColumnByName("vendor_phone")) {
      await queryRunner.dropColumn("purchase_orders", "vendor_phone");
    }
  }
}
