import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddCalculatedGrossWidthToBom1910000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("bom");
    if (!table) return;

    if (!table.findColumnByName("calculated_gross_width")) {
      await queryRunner.addColumn(
        "bom",
        new TableColumn({
          name: "calculated_gross_width",
          type: "decimal",
          precision: 12,
          scale: 4,
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("bom");
    if (!table) return;

    if (table.findColumnByName("calculated_gross_width")) {
      await queryRunner.dropColumn("bom", "calculated_gross_width");
    }
  }
}
