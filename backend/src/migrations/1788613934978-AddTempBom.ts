import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddTempBom1788613934978 implements MigrationInterface {
  name = "AddTempBom1788613934978";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "quotation_items",
      new TableColumn({
        name: "temp_bom",
        type: "json",
        isNullable: true,
      })
    );

    await queryRunner.addColumn(
      "sales_order_items",
      new TableColumn({
        name: "temp_bom",
        type: "json",
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("sales_order_items", "temp_bom");
    await queryRunner.dropColumn("quotation_items", "temp_bom");
  }
}