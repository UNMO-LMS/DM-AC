import { MigrationInterface, QueryRunner } from "typeorm";

export class AddQuotationCertificationsChargeMode1933000000000
  implements MigrationInterface
{
  name = "AddQuotationCertificationsChargeMode1933000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasColumn("quotations", "certifications_charge_mode");
    if (!has) {
      await queryRunner.query(`
        ALTER TABLE \`quotations\`
        ADD \`certifications_charge_mode\` varchar(20) NOT NULL DEFAULT 'per_item'
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasColumn("quotations", "certifications_charge_mode");
    if (has) {
      await queryRunner.query(
        `ALTER TABLE \`quotations\` DROP COLUMN \`certifications_charge_mode\``
      );
    }
  }
}