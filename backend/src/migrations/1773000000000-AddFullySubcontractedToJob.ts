import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddFullySubcontractedToJob1773000000000 implements MigrationInterface {
  name = "AddFullySubcontractedToJob1773000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_item_jobs");
    if (!table) return;

    const hasFlag = table.findColumnByName("is_fully_subcontracted");
    if (!hasFlag) {
      await queryRunner.addColumn(
        "sales_order_item_jobs",
        new TableColumn({
          name: "is_fully_subcontracted",
          type: "tinyint",
          width: 1,
          default: 0,
          isNullable: false,
        })
      );
    }

    const hasDate = table.findColumnByName("fully_subcontracted_at");
    if (!hasDate) {
      await queryRunner.addColumn(
        "sales_order_item_jobs",
        new TableColumn({
          name: "fully_subcontracted_at",
          type: "datetime",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("sales_order_item_jobs");
    if (!table) return;

    if (table.findColumnByName("fully_subcontracted_at")) {
      await queryRunner.dropColumn("sales_order_item_jobs", "fully_subcontracted_at");
    }

    if (table.findColumnByName("is_fully_subcontracted")) {
      await queryRunner.dropColumn("sales_order_item_jobs", "is_fully_subcontracted");
    }
  }
}
