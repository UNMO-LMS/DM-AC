import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStatusToMachineMaintenance1816000000000 implements MigrationInterface {
  name = "AddStatusToMachineMaintenance1816000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("machine_maintenance");
    if (!table) return;
    if (!table.findColumnByName("status")) {
      await queryRunner.query(
        `ALTER TABLE \`machine_maintenance\` ADD \`status\` varchar(32) NOT NULL DEFAULT 'scheduled'`
      );
    }
    if (!table.findColumnByName("completed_at")) {
      await queryRunner.query(
        `ALTER TABLE \`machine_maintenance\` ADD \`completed_at\` datetime NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("machine_maintenance");
    if (!table) return;
    if (table.findColumnByName("completed_at")) {
      await queryRunner.query(`ALTER TABLE \`machine_maintenance\` DROP COLUMN \`completed_at\``);
    }
    if (table.findColumnByName("status")) {
      await queryRunner.query(`ALTER TABLE \`machine_maintenance\` DROP COLUMN \`status\``);
    }
  }
}
