import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds unit_price to BOM for user override.
 * When set, uses this price; when null, uses item/vendor price.
 */
export class AddUnitPriceToBOM1772740000000 implements MigrationInterface {
  name = "AddUnitPriceToBOM1772740000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "bom",
      new TableColumn({
        name: "unit_price",
        type: "decimal",
        precision: 12,
        scale: 2,
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("bom", "unit_price");
  }
}
