import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInventoryGroupToItems1903000000000 implements MigrationInterface {
  name = "AddInventoryGroupToItems1903000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (!table) return;
    if (!table.findColumnByName("inventory_group")) {
      await queryRunner.query(
        `ALTER TABLE \`items\` ADD \`inventory_group\` varchar(100) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (!table) return;
    if (table.findColumnByName("inventory_group")) {
      await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`inventory_group\``);
    }
  }
}
