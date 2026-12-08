import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddEmployeeProfileFields1792000000000 implements MigrationInterface {
  name = "AddEmployeeProfileFields1792000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns("users", [
      new TableColumn({ name: "department", type: "varchar", length: "100", isNullable: true }),
      new TableColumn({ name: "team", type: "varchar", length: "100", isNullable: true }),
      new TableColumn({ name: "managerId", type: "int", isNullable: true }),
      new TableColumn({ name: "managerName", type: "varchar", length: "120", isNullable: true }),
      new TableColumn({ name: "location", type: "varchar", length: "100", isNullable: true }),
      new TableColumn({ name: "shiftLabel", type: "varchar", length: "100", isNullable: true }),
      new TableColumn({ name: "managerNotes", type: "text", isNullable: true }),
      new TableColumn({ name: "emergencyContactName", type: "varchar", length: "120", isNullable: true }),
      new TableColumn({ name: "emergencyContactPhone", type: "varchar", length: "64", isNullable: true }),
      new TableColumn({ name: "reportingManagerName", type: "varchar", length: "120", isNullable: true }),
      new TableColumn({ name: "reportingManagerPhone", type: "varchar", length: "64", isNullable: true }),
      new TableColumn({ name: "skills", type: "text", isNullable: true }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumns("users", [
      "department", "team", "managerId", "managerName", "location", "shiftLabel",
      "managerNotes", "emergencyContactName", "emergencyContactPhone",
      "reportingManagerName", "reportingManagerPhone", "skills"
    ]);
  }
}
