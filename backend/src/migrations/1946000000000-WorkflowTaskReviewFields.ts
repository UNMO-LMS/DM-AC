import { MigrationInterface, QueryRunner } from "typeorm";

/** Details filled from the customer by someone outside the owning tag, waiting for that tag to check them. */
export class WorkflowTaskReviewFields1946000000000 implements MigrationInterface {
  name = "WorkflowTaskReviewFields1946000000000";

  public async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasColumn("workflow_tasks", "review_fields"))) {
      await q.query("ALTER TABLE `workflow_tasks` ADD COLUMN `review_fields` json NULL AFTER `missing_fields`");
    }
  }

  public async down(q: QueryRunner): Promise<void> {
    if (await q.hasColumn("workflow_tasks", "review_fields")) {
      await q.query("ALTER TABLE `workflow_tasks` DROP COLUMN `review_fields`");
    }
  }
}
