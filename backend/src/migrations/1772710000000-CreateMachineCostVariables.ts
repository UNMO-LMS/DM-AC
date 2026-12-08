import { MigrationInterface, QueryRunner, Table, TableForeignKey } from "typeorm";

export class CreateMachineCostVariables1772710000000 implements MigrationInterface {
  name = "CreateMachineCostVariables1772710000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: "machine_cost_variables",
        columns: [
          { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
          { name: "machine_id", type: "int", isNullable: false },
          { name: "variable_name", type: "varchar", length: "100", isNullable: false },
          { name: "price", type: "decimal", precision: 12, scale: 2, default: 0 },
          { name: "notes", type: "text", isNullable: true },
          { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
        ],
      }),
      true
    );

    await queryRunner.createForeignKey(
      "machine_cost_variables",
      new TableForeignKey({
        columnNames: ["machine_id"],
        referencedTableName: "machines",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("machine_cost_variables");
    const fk = table?.foreignKeys.find((k) => k.columnNames.indexOf("machine_id") !== -1);
    if (fk) await queryRunner.dropForeignKey("machine_cost_variables", fk);
    await queryRunner.dropTable("machine_cost_variables");
  }
}
