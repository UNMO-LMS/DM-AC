import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddSandboxRedirectToEmailPolicy1939000000000 implements MigrationInterface {
  name = "AddSandboxRedirectToEmailPolicy1939000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn("email_policy", "sandbox_redirect_enabled"))) {
      await queryRunner.addColumn(
        "email_policy",
        new TableColumn({
          name: "sandbox_redirect_enabled",
          type: "tinyint",
          width: 1,
          default: 0,
        })
      );
    }
    if (!(await queryRunner.hasColumn("email_policy", "sandbox_redirect_email"))) {
      await queryRunner.addColumn(
        "email_policy",
        new TableColumn({
          name: "sandbox_redirect_email",
          type: "varchar",
          length: "255",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasColumn("email_policy", "sandbox_redirect_email")) {
      await queryRunner.dropColumn("email_policy", "sandbox_redirect_email");
    }
    if (await queryRunner.hasColumn("email_policy", "sandbox_redirect_enabled")) {
      await queryRunner.dropColumn("email_policy", "sandbox_redirect_enabled");
    }
  }
}
