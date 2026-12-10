import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInventoryV2GroupColumns1914000000000 implements MigrationInterface {
  name = "AddInventoryV2GroupColumns1914000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (!items) return;

    const addCol = async (name: string, ddl: string) => {
      if (!items.findColumnByName(name)) {
        await queryRunner.query(`ALTER TABLE \`items\` ADD ${ddl}`);
      }
    };

    await addCol("parent_item_id", "`parent_item_id` int NULL");
    await addCol("is_group", "`is_group` tinyint(1) NOT NULL DEFAULT 0");
    await addCol("size_label", "`size_label` varchar(191) NULL");
    await addCol("group_key", "`group_key` varchar(191) NULL");
    await addCol("size_key", "`size_key` varchar(191) NULL");

    const refreshed = await queryRunner.getTable("items");
    const fkName = "FK_items_parent_item_id";
    const hasFk = refreshed?.foreignKeys.some((fk) => fk.name === fkName);
    if (refreshed?.findColumnByName("parent_item_id") && !hasFk) {
      await queryRunner.query(
        `ALTER TABLE \`items\` ADD CONSTRAINT \`${fkName}\` FOREIGN KEY (\`parent_item_id\`) REFERENCES \`items\`(\`id\`) ON DELETE RESTRICT ON UPDATE CASCADE`
      );
    }

    const indexDefs: Array<{ name: string; cols: string }> = [
      { name: "IDX_items_parent_item_id", cols: "`parent_item_id`" },
      { name: "IDX_items_group_key", cols: "`group_key`" },
      { name: "IDX_items_size_key", cols: "`size_key`" },
    ];
    for (const { name, cols } of indexDefs) {
      const table = await queryRunner.getTable("items");
      const exists = table?.indices.some((idx) => idx.name === name);
      if (!exists) {
        await queryRunner.query(`CREATE INDEX \`${name}\` ON \`items\` (${cols})`);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (!items) return;

    const dropFk = items.foreignKeys.find((fk) => fk.name === "FK_items_parent_item_id");
    if (dropFk) {
      await queryRunner.query(`ALTER TABLE \`items\` DROP FOREIGN KEY \`FK_items_parent_item_id\``);
    }

    for (const name of ["IDX_items_size_key", "IDX_items_group_key", "IDX_items_parent_item_id"]) {
      const table = await queryRunner.getTable("items");
      if (table?.indices.some((idx) => idx.name === name)) {
        await queryRunner.query(`DROP INDEX \`${name}\` ON \`items\``);
      }
    }

    for (const name of ["size_key", "group_key", "size_label", "is_group", "parent_item_id"]) {
      const table = await queryRunner.getTable("items");
      if (table?.findColumnByName(name)) {
        await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`${name}\``);
      }
    }
  }
}
