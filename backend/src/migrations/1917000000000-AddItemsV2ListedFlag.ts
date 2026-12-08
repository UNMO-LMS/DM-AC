import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddItemsV2ListedFlag1917000000000 implements MigrationInterface {
  name = "AddItemsV2ListedFlag1917000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (!items?.findColumnByName("items_v2_listed")) {
      await queryRunner.addColumn(
        "items",
        new TableColumn({
          name: "items_v2_listed",
          type: "tinyint",
          width: 1,
          default: 0,
          isNullable: false,
        })
      );
    }
    await queryRunner.query(
      "UPDATE `items` SET `items_v2_listed` = 0 WHERE `items_v2_listed` IS NULL"
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (!items?.findColumnByName("items_v2_listed")) return;
    await queryRunner.dropColumn("items", "items_v2_listed");
  }
}
