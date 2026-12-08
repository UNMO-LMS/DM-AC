import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from "typeorm";

export class AddJobScheduleAssignmentToPurchaseOrder1771958656710 implements MigrationInterface {
  name = "AddJobScheduleAssignmentToPurchaseOrder1771958656710";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("purchase_orders");
    if (table?.findColumnByName("job_schedule_assignment_id")) return;

    await queryRunner.addColumn("purchase_orders", new TableColumn({
      name: "job_schedule_assignment_id",
      type: "int",
      isNullable: true,
    }));

    await queryRunner.createForeignKey("purchase_orders", new TableForeignKey({
      columnNames: ["job_schedule_assignment_id"],
      referencedColumnNames: ["id"],
      referencedTableName: "job_schedule_assignments",
      onDelete: "SET NULL",
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("purchase_orders");
    if (table) {
      const foreignKey = table.foreignKeys.find(fk => fk.columnNames.indexOf("job_schedule_assignment_id") !== -1);
      if (foreignKey) {
        await queryRunner.dropForeignKey("purchase_orders", foreignKey);
      }
    }
    await queryRunner.dropColumn("purchase_orders", "job_schedule_assignment_id");
  }
}
