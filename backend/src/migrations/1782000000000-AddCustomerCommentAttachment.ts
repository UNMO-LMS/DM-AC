import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddCustomerCommentAttachment1782000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("customer_comments");
    if (!table) return;

    if (!table.findColumnByName("attachmentPath")) {
      await queryRunner.addColumn(
        "customer_comments",
        new TableColumn({ name: "attachmentPath", type: "varchar", length: "500", isNullable: true })
      );
    }
    if (!table.findColumnByName("attachmentName")) {
      await queryRunner.addColumn(
        "customer_comments",
        new TableColumn({ name: "attachmentName", type: "varchar", length: "255", isNullable: true })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("customer_comments");
    if (!table) return;

    if (table.findColumnByName("attachmentName")) {
      await queryRunner.dropColumn("customer_comments", "attachmentName");
    }
    if (table.findColumnByName("attachmentPath")) {
      await queryRunner.dropColumn("customer_comments", "attachmentPath");
    }
  }
}
