import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddUserRole1771350000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("users");
    const column = table?.findColumnByName("role");
    if (!column) {
      await queryRunner.addColumn(
        "users",
        new TableColumn({
          name: "role",
          type: "varchar",
          length: "20",
          isNullable: false,
          default: "'admin'",
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("users");
    const column = table?.findColumnByName("role");
    if (column) {
      await queryRunner.dropColumn("users", "role");
    }
  }
}
