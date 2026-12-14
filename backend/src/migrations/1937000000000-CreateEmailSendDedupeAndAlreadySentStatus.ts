import { MigrationInterface, QueryRunner, Table, TableIndex, TableUnique } from "typeorm";

export class CreateEmailSendDedupeAndAlreadySentStatus1937000000000 implements MigrationInterface {
  name = "CreateEmailSendDedupeAndAlreadySentStatus1937000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Extend email_log.status with already_sent (MySQL enum alter).
    try {
      await queryRunner.query(
        `ALTER TABLE \`email_log\` MODIFY COLUMN \`status\` ENUM('sent', 'skipped', 'failed', 'already_sent') NOT NULL`
      );
    } catch (err) {
      console.warn("[Migration] email_log status enum alter skipped/failed:", err);
    }

    if (!(await queryRunner.hasTable("email_send_dedupe"))) {
      await queryRunner.createTable(
        new Table({
          name: "email_send_dedupe",
          columns: [
            {
              name: "id",
              type: "bigint",
              isPrimary: true,
              isGenerated: true,
              generationStrategy: "increment",
            },
            { name: "type_key", type: "varchar", length: "64" },
            { name: "local_date", type: "date" },
            { name: "recipient_email", type: "varchar", length: "255" },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
          uniques: [
            new TableUnique({
              name: "UQ_email_send_dedupe_type_date_recipient",
              columnNames: ["type_key", "local_date", "recipient_email"],
            }),
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "email_send_dedupe",
        new TableIndex({
          name: "IDX_email_send_dedupe_type_date",
          columnNames: ["type_key", "local_date"],
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("email_send_dedupe")) {
      await queryRunner.dropTable("email_send_dedupe", true);
    }
    try {
      await queryRunner.query(
        `ALTER TABLE \`email_log\` MODIFY COLUMN \`status\` ENUM('sent', 'skipped', 'failed') NOT NULL`
      );
    } catch (err) {
      console.warn("[Migration] email_log status enum revert skipped/failed:", err);
    }
  }
}
