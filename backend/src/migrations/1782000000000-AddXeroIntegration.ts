import { MigrationInterface, QueryRunner, Table, TableColumn, TableIndex } from "typeorm";

async function addColumnIfMissing(queryRunner: QueryRunner, table: string, column: TableColumn): Promise<void> {
  const t = await queryRunner.getTable(table);
  if (!t?.findColumnByName(column.name)) {
    await queryRunner.addColumn(table, column);
  }
}

export class AddXeroIntegration1782000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasTable = await queryRunner.hasTable("xero_connections");
    if (!hasTable) {
      await queryRunner.createTable(
        new Table({
          name: "xero_connections",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "tenant_id", type: "varchar", length: "255", isUnique: true },
            { name: "tenant_name", type: "varchar", length: "255", isNullable: true },
            { name: "refresh_token", type: "text" },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
    }

    await addColumnIfMissing(
      queryRunner,
      "purchase_orders",
      new TableColumn({ name: "xero_tenant_id", type: "varchar", length: "255", isNullable: true })
    );
    await addColumnIfMissing(
      queryRunner,
      "purchase_orders",
      new TableColumn({ name: "xero_po_id", type: "varchar", length: "255", isNullable: true })
    );
    await addColumnIfMissing(
      queryRunner,
      "purchase_orders",
      new TableColumn({ name: "xero_po_number", type: "varchar", length: "255", isNullable: true })
    );

    const poTable = await queryRunner.getTable("purchase_orders");
    if (!poTable?.indices.some((i) => i.name === "UQ_po_xero_tenant_po")) {
      await queryRunner.createIndex(
        "purchase_orders",
        new TableIndex({
          name: "UQ_po_xero_tenant_po",
          columnNames: ["xero_tenant_id", "xero_po_id"],
          isUnique: true,
        })
      );
    }

    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({ name: "xero_tenant_id", type: "varchar", length: "255", isNullable: true })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({ name: "xero_invoice_id", type: "varchar", length: "255", isNullable: true })
    );
    await addColumnIfMissing(
      queryRunner,
      "sales_orders",
      new TableColumn({ name: "xero_invoice_number", type: "varchar", length: "255", isNullable: true })
    );

    const soTable = await queryRunner.getTable("sales_orders");
    if (!soTable?.indices.some((i) => i.name === "UQ_so_xero_tenant_invoice")) {
      await queryRunner.createIndex(
        "sales_orders",
        new TableIndex({
          name: "UQ_so_xero_tenant_invoice",
          columnNames: ["xero_tenant_id", "xero_invoice_id"],
          isUnique: true,
        })
      );
    }

    await addColumnIfMissing(
      queryRunner,
      "items",
      new TableColumn({ name: "xero_item_id", type: "varchar", length: "255", isNullable: true })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const dropIdxIfExists = async (table: string, name: string) => {
      try {
        await queryRunner.dropIndex(table, name);
      } catch {
        /* ignore */
      }
    };

    await dropIdxIfExists("purchase_orders", "UQ_po_xero_tenant_po");
    for (const col of ["xero_po_number", "xero_po_id", "xero_tenant_id"]) {
      const t = await queryRunner.getTable("purchase_orders");
      if (t?.findColumnByName(col)) await queryRunner.dropColumn("purchase_orders", col);
    }

    await dropIdxIfExists("sales_orders", "UQ_so_xero_tenant_invoice");
    for (const col of ["xero_invoice_number", "xero_invoice_id", "xero_tenant_id"]) {
      const t = await queryRunner.getTable("sales_orders");
      if (t?.findColumnByName(col)) await queryRunner.dropColumn("sales_orders", col);
    }

    const itemTable = await queryRunner.getTable("items");
    if (itemTable?.findColumnByName("xero_item_id")) {
      await queryRunner.dropColumn("items", "xero_item_id");
    }

    if (await queryRunner.hasTable("xero_connections")) {
      await queryRunner.dropTable("xero_connections");
    }
  }
}
