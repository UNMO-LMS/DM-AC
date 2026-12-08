import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAppLicenses1804000000000 implements MigrationInterface {
  name = "CreateAppLicenses1804000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const exists = await queryRunner.hasTable("app_licenses");
    if (exists) return;

    await queryRunner.query(`
      CREATE TABLE \`app_licenses\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`licenseKey\` varchar(64) NOT NULL,
        \`companyName\` varchar(120) NOT NULL,
        \`companySlug\` varchar(40) NOT NULL,
        \`brandKey\` varchar(40) NOT NULL,
        \`apiBaseUrl\` varchar(255) NOT NULL,
        \`isActive\` tinyint(1) NOT NULL DEFAULT 1,
        \`activatedAt\` datetime NULL,
        \`lastValidatedAt\` datetime NULL,
        \`notes\` varchar(255) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_app_licenses_licenseKey\` (\`licenseKey\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("app_licenses")) {
      await queryRunner.query(`DROP TABLE \`app_licenses\``);
    }
  }
}
