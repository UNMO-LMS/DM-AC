import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateDimensionalRowChangeHistory1942000000000 implements MigrationInterface {
  name = "CreateDimensionalRowChangeHistory1942000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("job_dimensional_row_change_history")) return;

    await queryRunner.query(`
      CREATE TABLE job_dimensional_row_change_history (
        id INT NOT NULL AUTO_INCREMENT,
        plan_version_id INT NOT NULL,
        plan_row_id INT NOT NULL,
        balloon_ref INT NOT NULL,
        old_dimension_text VARCHAR(500) NULL,
        new_dimension_text VARCHAR(500) NULL,
        old_min_value DECIMAL(18,6) NULL,
        old_max_value DECIMAL(18,6) NULL,
        new_min_value DECIMAL(18,6) NULL,
        new_max_value DECIMAL(18,6) NULL,
        method ENUM('text_layer','ocr','manual') NOT NULL,
        user_id INT NULL,
        note VARCHAR(500) NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY IDX_DIM_ROW_HIST_VERSION (plan_version_id),
        KEY IDX_DIM_ROW_HIST_ROW (plan_row_id),
        CONSTRAINT FK_DIM_ROW_HIST_VERSION FOREIGN KEY (plan_version_id)
          REFERENCES job_dimensional_plan_versions (id) ON DELETE CASCADE,
        CONSTRAINT FK_DIM_ROW_HIST_ROW FOREIGN KEY (plan_row_id)
          REFERENCES job_dimensional_plan_rows (id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("job_dimensional_row_change_history"))) return;
    await queryRunner.query(`DROP TABLE job_dimensional_row_change_history`);
  }
}
