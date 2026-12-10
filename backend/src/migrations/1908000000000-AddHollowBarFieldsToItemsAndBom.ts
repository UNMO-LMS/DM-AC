import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddHollowBarFieldsToItemsAndBom1908000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasItemsInnerDiameter = await queryRunner.hasColumn("items", "inner_diameter");
    if (!hasItemsInnerDiameter) {
      await queryRunner.addColumn(
        "items",
        new TableColumn({
          name: "inner_diameter",
          type: "decimal",
          precision: 10,
          scale: 4,
          isNullable: true,
        })
      );
    }

    const hasBomBarInnerDiameter = await queryRunner.hasColumn("bom", "bar_inner_diameter");
    if (!hasBomBarInnerDiameter) {
      await queryRunner.addColumn(
        "bom",
        new TableColumn({
          name: "bar_inner_diameter",
          type: "decimal",
          precision: 10,
          scale: 4,
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasBomBarInnerDiameter = await queryRunner.hasColumn("bom", "bar_inner_diameter");
    if (hasBomBarInnerDiameter) {
      await queryRunner.dropColumn("bom", "bar_inner_diameter");
    }

    const hasItemsInnerDiameter = await queryRunner.hasColumn("items", "inner_diameter");
    if (hasItemsInnerDiameter) {
      await queryRunner.dropColumn("items", "inner_diameter");
    }
  }
}
