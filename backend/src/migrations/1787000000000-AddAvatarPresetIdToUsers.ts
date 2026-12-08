import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddAvatarPresetIdToUsers1787000000000 implements MigrationInterface {
  name = "AddAvatarPresetIdToUsers1787000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("users");
    if (!table) return;
    const existing = table.findColumnByName("avatar_preset_id");
    if (existing) return;

    await queryRunner.addColumn(
      "users",
      new TableColumn({
        name: "avatar_preset_id",
        type: "varchar",
        length: "64",
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("users");
    if (!table) return;
    const existing = table.findColumnByName("avatar_preset_id");
    if (!existing) return;
    await queryRunner.dropColumn("users", "avatar_preset_id");
  }
}

