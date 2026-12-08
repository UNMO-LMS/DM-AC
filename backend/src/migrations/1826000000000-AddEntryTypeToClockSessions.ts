import { MigrationInterface, QueryRunner } from "typeorm";

export class AddEntryTypeToClockSessions1826000000000 implements MigrationInterface {
  name = "AddEntryTypeToClockSessions1826000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("clock_sessions");
    if (table && !table.findColumnByName("entry_type")) {
      await queryRunner.query(`
        ALTER TABLE \`clock_sessions\`
        ADD COLUMN \`entry_type\` VARCHAR(32) NOT NULL DEFAULT 'attendance'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("clock_sessions");
    if (table?.findColumnByName("entry_type")) {
      await queryRunner.query(`ALTER TABLE \`clock_sessions\` DROP COLUMN \`entry_type\``);
    }
  }
}
