import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddVendorPointsOfContact1773200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("vendors");
    const column = table?.findColumnByName("points_of_contact");
    if (!column) {
      await queryRunner.addColumn(
        "vendors",
        new TableColumn({
          name: "points_of_contact",
          type: "text",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("vendors");
    const column = table?.findColumnByName("points_of_contact");
    if (column) {
      await queryRunner.dropColumn("vendors", "points_of_contact");
    }
  }
}
