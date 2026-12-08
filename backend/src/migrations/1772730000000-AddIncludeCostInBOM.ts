import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds include_cost_in_bom for Tool/Other items.
 * When true, the component's price is included in BOM cost calculation.
 * Material items always include cost; Tool/Other use this flag.
 */
export class AddIncludeCostInBOM1772730000000 implements MigrationInterface {
  name = "AddIncludeCostInBOM1772730000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "bom",
      new TableColumn({
        name: "include_cost_in_bom",
        type: "boolean",
        default: true,
        isNullable: false,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("bom", "include_cost_in_bom");
  }
}
