import { MigrationInterface, QueryRunner } from "typeorm";

export class AddToolingFieldsToItemsAndBom1904000000000 implements MigrationInterface {
  name = "AddToolingFieldsToItemsAndBom1904000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (items) {
      const addItemCol = async (name: string, ddl: string) => {
        if (!items.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`items\` ADD ${ddl}`);
        }
      };
      await addItemCol("tool_id", "`tool_id` varchar(100) NULL");
      await addItemCol("tooling_subtype", "`tooling_subtype` varchar(100) NULL");
      await addItemCol("tooling_diameter", "`tooling_diameter` decimal(12,4) NULL");
      await addItemCol("tooling_length", "`tooling_length` decimal(12,4) NULL");
      await addItemCol("tooling_radius", "`tooling_radius` decimal(12,4) NULL");
      await addItemCol("tooling_regrindable", "`tooling_regrindable` tinyint NOT NULL DEFAULT 0");
      await addItemCol("tooling_min_regrind_count", "`tooling_min_regrind_count` int NULL");
    }

    const bom = await queryRunner.getTable("bom");
    if (bom) {
      const addBomCol = async (name: string, ddl: string) => {
        if (!bom.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`bom\` ADD ${ddl}`);
        }
      };
      // BOM-line overrides (do not mutate Item master values).
      await addBomCol("tool_diameter", "`tool_diameter` decimal(12,4) NULL");
      await addBomCol("tool_length", "`tool_length` decimal(12,4) NULL");
      await addBomCol("tool_radius", "`tool_radius` decimal(12,4) NULL");
      await addBomCol("tool_min_regrind_count", "`tool_min_regrind_count` int NULL");
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (items) {
      for (const name of [
        "tool_id",
        "tooling_subtype",
        "tooling_diameter",
        "tooling_length",
        "tooling_radius",
        "tooling_regrindable",
        "tooling_min_regrind_count",
      ]) {
        if (items.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`${name}\``);
        }
      }
    }

    const bom = await queryRunner.getTable("bom");
    if (bom) {
      for (const name of ["tool_diameter", "tool_length", "tool_radius", "tool_min_regrind_count"]) {
        if (bom.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`bom\` DROP COLUMN \`${name}\``);
        }
      }
    }
  }
}
