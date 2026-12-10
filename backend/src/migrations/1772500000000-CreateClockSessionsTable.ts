import { MigrationInterface, QueryRunner, Table, TableForeignKey } from "typeorm";

export class CreateClockSessionsTable1772500000000 implements MigrationInterface {
  name = "CreateClockSessionsTable1772500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: "clock_sessions",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment",
          },
          { name: "user_id", type: "int" },
          { name: "clock_in_at", type: "datetime" },
          { name: "clock_out_at", type: "datetime", isNullable: true },
          {
            name: "created_at",
            type: "datetime",
            default: "CURRENT_TIMESTAMP",
          },
        ],
      }),
      true
    );

    await queryRunner.createForeignKey(
      "clock_sessions",
      new TableForeignKey({
        name: "FK_clock_sessions_user_id",
        columnNames: ["user_id"],
        referencedColumnNames: ["id"],
        referencedTableName: "users",
        onDelete: "CASCADE",
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey("clock_sessions", "FK_clock_sessions_user_id");
    await queryRunner.dropTable("clock_sessions");
  }
}
