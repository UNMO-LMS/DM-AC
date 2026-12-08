import { MigrationInterface, QueryRunner } from "typeorm";
import { dedupeJobNoteLines } from "../utils/jobNotes";

export class ExpandJobNotesToMediumText1831000000000 implements MigrationInterface {
  name = "ExpandJobNotesToMediumText1831000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const column = await queryRunner.query(
      `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'sales_order_item_jobs'
         AND COLUMN_NAME = 'job_notes'`
    );
    const columnType = String(column?.[0]?.COLUMN_TYPE || "").toLowerCase();
    if (columnType === "text") {
      await queryRunner.query(
        `ALTER TABLE \`sales_order_item_jobs\` MODIFY COLUMN \`job_notes\` MEDIUMTEXT NULL`
      );
    }

    const rows: Array<{ id: number; job_notes: string | null }> = await queryRunner.query(
      `SELECT id, job_notes FROM sales_order_item_jobs
       WHERE job_notes IS NOT NULL AND CHAR_LENGTH(job_notes) > 500`
    );

    for (const row of rows) {
      const deduped = dedupeJobNoteLines(row.job_notes);
      if (deduped !== (row.job_notes || "").trim()) {
        await queryRunner.query(`UPDATE sales_order_item_jobs SET job_notes = ? WHERE id = ?`, [
          deduped,
          row.id,
        ]);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const column = await queryRunner.query(
      `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
         AND TABLE_NAME = 'sales_order_item_jobs'
         AND COLUMN_NAME = 'job_notes'`
    );
    const columnType = String(column?.[0]?.COLUMN_TYPE || "").toLowerCase();
    if (columnType === "mediumtext") {
      await queryRunner.query(
        `UPDATE sales_order_item_jobs
         SET job_notes = LEFT(job_notes, 65535)
         WHERE job_notes IS NOT NULL AND CHAR_LENGTH(job_notes) > 65535`
      );
      await queryRunner.query(
        `ALTER TABLE \`sales_order_item_jobs\` MODIFY COLUMN \`job_notes\` TEXT NULL`
      );
    }
  }
}
