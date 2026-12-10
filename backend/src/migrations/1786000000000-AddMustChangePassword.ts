import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMustChangePassword1786000000000 implements MigrationInterface {
  name = "AddMustChangePassword1786000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("users", "must_change_password"))) {
      await queryRunner.query(
        `ALTER TABLE \`users\` ADD \`must_change_password\` tinyint(1) NOT NULL DEFAULT 0`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("users", "must_change_password")) {
      await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`must_change_password\``);
    }
  }
}
