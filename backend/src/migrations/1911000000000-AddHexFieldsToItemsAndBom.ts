import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddHexFieldsToItemsAndBom1911000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const itemsTable = await queryRunner.getTable("items");
    if (itemsTable && !itemsTable.findColumnByName("section_profile")) {
      await queryRunner.addColumn(
        "items",
        new TableColumn({
          name: "section_profile",
          type: "decimal",
          precision: 12,
          scale: 4,
          isNullable: true,
        })
      );
    }

    const bomTable = await queryRunner.getTable("bom");
    if (bomTable && !bomTable.findColumnByName("section_profile")) {
      await queryRunner.addColumn(
        "bom",
        new TableColumn({
          name: "section_profile",
          type: "decimal",
          precision: 12,
          scale: 4,
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const bomTable = await queryRunner.getTable("bom");
    if (bomTable && bomTable.findColumnByName("section_profile")) {
      await queryRunner.dropColumn("bom", "section_profile");
    }

    const itemsTable = await queryRunner.getTable("items");
    if (itemsTable && itemsTable.findColumnByName("section_profile")) {
      await queryRunner.dropColumn("items", "section_profile");
    }
  }
}
