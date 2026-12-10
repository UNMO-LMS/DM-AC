import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPauseTrackingToAssignments1771560000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 80)}... (${err.code || err})`);
      }
    };

    await safeQuery(`ALTER TABLE \`job_schedule_assignments\` ADD \`pause_count\` int NULL DEFAULT 0`);
    await safeQuery(`ALTER TABLE \`job_schedule_assignments\` ADD \`total_pause_duration_minutes\` int NULL DEFAULT 0`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 80)}... (${err.code || err})`);
      }
    };
    await safeQuery("ALTER TABLE `job_schedule_assignments` DROP COLUMN IF EXISTS `total_pause_duration_minutes`");
    await safeQuery("ALTER TABLE `job_schedule_assignments` DROP COLUMN IF EXISTS `pause_count`");
  }
}
