import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInventoryV2ListedFlag1916000000000 implements MigrationInterface {
  name = "AddInventoryV2ListedFlag1916000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (!items) return;
    if (!items.findColumnByName("inventory_v2_listed")) {
      await queryRunner.query(
        "ALTER TABLE `items` ADD `inventory_v2_listed` tinyint(1) NOT NULL DEFAULT 0"
      );
    }
    await queryRunner.query(
      "UPDATE `items` SET `inventory_v2_listed` = 0 WHERE `inventory_v2_listed` IS NULL"
    ).catch(() => undefined);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (!items?.findColumnByName("inventory_v2_listed")) return;
    await queryRunner.query("ALTER TABLE `items` DROP COLUMN `inventory_v2_listed`");
  }
}
