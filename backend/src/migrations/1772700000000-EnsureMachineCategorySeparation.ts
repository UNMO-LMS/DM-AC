import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Ensures machines are properly separated into machine / process / subcontractor.
 * Run on live to fix scheduling page showing processes inside machines section.
 *
 * 1. Adds category column if missing (idempotent)
 * 2. Updates existing machines: infer category from machine_type or name
 * 3. Sets null/empty category to 'machine'
 */
export class EnsureMachineCategorySeparation1772700000000 implements MigrationInterface {
  name = "EnsureMachineCategorySeparation1772700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const conn = queryRunner.connection;
    const hasColumn = await conn.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'machines' AND COLUMN_NAME = 'category'`
    ).then((rows: any[]) => rows.length > 0);

    if (!hasColumn) {
      await queryRunner.query(`
        ALTER TABLE \`machines\` ADD COLUMN \`category\` enum('machine','process','subcontractor') NOT NULL DEFAULT 'machine'
      `);
    }

    // Set subcontractor: machine_type or name contains "subcontractor"
    await queryRunner.query(`
      UPDATE \`machines\` SET \`category\` = 'subcontractor'
      WHERE LOWER(CONCAT(COALESCE(\`machine_type\`,''), ' ', COALESCE(\`name\`,''))) LIKE '%subcontractor%'
    `);

    // Set process: machine_type or name contains "process" (and not already subcontractor)
    await queryRunner.query(`
      UPDATE \`machines\` SET \`category\` = 'process'
      WHERE \`category\` != 'subcontractor'
        AND LOWER(CONCAT(COALESCE(\`machine_type\`,''), ' ', COALESCE(\`name\`,''))) LIKE '%process%'
    `);

    // Ensure any null/empty is machine (MySQL enum doesn't allow null if NOT NULL, but belt-and-suspenders)
    await queryRunner.query(`
      UPDATE \`machines\` SET \`category\` = 'machine' WHERE \`category\` IS NULL OR \`category\` = ''
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // No down - we don't remove the column
  }
}
