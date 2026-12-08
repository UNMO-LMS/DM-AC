import { MigrationInterface, QueryRunner } from "typeorm";

export class AddAttendanceFields1793300000000 implements MigrationInterface {
  name = "AddAttendanceFields1793300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const users = await queryRunner.getTable("users");
    if (users && !users.findColumnByName("weekly_contracted_hours")) {
      await queryRunner.query(
        `ALTER TABLE \`users\` ADD \`weekly_contracted_hours\` decimal(6,2) NOT NULL DEFAULT 38`
      );
    }
    if (users && !users.findColumnByName("holiday_entitlement")) {
      await queryRunner.query(
        `ALTER TABLE \`users\` ADD \`holiday_entitlement\` int NOT NULL DEFAULT 33`
      );
    }

    const absences = await queryRunner.getTable("machinist_absences");
    if (absences && !absences.findColumnByName("approval_status")) {
      await queryRunner.query(
        `ALTER TABLE \`machinist_absences\` ADD \`approval_status\` varchar(20) NOT NULL DEFAULT 'pending'`
      );
      // Existing rows were already used as leave — treat as approved
      await queryRunner.query(
        `UPDATE \`machinist_absences\` SET \`approval_status\` = 'approved'`
      );
    }
    if (absences && !absences.findColumnByName("reviewed_by")) {
      await queryRunner.query(
        `ALTER TABLE \`machinist_absences\` ADD \`reviewed_by\` int NULL`
      );
    }
    if (absences && !absences.findColumnByName("reviewed_at")) {
      await queryRunner.query(
        `ALTER TABLE \`machinist_absences\` ADD \`reviewed_at\` datetime NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const users = await queryRunner.getTable("users");
    if (users?.findColumnByName("weekly_contracted_hours")) {
      await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`weekly_contracted_hours\``);
    }
    if (users?.findColumnByName("holiday_entitlement")) {
      await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`holiday_entitlement\``);
    }
    const absences = await queryRunner.getTable("machinist_absences");
    if (absences?.findColumnByName("reviewed_at")) {
      await queryRunner.query(`ALTER TABLE \`machinist_absences\` DROP COLUMN \`reviewed_at\``);
    }
    if (absences?.findColumnByName("reviewed_by")) {
      await queryRunner.query(`ALTER TABLE \`machinist_absences\` DROP COLUMN \`reviewed_by\``);
    }
    if (absences?.findColumnByName("approval_status")) {
      await queryRunner.query(`ALTER TABLE \`machinist_absences\` DROP COLUMN \`approval_status\``);
    }
  }
}
