import { MigrationInterface, QueryRunner, Table } from "typeorm";

export class CreateVisitorLogbookEntriesTable1779200000000 implements MigrationInterface {
  name = "CreateVisitorLogbookEntriesTable1779200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable("visitor_logbook_entries");
    if (exists) return;

    await queryRunner.createTable(
      new Table({
        name: "visitor_logbook_entries",
        columns: [
          {
            name: "id",
            type: "int",
            isPrimary: true,
            isGenerated: true,
            generationStrategy: "increment",
          },
          { name: "visitor_name", type: "varchar", length: "150" },
          { name: "company", type: "varchar", length: "200", isNullable: true },
          { name: "reason_for_visit", type: "text", isNullable: true },
          { name: "time_in", type: "datetime" },
          { name: "time_out", type: "datetime", isNullable: true },
          { name: "meeting_with", type: "varchar", length: "150", isNullable: true },
          { name: "signature_data", type: "longtext", isNullable: true },
          { name: "visit_date", type: "date" },
          {
            name: "created_at",
            type: "datetime",
            default: "CURRENT_TIMESTAMP",
          },
        ],
      }),
      true
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable("visitor_logbook_entries", true);
  }
}
