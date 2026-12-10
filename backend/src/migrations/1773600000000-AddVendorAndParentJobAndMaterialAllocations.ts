import { MigrationInterface, QueryRunner, Table, TableColumn, TableForeignKey } from "typeorm";

export class AddVendorAndParentJobAndMaterialAllocations1773600000000 implements MigrationInterface {
  name = "AddVendorAndParentJobAndMaterialAllocations1773600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const jobsTable = await queryRunner.getTable("sales_order_item_jobs");

    // ─── 1. Add vendor_id to sales_order_item_jobs ───────────────────────────
    if (jobsTable && !jobsTable.findColumnByName("vendor_id")) {
      await queryRunner.addColumn(
        "sales_order_item_jobs",
        new TableColumn({
          name: "vendor_id",
          type: "int",
          isNullable: true,
        })
      );

      await queryRunner.createForeignKey(
        "sales_order_item_jobs",
        new TableForeignKey({
          name: "FK_jobs_vendor_id",
          columnNames: ["vendor_id"],
          referencedTableName: "vendors",
          referencedColumnNames: ["id"],
          onDelete: "SET NULL",
        })
      );
    }

    // ─── 2. Add parent_job_id to sales_order_item_jobs (sub-jobs / operations) ─
    if (jobsTable && !jobsTable.findColumnByName("parent_job_id")) {
      await queryRunner.addColumn(
        "sales_order_item_jobs",
        new TableColumn({
          name: "parent_job_id",
          type: "int",
          isNullable: true,
        })
      );

      await queryRunner.createForeignKey(
        "sales_order_item_jobs",
        new TableForeignKey({
          name: "FK_jobs_parent_job_id",
          columnNames: ["parent_job_id"],
          referencedTableName: "sales_order_item_jobs",
          referencedColumnNames: ["id"],
          onDelete: "CASCADE",
        })
      );
    }

    // ─── 3. Create job_material_allocations table ─────────────────────────────
    const allocationsTableExists = await queryRunner.getTable("job_material_allocations");
    if (!allocationsTableExists) {
      await queryRunner.createTable(
        new Table({
          name: "job_material_allocations",
          columns: [
            {
              name: "id",
              type: "int",
              isPrimary: true,
              isGenerated: true,
              generationStrategy: "increment",
            },
            {
              name: "job_id",
              type: "int",
              isNullable: false,
            },
            {
              name: "item_id",
              type: "int",
              isNullable: false,
            },
            {
              name: "grn_item_id",
              type: "int",
              isNullable: false,
            },
            {
              name: "quantity_allocated",
              type: "decimal",
              precision: 10,
              scale: 2,
              isNullable: false,
            },
            {
              name: "created_at",
              type: "datetime",
              default: "CURRENT_TIMESTAMP",
            },
            {
              name: "updated_at",
              type: "datetime",
              default: "CURRENT_TIMESTAMP",
              onUpdate: "CURRENT_TIMESTAMP",
            },
          ],
          foreignKeys: [
            {
              name: "FK_jma_job_id",
              columnNames: ["job_id"],
              referencedTableName: "sales_order_item_jobs",
              referencedColumnNames: ["id"],
              onDelete: "CASCADE",
            },
            {
              name: "FK_jma_item_id",
              columnNames: ["item_id"],
              referencedTableName: "items",
              referencedColumnNames: ["id"],
              onDelete: "CASCADE",
            },
            {
              name: "FK_jma_grn_item_id",
              columnNames: ["grn_item_id"],
              referencedTableName: "goods_receipt_items",
              referencedColumnNames: ["id"],
              onDelete: "CASCADE",
            },
          ],
        }),
        true // ifNotExists
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ─── 3. Drop job_material_allocations table ───────────────────────────────
    const allocationsTableExists = await queryRunner.getTable("job_material_allocations");
    if (allocationsTableExists) {
      await queryRunner.dropTable("job_material_allocations", true);
    }

    const jobsTable = await queryRunner.getTable("sales_order_item_jobs");

    // ─── 2. Drop parent_job_id ────────────────────────────────────────────────
    if (jobsTable && jobsTable.findColumnByName("parent_job_id")) {
      const fk = jobsTable.foreignKeys.find(f => f.columnNames.includes("parent_job_id"));
      if (fk) await queryRunner.dropForeignKey("sales_order_item_jobs", fk);
      await queryRunner.dropColumn("sales_order_item_jobs", "parent_job_id");
    }

    // ─── 1. Drop vendor_id ────────────────────────────────────────────────────
    if (jobsTable && jobsTable.findColumnByName("vendor_id")) {
      const fk = jobsTable.foreignKeys.find(f => f.columnNames.includes("vendor_id"));
      if (fk) await queryRunner.dropForeignKey("sales_order_item_jobs", fk);
      await queryRunner.dropColumn("sales_order_item_jobs", "vendor_id");
    }
  }
}
