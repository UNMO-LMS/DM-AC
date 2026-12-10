import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInventoryCategoryToItems1902000000000 implements MigrationInterface {
  name = "AddInventoryCategoryToItems1902000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (!table) return;
    if (!table.findColumnByName("inventory_category")) {
      await queryRunner.query(
        `ALTER TABLE \`items\` ADD \`inventory_category\` varchar(100) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (!table) return;
    if (table.findColumnByName("inventory_category")) {
      await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`inventory_category\``);
    }
  }
}
