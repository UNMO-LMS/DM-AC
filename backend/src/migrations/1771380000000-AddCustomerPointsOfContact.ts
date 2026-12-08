import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddCustomerPointsOfContact1771380000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("customers");
    const column = table?.findColumnByName("points_of_contact");
    if (!column) {
      await queryRunner.addColumn(
        "customers",
        new TableColumn({
          name: "points_of_contact",
          type: "text",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("customers");
    const column = table?.findColumnByName("points_of_contact");
    if (column) {
      await queryRunner.dropColumn("customers", "points_of_contact");
    }
  }
}
