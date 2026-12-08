import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateMachinistAbsencesTable1779100000000 implements MigrationInterface {
  name = "CreateMachinistAbsencesTable1779100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable("machinist_absences");
    if (exists) return;

    await queryRunner.createTable(
      new Table({
        name: "machinist_absences",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment",
          },
          { name: "machinist_id", type: "int" },
          { name: "machinist_name", type: "varchar", length: "255" },
          { name: "start_date", type: "date" },
          { name: "end_date", type: "date" },
          {
            name: "absence_type",
            type: "enum",
            enum: ["sick", "holiday", "personal", "other"],
            default: "'other'",
          },
          { name: "notes", type: "text", isNullable: true },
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
      "machinist_absences",
      new TableForeignKey({
        name: "FK_machinist_absences_machinist_id",
        columnNames: ["machinist_id"],
        referencedTableName: "users",
        referencedColumnNames: ["id"],
        onDelete: "CASCADE",
      })
    );

    await queryRunner.createIndex(
      "machinist_absences",
      new TableIndex({
        name: "IDX_machinist_absences_machinist_id",
        columnNames: ["machinist_id"],
      })
    );

    await queryRunner.createIndex(
      "machinist_absences",
      new TableIndex({
        name: "IDX_machinist_absences_date_range",
        columnNames: ["start_date", "end_date"],
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("machinist_absences");
    if (!table) return;

    const fk = table.foreignKeys.find((f) => f.columnNames.includes("machinist_id"));
    if (fk) await queryRunner.dropForeignKey("machinist_absences", fk);

    await queryRunner.dropTable("machinist_absences");
  }
}
