import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddSheetPlateFieldsToBom1909000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const columnsToAdd = [
      { name: "part_length", type: "decimal", precision: 12, scale: 4, isNullable: true },
      { name: "part_width", type: "decimal", precision: 12, scale: 4, isNullable: true },
      { name: "part_spacing", type: "decimal", precision: 12, scale: 4, isNullable: true, default: "5.0" },
      { name: "border_margin", type: "decimal", precision: 12, scale: 4, isNullable: true, default: "10.0" },
      { name: "calculated_gross_area", type: "decimal", precision: 14, scale: 4, isNullable: true },
      { name: "calculated_nesting_yield", type: "int", isNullable: true },
    ];

    for (const col of columnsToAdd) {
      const exists = await queryRunner.hasColumn("bom", col.name);
      if (!exists) {
        await queryRunner.addColumn(
          "bom",
          new TableColumn({
            name: col.name,
            type: col.type,
            precision: col.precision,
            scale: col.scale,
            isNullable: col.isNullable,
            default: col.default,
          })
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const colNames = [
      "calculated_nesting_yield",
      "calculated_gross_area",
      "border_margin",
      "part_spacing",
      "part_width",
      "part_length",
    ];

    for (const name of colNames) {
      const exists = await queryRunner.hasColumn("bom", name);
      if (exists) {
        await queryRunner.dropColumn("bom", name);
      }
    }
  }
}
