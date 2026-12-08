import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateJobDimensionalInspectionTables1930000000000 implements MigrationInterface {
  name = "CreateJobDimensionalInspectionTables1930000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("job_dimensional_plans")) {
      return;
    }

    await queryRunner.query(`
      CREATE TABLE job_dimensional_plans (
        id INT NOT NULL AUTO_INCREMENT,
        sales_order_item_job_id INT NOT NULL,
        notes TEXT NULL,
        created_by_user_id INT NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY UQ_DIM_PLAN_JOB (sales_order_item_job_id),
        KEY IDX_DIM_PLAN_JOB (sales_order_item_job_id),
        CONSTRAINT FK_DIM_PLAN_JOB FOREIGN KEY (sales_order_item_job_id)
          REFERENCES sales_order_item_jobs (id) ON DELETE CASCADE,
        CONSTRAINT FK_DIM_PLAN_CREATED_BY FOREIGN KEY (created_by_user_id)
          REFERENCES users (id) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE job_dimensional_plan_versions (
        id INT NOT NULL AUTO_INCREMENT,
        plan_id INT NOT NULL,
        version_no INT NOT NULL,
        status ENUM('draft','final') NOT NULL DEFAULT 'draft',
        draft_slot VARCHAR(8) NULL COMMENT 'DRAFT when status=draft; NULL when final (one draft per plan)',
        drawing_attachment_ref JSON NULL,
        drawing_page INT NOT NULL DEFAULT 1,
        drawing_file_path VARCHAR(512) NULL,
        drawing_file_sha256 CHAR(64) NULL,
        units VARCHAR(16) NULL,
        header_snapshot_json JSON NULL,
        source_supersedes_version_id INT NULL,
        finalized_at DATETIME(6) NULL,
        finalized_by_user_id INT NULL,
        pdf_path VARCHAR(512) NULL,
        pdf_generated_at DATETIME(6) NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY UQ_DIM_VERSION_NO (plan_id, version_no),
        UNIQUE KEY UQ_DIM_ONE_DRAFT (plan_id, draft_slot),
        KEY IDX_DIM_VERSION_PLAN (plan_id),
        KEY IDX_DIM_VERSION_STATUS (status),
        CONSTRAINT FK_DIM_VERSION_PLAN FOREIGN KEY (plan_id)
          REFERENCES job_dimensional_plans (id) ON DELETE CASCADE,
        CONSTRAINT FK_DIM_VERSION_SUPERSEDES FOREIGN KEY (source_supersedes_version_id)
          REFERENCES job_dimensional_plan_versions (id) ON DELETE SET NULL,
        CONSTRAINT FK_DIM_VERSION_FINALIZED_BY FOREIGN KEY (finalized_by_user_id)
          REFERENCES users (id) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE job_dimensional_plan_rows (
        id INT NOT NULL AUTO_INCREMENT,
        plan_version_id INT NOT NULL,
        sort_index INT NOT NULL DEFAULT 0,
        ref INT NOT NULL,
        dimension_text VARCHAR(500) NOT NULL DEFAULT '',
        min_value DECIMAL(18,6) NULL,
        max_value DECIMAL(18,6) NULL,
        source ENUM('printed','limit_stack','general_tolerance','note_derived','manual') NOT NULL DEFAULT 'manual',
        confidence ENUM('high','medium','low','manual') NOT NULL DEFAULT 'manual',
        locked TINYINT(1) NOT NULL DEFAULT 0,
        extraction_meta_json JSON NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        UNIQUE KEY UQ_DIM_ROW_REF (plan_version_id, ref),
        KEY IDX_DIM_ROW_VERSION (plan_version_id),
        KEY IDX_DIM_ROW_VERSION_SORT (plan_version_id, sort_index),
        CONSTRAINT FK_DIM_ROW_VERSION FOREIGN KEY (plan_version_id)
          REFERENCES job_dimensional_plan_versions (id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE job_dimensional_click_regions (
        id INT NOT NULL AUTO_INCREMENT,
        plan_version_id INT NOT NULL,
        plan_row_id INT NULL,
        page INT NOT NULL,
        rect_x DECIMAL(12,4) NOT NULL,
        rect_y DECIMAL(12,4) NOT NULL,
        rect_width DECIMAL(12,4) NOT NULL,
        rect_height DECIMAL(12,4) NOT NULL,
        purpose VARCHAR(120) NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY IDX_DIM_CLICK_VERSION (plan_version_id),
        CONSTRAINT FK_DIM_CLICK_VERSION FOREIGN KEY (plan_version_id)
          REFERENCES job_dimensional_plan_versions (id) ON DELETE CASCADE,
        CONSTRAINT FK_DIM_CLICK_ROW FOREIGN KEY (plan_row_id)
          REFERENCES job_dimensional_plan_rows (id) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE job_dimensional_extraction_runs (
        id INT NOT NULL AUTO_INCREMENT,
        plan_version_id INT NOT NULL,
        status ENUM('pending','running','completed','failed') NOT NULL DEFAULT 'pending',
        mode ENUM('text_layer','ocr_whole','click_ocr') NOT NULL,
        dpi INT NULL,
        drawing_page INT NULL,
        stats_json JSON NULL,
        log_json JSON NULL,
        started_at DATETIME(6) NULL,
        completed_at DATETIME(6) NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        KEY IDX_DIM_EXTRACT_VERSION (plan_version_id),
        KEY IDX_DIM_EXTRACT_STATUS (status),
        CONSTRAINT FK_DIM_EXTRACT_VERSION FOREIGN KEY (plan_version_id)
          REFERENCES job_dimensional_plan_versions (id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("job_dimensional_extraction_runs")) {
      await queryRunner.query(`DROP TABLE job_dimensional_extraction_runs`);
    }
    if (await queryRunner.hasTable("job_dimensional_click_regions")) {
      await queryRunner.query(`DROP TABLE job_dimensional_click_regions`);
    }
    if (await queryRunner.hasTable("job_dimensional_plan_rows")) {
      await queryRunner.query(`DROP TABLE job_dimensional_plan_rows`);
    }
    if (await queryRunner.hasTable("job_dimensional_plan_versions")) {
      await queryRunner.query(`DROP TABLE job_dimensional_plan_versions`);
    }
    if (await queryRunner.hasTable("job_dimensional_plans")) {
      await queryRunner.query(`DROP TABLE job_dimensional_plans`);
    }
  }
}
