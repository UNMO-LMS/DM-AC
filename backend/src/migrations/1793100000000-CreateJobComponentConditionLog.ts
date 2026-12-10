import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateJobComponentConditionLog1793100000000 implements MigrationInterface {
  name = "CreateJobComponentConditionLog1793100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable("job_component_condition_logs");
    if (exists) return;

    await queryRunner.createTable(
      new Table({
        name: "job_component_condition_logs",
        columns: [
          { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
          { name: "job_id", type: "int" },
          { name: "item_id", type: "int" },
          { name: "condition_type", type: "varchar", length: "20" },
          { name: "quantity", type: "decimal", precision: 10, scale: 2 },
          { name: "notes", type: "text", isNullable: true },
          { name: "created_by_user_id", type: "int", isNullable: true },
          { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
        ],
      }),
      true
    );

    await queryRunner.createForeignKey(
      "job_component_condition_logs",
      new TableForeignKey({
        name: "FK_job_component_condition_logs_job_id",
        columnNames: ["job_id"],
        referencedTableName: "sales_order_item_jobs",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );

    await queryRunner.createForeignKey(
      "job_component_condition_logs",
      new TableForeignKey({
        name: "FK_job_component_condition_logs_item_id",
        columnNames: ["item_id"],
        referencedTableName: "items",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );

    await queryRunner.createIndex(
      "job_component_condition_logs",
      new TableIndex({
        name: "IDX_job_component_condition_logs_job_item",
        columnNames: ["job_id", "item_id"],
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("job_component_condition_logs", true);
  }
}
