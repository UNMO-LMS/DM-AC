import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from "typeorm";

export class CreateWeeklyOvertimeApprovals1793700000000 implements MigrationInterface {
  name = "CreateWeeklyOvertimeApprovals1793700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasTable("weekly_overtime_approvals");
    if (!has) {
      await queryRunner.createTable(
        new Table({
          name: "weekly_overtime_approvals",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "user_id", type: "int", isNullable: false },
            { name: "employee_name", type: "varchar", length: "255", isNullable: false },
            { name: "week_start", type: "date", isNullable: false },
            { name: "week_end", type: "date", isNullable: false },
            { name: "week_label", type: "varchar", length: "64", isNullable: false },
            { name: "contracted_hours", type: "decimal", precision: 6, scale: 1, isNullable: false },
            { name: "worked_hours", type: "decimal", precision: 6, scale: 1, isNullable: false },
            { name: "overtime_hours", type: "decimal", precision: 6, scale: 1, isNullable: false },
            { name: "approval_status", type: "varchar", length: "20", default: "'pending'" },
            { name: "reviewed_by", type: "int", isNullable: true },
            { name: "reviewed_at", type: "datetime", isNullable: true },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "weekly_overtime_approvals",
        new TableIndex({
          name: "UQ_weekly_overtime_user_week",
          columnNames: ["user_id", "week_start"],
          isUnique: true,
        })
      );
      await queryRunner.createIndex(
        "weekly_overtime_approvals",
        new TableIndex({ name: "IDX_weekly_overtime_status", columnNames: ["approval_status"] })
      );
      await queryRunner.createForeignKey(
        "weekly_overtime_approvals",
        new TableForeignKey({
          name: "FK_weekly_overtime_user_id",
          columnNames: ["user_id"],
          referencedTableName: "users",
          referencedColumnNames: ["id"],
          onDelete: "CASCADE",
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasTable("weekly_overtime_approvals");
    if (has) await queryRunner.dropTable("weekly_overtime_approvals", true);
  }
}
