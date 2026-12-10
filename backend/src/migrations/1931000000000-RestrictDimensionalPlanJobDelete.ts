import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Finalized dimensional plans are quality records: deleting a job must not CASCADE-wipe them.
 * Replace ON DELETE CASCADE with RESTRICT on job_dimensional_plans → sales_order_item_jobs.
 */
export class RestrictDimensionalPlanJobDelete1931000000000 implements MigrationInterface {
  name = "RestrictDimensionalPlanJobDelete1931000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("job_dimensional_plans"))) return;

    const fks: { CONSTRAINT_NAME: string }[] = await queryRunner.query(`
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'job_dimensional_plans'
        AND COLUMN_NAME = 'sales_order_item_job_id'
        AND REFERENCED_TABLE_NAME = 'sales_order_item_jobs'
    `);

    for (const row of fks) {
      await queryRunner.query(
        `ALTER TABLE job_dimensional_plans DROP FOREIGN KEY \`${row.CONSTRAINT_NAME}\``
      );
    }

    await queryRunner.query(`
      ALTER TABLE job_dimensional_plans
      ADD CONSTRAINT FK_DIM_PLAN_JOB
        FOREIGN KEY (sales_order_item_job_id)
        REFERENCES sales_order_item_jobs (id)
        ON DELETE RESTRICT
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("job_dimensional_plans"))) return;

    const fks: { CONSTRAINT_NAME: string }[] = await queryRunner.query(`
      SELECT CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'job_dimensional_plans'
        AND COLUMN_NAME = 'sales_order_item_job_id'
        AND REFERENCED_TABLE_NAME = 'sales_order_item_jobs'
    `);

    for (const row of fks) {
      await queryRunner.query(
        `ALTER TABLE job_dimensional_plans DROP FOREIGN KEY \`${row.CONSTRAINT_NAME}\``
      );
    }

    await queryRunner.query(`
      ALTER TABLE job_dimensional_plans
      ADD CONSTRAINT FK_DIM_PLAN_JOB
        FOREIGN KEY (sales_order_item_job_id)
        REFERENCES sales_order_item_jobs (id)
        ON DELETE CASCADE
    `);
  }
}
