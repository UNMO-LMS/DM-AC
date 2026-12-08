import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Stores the machine hourly cost at the time the routing operation was created/updated.
 * Ensures historical data is protected when machine cost changes.
 */
export class AddHourlyCostToRouting1772720000000 implements MigrationInterface {
  name = "AddHourlyCostToRouting1772720000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "routing",
      new TableColumn({
        name: "hourly_cost_per_hour",
        type: "decimal",
        precision: 12,
        scale: 2,
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("routing", "hourly_cost_per_hour");
  }
}
