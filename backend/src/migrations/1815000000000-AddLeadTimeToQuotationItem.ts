import { MigrationInterface, QueryRunner } from "typeorm";

export class AddLeadTimeToQuotationItem1815000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasCol = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'lead_time'`
    );
    if (!hasCol || hasCol.length === 0) {
      await queryRunner.query(
        `ALTER TABLE \`quotation_items\` ADD COLUMN \`lead_time\` VARCHAR(100) NULL DEFAULT NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasCol = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'lead_time'`
    );
    if (hasCol && hasCol.length > 0) {
      await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP COLUMN \`lead_time\``);
    }
  }
}
