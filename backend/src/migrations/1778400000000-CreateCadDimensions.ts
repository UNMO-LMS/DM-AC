import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCadDimensions1778400000000 implements MigrationInterface {
  name = "CreateCadDimensions1778400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS cad_dimensions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        cad_model_id INT NOT NULL,
        type VARCHAR(32) NOT NULL,
        value DECIMAL(14,4) NOT NULL,
        unit VARCHAR(16) NOT NULL DEFAULT 'mm',
        count INT NOT NULL DEFAULT 1,
        location VARCHAR(128) NULL,
        tolerance VARCHAR(64) NULL,
        feature_name VARCHAR(255) NULL,
        source VARCHAR(24) NOT NULL DEFAULT 'geometry',
        meta JSON NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX idx_cad_dimensions_model (cad_model_id),
        INDEX idx_cad_dimensions_type (cad_model_id, type),
        CONSTRAINT fk_cad_dimensions_model
          FOREIGN KEY (cad_model_id) REFERENCES item_cad_models(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS cad_dimensions`);
  }
}
