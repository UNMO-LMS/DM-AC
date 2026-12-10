import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableColumn,
  TableForeignKey,
  TableIndex,
} from "typeorm";

/**
 * Work categories for automatic machine assignment (Sliding Head, etc.).
 * No seed data — table starts empty on deploy.
 */
export class CreateMachineWorkCategories1921000000000 implements MigrationInterface {
  name = "CreateMachineWorkCategories1921000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: "machine_work_categories",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment",
          },
          { name: "name", type: "varchar", length: "120", isUnique: true },
          { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          {
            name: "updated_at",
            type: "datetime",
            default: "CURRENT_TIMESTAMP",
            onUpdate: "CURRENT_TIMESTAMP",
          },
        ],
      }),
      true
    );

    await queryRunner.addColumn(
      "machines",
      new TableColumn({
        name: "work_category_id",
        type: "int",
        isNullable: true,
      })
    );

    await queryRunner.createForeignKey(
      "machines",
      new TableForeignKey({
        columnNames: ["work_category_id"],
        referencedTableName: "machine_work_categories",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      })
    );

    await queryRunner.addColumn(
      "routing",
      new TableColumn({
        name: "machine_work_category_id",
        type: "int",
        isNullable: true,
      })
    );

    await queryRunner.createForeignKey(
      "routing",
      new TableForeignKey({
        columnNames: ["machine_work_category_id"],
        referencedTableName: "machine_work_categories",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      })
    );

    await queryRunner.addColumn(
      "sales_order_item_jobs",
      new TableColumn({
        name: "machine_work_category_id",
        type: "int",
        isNullable: true,
      })
    );

    await queryRunner.createForeignKey(
      "sales_order_item_jobs",
      new TableForeignKey({
        columnNames: ["machine_work_category_id"],
        referencedTableName: "machine_work_categories",
        referencedColumnNames: ["id"],
        onDelete: "SET NULL",
      })
    );

    await queryRunner.createTable(
      new Table({
        name: "machine_category_assignment_log",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment",
          },
          { name: "job_id", type: "int" },
          { name: "operation_name", type: "varchar", length: "255", isNullable: true },
          { name: "operation_sequence", type: "int", isNullable: true },
          { name: "category_id", type: "int" },
          { name: "chosen_machine_id", type: "int" },
          { name: "reason", type: "varchar", length: "32" },
          { name: "pending_counts_json", type: "json", isNullable: true },
          { name: "assigned_by_user_id", type: "int", isNullable: true },
          { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
        ],
      }),
      true
    );

    await queryRunner.createForeignKey(
      "machine_category_assignment_log",
      new TableForeignKey({
        columnNames: ["job_id"],
        referencedTableName: "sales_order_item_jobs",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );
    await queryRunner.createForeignKey(
      "machine_category_assignment_log",
      new TableForeignKey({
        columnNames: ["category_id"],
        referencedTableName: "machine_work_categories",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );
    await queryRunner.createForeignKey(
      "machine_category_assignment_log",
      new TableForeignKey({
        columnNames: ["chosen_machine_id"],
        referencedTableName: "machines",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );

    await queryRunner.createIndex(
      "machine_category_assignment_log",
      new TableIndex({ name: "idx_mcal_job_id", columnNames: ["job_id"] })
    );

    const assignmentCostColumns: TableColumn[] = [
      new TableColumn({ name: "coded_hourly_rate", type: "decimal", precision: 12, scale: 2, isNullable: true }),
      new TableColumn({ name: "coded_setup_minutes", type: "int", isNullable: true }),
      new TableColumn({ name: "coded_runtime_minutes", type: "int", isNullable: true }),
      new TableColumn({ name: "coded_machine_cost", type: "decimal", precision: 12, scale: 2, isNullable: true }),
      new TableColumn({ name: "actual_hourly_rate", type: "decimal", precision: 12, scale: 2, isNullable: true }),
      new TableColumn({ name: "actual_machine_cost", type: "decimal", precision: 12, scale: 2, isNullable: true }),
    ];

    for (const col of assignmentCostColumns) {
      await queryRunner.addColumn("job_schedule_assignments", col);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const col of [
      "actual_machine_cost",
      "actual_hourly_rate",
      "coded_machine_cost",
      "coded_runtime_minutes",
      "coded_setup_minutes",
      "coded_hourly_rate",
    ]) {
      await queryRunner.dropColumn("job_schedule_assignments", col);
    }

    await queryRunner.dropTable("machine_category_assignment_log", true);

    const jobFk = (await queryRunner.getTable("sales_order_item_jobs"))?.foreignKeys.find((fk) =>
      fk.columnNames.includes("machine_work_category_id")
    );
    if (jobFk) await queryRunner.dropForeignKey("sales_order_item_jobs", jobFk);
    await queryRunner.dropColumn("sales_order_item_jobs", "machine_work_category_id");

    const routingFk = (await queryRunner.getTable("routing"))?.foreignKeys.find((fk) =>
      fk.columnNames.includes("machine_work_category_id")
    );
    if (routingFk) await queryRunner.dropForeignKey("routing", routingFk);
    await queryRunner.dropColumn("routing", "machine_work_category_id");

    const machineFk = (await queryRunner.getTable("machines"))?.foreignKeys.find((fk) =>
      fk.columnNames.includes("work_category_id")
    );
    if (machineFk) await queryRunner.dropForeignKey("machines", machineFk);
    await queryRunner.dropColumn("machines", "work_category_id");

    await queryRunner.dropTable("machine_work_categories", true);
  }
}
