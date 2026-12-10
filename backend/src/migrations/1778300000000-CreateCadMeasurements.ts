import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCadMeasurements1778300000000 implements MigrationInterface {
  name = "CreateCadMeasurements1778300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS cad_measurements (
        id INT AUTO_INCREMENT PRIMARY KEY,
        cad_model_id INT NOT NULL,
        mode ENUM('point_to_point') NOT NULL DEFAULT 'point_to_point',
        point1 JSON NOT NULL,
        point2 JSON NOT NULL,
        distance_mm DECIMAL(12,4) NOT NULL,
        measured_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        measured_by INT NULL,
        INDEX idx_cad_measurements_model (cad_model_id),
        CONSTRAINT fk_cad_measurements_model
          FOREIGN KEY (cad_model_id) REFERENCES item_cad_models(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS cad_measurements`);
  }
}
