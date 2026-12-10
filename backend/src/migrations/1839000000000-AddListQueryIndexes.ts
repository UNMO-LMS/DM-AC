import { MigrationInterface, QueryRunner } from "typeorm";

async function indexExists(queryRunner: QueryRunner, table: string, indexName: string): Promise<boolean> {
  const rows = await queryRunner.query(
    `SELECT 1 AS found
     FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = ?
       AND index_name = ?
     LIMIT 1`,
    [table, indexName]
  );
  return Array.isArray(rows) && rows.length > 0;
}

export class AddListQueryIndexes1839000000000 implements MigrationInterface {
  name = "AddListQueryIndexes1839000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await indexExists(queryRunner, "job_schedule_assignments", "idx_jsa_machine_scheduling_status"))) {
      await queryRunner.query(
        `CREATE INDEX \`idx_jsa_machine_scheduling_status\` ON \`job_schedule_assignments\` (\`machine_id\`, \`scheduling_status\`)`
      );
    }
    if (!(await indexExists(queryRunner, "sales_order_item_jobs", "idx_jobs_type_status"))) {
      await queryRunner.query(
        `CREATE INDEX \`idx_jobs_type_status\` ON \`sales_order_item_jobs\` (\`job_type\`, \`status\`)`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await indexExists(queryRunner, "job_schedule_assignments", "idx_jsa_machine_scheduling_status")) {
      await queryRunner.query(
        `DROP INDEX \`idx_jsa_machine_scheduling_status\` ON \`job_schedule_assignments\``
      );
    }
    if (await indexExists(queryRunner, "sales_order_item_jobs", "idx_jobs_type_status")) {
      await queryRunner.query(`DROP INDEX \`idx_jobs_type_status\` ON \`sales_order_item_jobs\``);
    }
  }
}
