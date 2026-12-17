import { MigrationInterface, QueryRunner, Table, TableIndex, TableUnique } from "typeorm";

export class CreateEmailEventDedupe1938000000000 implements MigrationInterface {
  name = "CreateEmailEventDedupe1938000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("email_event_dedupe"))) {
      await queryRunner.createTable(
        new Table({
          name: "email_event_dedupe",
          columns: [
            {
              name: "id",
              type: "bigint",
              isPrimary: true,
              isGenerated: true,
              generationStrategy: "increment",
            },
            { name: "type_key", type: "varchar", length: "64" },
            { name: "recipient_email", type: "varchar", length: "255" },
            { name: "fingerprint_hash", type: "varchar", length: "64" },
            { name: "window_bucket", type: "bigint" },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
          uniques: [
            new TableUnique({
              name: "UQ_email_event_dedupe_claim",
              columnNames: [
                "type_key",
                "recipient_email",
                "fingerprint_hash",
                "window_bucket",
              ],
            }),
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "email_event_dedupe",
        new TableIndex({
          name: "IDX_email_event_dedupe_created_at",
          columnNames: ["created_at"],
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("email_event_dedupe")) {
      await queryRunner.dropTable("email_event_dedupe", true);
    }
  }
}
