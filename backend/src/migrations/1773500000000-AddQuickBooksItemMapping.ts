import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from "typeorm";

export class AddQuickBooksItemMapping1773500000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("items");
    if (table && !table.findColumnByName("quickbooks_item_id")) {
      await queryRunner.addColumn(
        "items",
        new TableColumn({
          name: "quickbooks_item_id",
          type: "varchar",
          length: "50",
          isNullable: true,
        })
      );
    }
    const t2 = await queryRunner.getTable("items");
    if (t2 && !t2.findColumnByName("quickbooks_item_sync_token")) {
      await queryRunner.addColumn(
        "items",
        new TableColumn({
          name: "quickbooks_item_sync_token",
          type: "varchar",
          length: "20",
          isNullable: true,
        })
      );
    }
    const t3 = await queryRunner.getTable("items");
    const hasIdx = t3?.indices.some((i) => i.name === "idx_qb_item");
    if (!hasIdx) {
      await queryRunner.createIndex(
        "items",
        new TableIndex({
          name: "idx_qb_item",
          columnNames: ["quickbooks_item_id"],
          isUnique: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.dropIndex("items", "idx_qb_item");
    } catch {
      /* ignore */
    }
    const t = await queryRunner.getTable("items");
    if (t?.findColumnByName("quickbooks_item_sync_token")) {
      await queryRunner.dropColumn("items", "quickbooks_item_sync_token");
    }
    if (t?.findColumnByName("quickbooks_item_id")) {
      await queryRunner.dropColumn("items", "quickbooks_item_id");
    }
  }
}
