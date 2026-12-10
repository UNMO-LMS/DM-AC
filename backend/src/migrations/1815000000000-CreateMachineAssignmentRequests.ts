import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from "typeorm";

export class CreateMachineAssignmentRequests1815000000000 implements MigrationInterface {
  name = "CreateMachineAssignmentRequests1815000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasTable("machine_assignment_requests");
    if (!has) {
      await queryRunner.createTable(
        new Table({
          name: "machine_assignment_requests",
          columns: [
            { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
            { name: "user_id", type: "int", isNullable: false },
            { name: "employee_name", type: "varchar", length: "255", isNullable: false },
            { name: "machine_ids", type: "json", isNullable: false },
            { name: "machine_names", type: "json", isNullable: false },
            { name: "approval_status", type: "varchar", length: "20", default: "'pending'" },
            { name: "reviewed_by", type: "int", isNullable: true },
            { name: "reviewed_at", type: "datetime", isNullable: true },
            { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          ],
        }),
        true
      );
      await queryRunner.createIndex(
        "machine_assignment_requests",
        new TableIndex({ name: "IDX_machine_assignment_req_status", columnNames: ["approval_status"] })
      );
      await queryRunner.createIndex(
        "machine_assignment_requests",
        new TableIndex({ name: "IDX_machine_assignment_req_user", columnNames: ["user_id"] })
      );
      await queryRunner.createForeignKey(
        "machine_assignment_requests",
        new TableForeignKey({
          name: "FK_machine_assignment_req_user_id",
          columnNames: ["user_id"],
          referencedTableName: "users",
          referencedColumnNames: ["id"],
          onDelete: "CASCADE",
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasTable("machine_assignment_requests");
    if (has) await queryRunner.dropTable("machine_assignment_requests", true);
  }
}
