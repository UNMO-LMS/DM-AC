import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddBlockFieldsToBom1910000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("bom");
    if (!table) return;

    if (!table.findColumnByName("cleanup_allowance")) {
      await queryRunner.addColumn(
        "bom",
        new TableColumn({
          name: "cleanup_allowance",
          type: "decimal",
          precision: 6,
          scale: 2,
          isNullable: true,
          default: "3.00",
        })
      );
    }

    if (!table.findColumnByName("block_mode")) {
      await queryRunner.addColumn(
        "bom",
        new TableColumn({
          name: "block_mode",
          type: "varchar",
          length: "20",
          isNullable: true,
          default: "'discrete'",
        })
      );
    }

    if (!table.findColumnByName("calculated_gross_height")) {
      await queryRunner.addColumn(
        "bom",
        new TableColumn({
          name: "calculated_gross_height",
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

    if (table.findColumnByName("calculated_gross_height")) {
      await queryRunner.dropColumn("bom", "calculated_gross_height");
    }
    if (table.findColumnByName("block_mode")) {
      await queryRunner.dropColumn("bom", "block_mode");
    }
    if (table.findColumnByName("cleanup_allowance")) {
      await queryRunner.dropColumn("bom", "cleanup_allowance");
    }
  }
}
