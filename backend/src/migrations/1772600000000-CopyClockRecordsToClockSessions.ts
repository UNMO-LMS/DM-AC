import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * One-time data migration: copy rows from clock_records into clock_sessions
 * so that the Attendance Rollup (which reads from clock_sessions) shows
 * existing data. Each clock_record row becomes one clock_session (one
 * session per day). Skips duplicates (same user_id + clock_in_at already in clock_sessions).
 *
 * Run after CreateClockSessionsTable (1772500000000).
 * Safe to run multiple times (idempotent).
 */
export class CopyClockRecordsToClockSessions1772600000000 implements MigrationInterface {
  name = "CopyClockRecordsToClockSessions1772600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tableExists = await queryRunner.query(
      `SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'clock_records'`
    ).then((rows: any[]) => rows.length > 0);
    if (!tableExists) return;

    await queryRunner.query(`
      INSERT INTO clock_sessions (user_id, clock_in_at, clock_out_at)
      SELECT cr.user_id, cr.clock_in_at, cr.clock_out_at
      FROM clock_records cr
      WHERE cr.clock_in_at IS NOT NULL AND cr.clock_out_at IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM clock_sessions cs
        WHERE cs.user_id = cr.user_id AND cs.clock_in_at = cr.clock_in_at
      )
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // We don't remove rows that came from clock_records (can't distinguish from new data)
  }
}
