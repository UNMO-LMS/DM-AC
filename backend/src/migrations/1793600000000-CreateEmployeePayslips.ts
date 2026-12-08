import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from "typeorm";

export class CreateEmployeePayslips1793600000000 implements MigrationInterface {
  name = "CreateEmployeePayslips1793600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasTable("employee_payslips");
    if (!has) {
      await queryRunner.createTable(
        new Table({
          name: "employee_payslips",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "user_id", type: "int", isNullable: false },
            { name: "period_label", type: "varchar", length: "120", isNullable: false },
            { name: "period_start", type: "date", isNullable: true },
            { name: "period_end", type: "date", isNullable: true },
            { name: "amount", type: "decimal", precision: 12, scale: 2, isNullable: true },
            { name: "currency", type: "varchar", length: "8", default: "'GBP'" },
            { name: "file_url", type: "varchar", length: "500", isNullable: true },
            { name: "notes", type: "text", isNullable: true },
            { name: "uploaded_by", type: "int", isNullable: false },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "employee_payslips",
        new TableIndex({ name: "IDX_employee_payslips_user_id", columnNames: ["user_id"] })
      );
      await queryRunner.createForeignKey(
        "employee_payslips",
        new TableForeignKey({
          name: "FK_employee_payslips_user_id",
          columnNames: ["user_id"],
          referencedTableName: "users",
          referencedColumnNames: ["id"],
          onDelete: "CASCADE",
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasTable("employee_payslips");
    if (has) await queryRunner.dropTable("employee_payslips", true);
  }
}
