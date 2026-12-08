import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMaterialFormToItems1906000000000 implements MigrationInterface {
  name = "AddMaterialFormToItems1906000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (!table) return;
    if (!table.findColumnByName("material_form")) {
      await queryRunner.query(
        `ALTER TABLE \`items\` ADD \`material_form\` varchar(100) NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (!table) return;
    if (table.findColumnByName("material_form")) {
      await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`material_form\``);
    }
  }
}
