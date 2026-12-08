import { MigrationInterface, QueryRunner } from "typeorm";

export class AddContractQuotationLink1833000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const cols = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contracts' AND COLUMN_NAME = 'quotation_id'`
    );
    if (!cols?.length) {
      await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`quotation_id\` int NULL`);
      await queryRunner.query(
        `ALTER TABLE \`contracts\` ADD INDEX \`IDX_contracts_quotation_id\` (\`quotation_id\`)`
      );
    }

    const wf = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'contracts' AND COLUMN_NAME = 'section_workflow_states'`
    );
    if (!wf?.length) {
      await queryRunner.query(
        `ALTER TABLE \`contracts\` ADD \`section_workflow_states\` json NULL`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`section_workflow_states\``).catch(() => {});
    await queryRunner.query(`ALTER TABLE \`contracts\` DROP INDEX \`IDX_contracts_quotation_id\``).catch(() => {});
    await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`quotation_id\``).catch(() => {});
  }
}
