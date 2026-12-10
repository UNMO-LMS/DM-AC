import { MigrationInterface, QueryRunner, TableColumn, TableIndex } from "typeorm";

async function addColumnIfMissing(queryRunner: QueryRunner, table: string, column: TableColumn): Promise<void> {
  const t = await queryRunner.getTable(table);
  if (!t?.findColumnByName(column.name)) {
    await queryRunner.addColumn(table, column);
  }
}

export class AddQuickBooksPoSoSyncFields1773400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await addColumnIfMissing(
      queryRunner,
      "purchase_orders",
      new TableColumn({
        name: "quickbooks_realm_id",
        type: "varchar",
        length: "50",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "purchase_orders",
      new TableColumn({
        name: "quickbooks_po_id",
        type: "varchar",
        length: "50",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "purchase_orders",
      new TableColumn({
        name: "quickbooks_po_sync_token",
        type: "varchar",
        length: "32",
        isNullable: true,
      })
    );

    const poTable = await queryRunner.getTable("purchase_orders");
    const hasPoUq = poTable?.indices.some((i) => i.name === "UQ_po_quickbooks_realm_po");
    if (!hasPoUq) {
      await queryRunner.createIndex(
        "purchase_orders",
        new TableIndex({
          name: "UQ_po_quickbooks_realm_po",
          columnNames: ["quickbooks_realm_id", "quickbooks_po_id"],
          isUnique: true,
        })
      );
    }

    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_realm_id",
        type: "varchar",
        length: "50",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_sales_order_id",
        type: "varchar",
        length: "50",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_so_sync_token",
        type: "varchar",
        length: "32",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_total_amt",
        type: "decimal",
        precision: 14,
        scale: 2,
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_balance",
        type: "decimal",
        precision: 14,
        scale: 2,
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_remote_updated_at",
        type: "datetime",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_invoice_id",
        type: "varchar",
        length: "50",
        isNullable: true,
      })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({
        name: "quickbooks_invoice_doc_number",
        type: "varchar",
        length: "100",
        isNullable: true,
      })
    );

    const soTable = await queryRunner.getTable("sales_orders");
    const hasSoUq = soTable?.indices.some((i) => i.name === "UQ_so_quickbooks_realm_so");
    if (!hasSoUq) {
      await queryRunner.createIndex(
        "sales_orders",
        new TableIndex({
          name: "UQ_so_quickbooks_realm_so",
          columnNames: ["quickbooks_realm_id", "quickbooks_sales_order_id"],
          isUnique: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const dropIdxIfExists = async (table: string, name: string) => {
      try {
        await queryRunner.dropIndex(table, name);
      } catch {
        /* ignore */
      }
    };
    await dropIdxIfExists("purchase_orders", "UQ_po_quickbooks_realm_po");
    for (const col of ["quickbooks_po_sync_token", "quickbooks_po_id", "quickbooks_realm_id"]) {
      const t = await queryRunner.getTable("purchase_orders");
      if (t?.findColumnByName(col)) {
        await queryRunner.dropColumn("purchase_orders", col);
      }
    }

    await dropIdxIfExists("sales_orders", "UQ_so_quickbooks_realm_so");
    for (const col of [
      "quickbooks_invoice_doc_number",
      "quickbooks_invoice_id",
      "quickbooks_remote_updated_at",
      "quickbooks_balance",
      "quickbooks_total_amt",
      "quickbooks_so_sync_token",
      "quickbooks_sales_order_id",
      "quickbooks_realm_id",
    ]) {
      const t = await queryRunner.getTable("sales_orders");
      if (t?.findColumnByName(col)) {
        await queryRunner.dropColumn("sales_orders", col);
      }
    }
  }
}
