import { MigrationInterface, QueryRunner } from "typeorm";

export class AddActiveBreakdownToMachines1901000000000 implements MigrationInterface {
  name = "AddActiveBreakdownToMachines1901000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("machines");
    if (!table) return;
    if (!table.findColumnByName("active_breakdown")) {
      await queryRunner.query(
        `ALTER TABLE \`machines\` ADD \`active_breakdown\` text NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("machines");
    if (!table) return;
    if (table.findColumnByName("active_breakdown")) {
      await queryRunner.query(`ALTER TABLE \`machines\` DROP COLUMN \`active_breakdown\``);
    }
  }
}
