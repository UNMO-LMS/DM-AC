import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from "typeorm";

export class AddQuotationItemIdToSalesOrderItem1776100000000 implements MigrationInterface {
  name = "AddQuotationItemIdToSalesOrderItem1776100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_items");
    if (!table) return;

    if (!table.findColumnByName("quotation_item_id")) {
      await queryRunner.addColumn(
        "sales_order_items",
        new TableColumn({
          name: "quotation_item_id",
          type: "int",
          isNullable: true,
        })
      );
    }

    const fkName = "FK_sales_order_items_quotation_item";
    const tableWithFk = await queryRunner.getTable("sales_order_items");
    const hasFk = tableWithFk?.foreignKeys.some((fk) => fk.name === fkName);
    if (!hasFk && tableWithFk?.findColumnByName("quotation_item_id")) {
      await queryRunner.createForeignKey(
        "sales_order_items",
        new TableForeignKey({
          name: fkName,
          columnNames: ["quotation_item_id"],
          referencedTableName: "quotation_items",
          referencedColumnNames: ["id"],
          onDelete: "SET NULL",
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_items");
    if (!table) return;

    const fk = table.foreignKeys.find((f) => f.columnNames.includes("quotation_item_id"));
    if (fk) {
      await queryRunner.dropForeignKey("sales_order_items", fk);
    }

    if (table.findColumnByName("quotation_item_id")) {
      await queryRunner.dropColumn("sales_order_items", "quotation_item_id");
    }
  }
}
