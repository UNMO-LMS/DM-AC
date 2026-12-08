import { MigrationInterface, QueryRunner } from "typeorm";

export class AddConsumablesReorderableToItems1905000000000 implements MigrationInterface {
  name = "AddConsumablesReorderableToItems1905000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (items && !items.findColumnByName("consumables_reorderable")) {
      await queryRunner.query(
        `ALTER TABLE \`items\` ADD \`consumables_reorderable\` tinyint NOT NULL DEFAULT 0`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (items?.findColumnByName("consumables_reorderable")) {
      await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`consumables_reorderable\``);
    }
  }
}
