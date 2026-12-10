import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class FixMissingGrnColumns1777558000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("goods_receipts");
    if (!table) return;

    // Check for lot_number
    if (!table.findColumnByName("lot_number")) {
      await queryRunner.addColumn(
        "goods_receipts",
        new TableColumn({
          name: "lot_number",
          type: "varchar",
          length: "80",
          isNullable: true,
        })
      );
    }

    // Check for other potentially missing columns that are in the entity
    const missingColumns = [
      { name: "total_received_qty", type: "int", default: 0 },
      { name: "total_accepted_qty", type: "int", default: 0 },
      { name: "total_rejected_qty", type: "int", default: 0 },
      { name: "status", type: "varchar", length: "40", default: "'Submitted'" },
    ];

    for (const col of missingColumns) {
      if (!table.findColumnByName(col.name)) {
        await queryRunner.addColumn(
          "goods_receipts",
          new TableColumn({
            name: col.name,
            type: col.type,
            length: (col as any).length,
            default: col.default,
            isNullable: false,
          })
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("goods_receipts");
    if (!table) return;

    if (table.findColumnByName("lot_number")) {
      await queryRunner.dropColumn("goods_receipts", "lot_number");
    }
    // We won't drop the others for safety.
  }
}
