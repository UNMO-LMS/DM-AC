import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class CreateEmailSettingsControlCenter1923000000000 implements MigrationInterface {
  name = "CreateEmailSettingsControlCenter1923000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("email_policy"))) {
      await queryRunner.createTable(
        new Table({
          name: "email_policy",
          columns: [
            { name: "id", type: "tinyint", isPrimary: true, default: 1 },
            { name: "emails_enabled", type: "tinyint", width: 1, default: 1 },
            { name: "seeded_at", type: "datetime", isNullable: true },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_by_user_id", type: "int", isNullable: true },
          ],
        }),
        true
      );
      await queryRunner.query(
        `INSERT INTO email_policy (id, emails_enabled, seeded_at) VALUES (1, 1, NULL)`
      );
    }

    if (!(await queryRunner.hasTable("email_type_settings"))) {
      await queryRunner.createTable(
        new Table({
          name: "email_type_settings",
          columns: [
            { name: "type_key", type: "varchar", length: "64", isPrimary: true },
            { name: "enabled", type: "tinyint", width: 1, default: 1 },
            { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "updated_by_user_id", type: "int", isNullable: true },
          ],
        }),
        true
      );
    }

    if (!(await queryRunner.hasTable("email_type_recipients"))) {
      await queryRunner.createTable(
        new Table({
          name: "email_type_recipients",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "type_key", type: "varchar", length: "64" },
            { name: "email", type: "varchar", length: "255" },
            {
              name: "recipient_role",
              type: "enum",
              enum: ["to", "cc"],
              default: "'to'",
            },
            { name: "enabled", type: "tinyint", width: 1, default: 1 },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
            { name: "created_by_user_id", type: "int", isNullable: true },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "email_type_recipients",
        new TableIndex({
          name: "UQ_email_type_recipients_key_email_role",
          columnNames: ["type_key", "email", "recipient_role"],
          isUnique: true,
        })
      );
    }

    if (!(await queryRunner.hasTable("email_log"))) {
      await queryRunner.createTable(
        new Table({
          name: "email_log",
          columns: [
            {
              name: "id",
              type: "bigint",
              isPrimary: true,
              isGenerated: true,
              generationStrategy: "increment",
            },
            { name: "type_key", type: "varchar", length: "64" },
            { name: "recipients_json", type: "json" },
            {
              name: "status",
              type: "enum",
              enum: ["sent", "skipped", "failed"],
            },
            { name: "skip_reason", type: "varchar", length: "255", isNullable: true },
            { name: "subject", type: "varchar", length: "512", isNullable: true },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "email_log",
        new TableIndex({ name: "IDX_email_log_type_created", columnNames: ["type_key", "created_at"] })
      );
      await queryRunner.createIndex(
        "email_log",
        new TableIndex({ name: "IDX_email_log_created", columnNames: ["created_at"] })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ["email_log", "email_type_recipients", "email_type_settings", "email_policy"]) {
      if (await queryRunner.hasTable(table)) {
        await queryRunner.dropTable(table, true);
      }
    }
  }
}
