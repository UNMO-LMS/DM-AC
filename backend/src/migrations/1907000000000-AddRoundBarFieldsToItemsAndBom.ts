import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRoundBarFieldsToItemsAndBom1907000000000 implements MigrationInterface {
  name = "AddRoundBarFieldsToItemsAndBom1907000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (items) {
      const addItemCol = async (name: string, ddl: string) => {
        if (!items.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`items\` ADD ${ddl}`);
        }
      };
      await addItemCol("outer_diameter", "`outer_diameter` decimal(12,4) NULL");
      await addItemCol("stock_length", "`stock_length` decimal(12,4) NULL");
      await addItemCol("material_grade", "`material_grade` varchar(100) NULL");
      await addItemCol("material_density", "`material_density` decimal(10,4) NULL");
    }

    const bom = await queryRunner.getTable("bom");
    if (bom) {
      const addBomCol = async (name: string, ddl: string) => {
        if (!bom.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`bom\` ADD ${ddl}`);
        }
      };
      await addBomCol("cut_length", "`cut_length` decimal(12,4) NULL");
      await addBomCol("kerf_allowance", "`kerf_allowance` decimal(12,4) NULL DEFAULT 3.0000");
      await addBomCol("facing_allowance", "`facing_allowance` decimal(12,4) NULL DEFAULT 2.0000");
      await addBomCol("bar_outer_diameter", "`bar_outer_diameter` decimal(12,4) NULL");
      await addBomCol("calculated_gross_length", "`calculated_gross_length` decimal(12,4) NULL");
      await addBomCol("calculated_weight_kg", "`calculated_weight_kg` decimal(12,4) NULL");
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const items = await queryRunner.getTable("items");
    if (items) {
      for (const name of ["outer_diameter", "stock_length", "material_grade", "material_density"]) {
        if (items.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`${name}\``);
        }
      }
    }

    const bom = await queryRunner.getTable("bom");
    if (bom) {
      for (const name of [
        "cut_length",
        "kerf_allowance",
        "facing_allowance",
        "bar_outer_diameter",
        "calculated_gross_length",
        "calculated_weight_kg",
      ]) {
        if (bom.findColumnByName(name)) {
          await queryRunner.query(`ALTER TABLE \`bom\` DROP COLUMN \`${name}\``);
        }
      }
    }
  }
}
