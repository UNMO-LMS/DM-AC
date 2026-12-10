import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class AddUserUsageTracking1791000000000 implements MigrationInterface {
  name = "AddUserUsageTracking1791000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const sessionTable = await queryRunner.getTable("user_session_logs");
    if (!sessionTable) {
      await queryRunner.createTable(
        new Table({
          name: "user_session_logs",
          columns: [
            { name: "id", type: "varchar", length: "36", isPrimary: true },
            { name: "userId", type: "int" },
            { name: "loginAt", type: "datetime" },
            { name: "logoutAt", type: "datetime", isNullable: true },
            { name: "lastHeartbeatAt", type: "datetime", isNullable: true },
            { name: "ipAddress", type: "varchar", length: "64", isNullable: true },
            { name: "userAgent", type: "varchar", length: "512", isNullable: true },
            { name: "createdAt", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "user_session_logs",
        new TableIndex({ name: "IDX_user_session_logs_user_login", columnNames: ["userId", "loginAt"] })
      );
      await queryRunner.createIndex(
        "user_session_logs",
        new TableIndex({ name: "IDX_user_session_logs_user_logout", columnNames: ["userId", "logoutAt"] })
      );
    }

    const dailyTable = await queryRunner.getTable("user_daily_usage");
    if (!dailyTable) {
      await queryRunner.createTable(
        new Table({
          name: "user_daily_usage",
          columns: [
            { name: "id", type: "varchar", length: "36", isPrimary: true },
            { name: "userId", type: "int" },
            { name: "usageDate", type: "date" },
            { name: "totalActiveMinutes", type: "int", default: 0 },
            { name: "loginCount", type: "int", default: 0 },
            { name: "firstLoginAt", type: "datetime", isNullable: true },
            { name: "lastActivityAt", type: "datetime", isNullable: true },
          ],
          uniques: [{ name: "UQ_user_daily_usage_user_date", columnNames: ["userId", "usageDate"] }],
        }),
        true
      );
      await queryRunner.createIndex(
        "user_daily_usage",
        new TableIndex({ name: "IDX_user_daily_usage_user_date", columnNames: ["userId", "usageDate"] })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const dailyTable = await queryRunner.getTable("user_daily_usage");
    if (dailyTable) await queryRunner.dropTable("user_daily_usage");
    const sessionTable = await queryRunner.getTable("user_session_logs");
    if (sessionTable) await queryRunner.dropTable("user_session_logs");
  }
}
