import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class FixEmployeeProfileFieldsSnakeCase1792100000000 implements MigrationInterface {
  name = "FixEmployeeProfileFieldsSnakeCase1792100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Drop the camelCase columns that were incorrectly added
    const camelColumns = [
      "managerId",
      "managerName",
      "shiftLabel",
      "managerNotes",
      "emergencyContactName",
      "emergencyContactPhone",
      "reportingManagerName",
      "reportingManagerPhone"
    ];
    
    for (const col of camelColumns) {
      if (await queryRunner.hasColumn("users", col)) {
        await queryRunner.dropColumn("users", col);
      }
    }

    // Add correct snake_case columns
    await queryRunner.addColumns("users", [
      new TableColumn({ name: "manager_id", type: "int", isNullable: true }),
      new TableColumn({ name: "manager_name", type: "varchar", length: "120", isNullable: true }),
      new TableColumn({ name: "shift_label", type: "varchar", length: "100", isNullable: true }),
      new TableColumn({ name: "manager_notes", type: "text", isNullable: true }),
      new TableColumn({ name: "emergency_contact_name", type: "varchar", length: "120", isNullable: true }),
      new TableColumn({ name: "emergency_contact_phone", type: "varchar", length: "64", isNullable: true }),
      new TableColumn({ name: "reporting_manager_name", type: "varchar", length: "120", isNullable: true }),
      new TableColumn({ name: "reporting_manager_phone", type: "varchar", length: "64", isNullable: true }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const snakeColumns = [
      "manager_id",
      "manager_name",
      "shift_label",
      "manager_notes",
      "emergency_contact_name",
      "emergency_contact_phone",
      "reporting_manager_name",
      "reporting_manager_phone"
    ];

    for (const col of snakeColumns) {
      if (await queryRunner.hasColumn("users", col)) {
        await queryRunner.dropColumn("users", col);
      }
    }
  }
}
