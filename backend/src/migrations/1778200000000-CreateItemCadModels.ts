import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateItemCadModels1778200000000 implements MigrationInterface {
  name = "CreateItemCadModels1778200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS item_cad_models (
        id INT AUTO_INCREMENT PRIMARY KEY,
        item_id INT NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        step_path VARCHAR(512) NOT NULL,
        revision VARCHAR(100) NULL,
        file_size BIGINT NOT NULL DEFAULT 0,
        thumbnail_path VARCHAR(512) NULL,
        uploaded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        uploaded_by INT NULL,
        INDEX idx_item_cad_models_item_id (item_id),
        CONSTRAINT fk_item_cad_models_item
          FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    const rows: { id: number; cad_model: string | null }[] = await queryRunner.query(
      `SELECT id, cad_model FROM items WHERE cad_model IS NOT NULL AND cad_model != '' AND cad_model != 'null'`
    );

    for (const row of rows) {
      let legacy: {
        stepPath?: string;
        fileName?: string;
        uploadedAt?: string;
        uploadedBy?: number;
      } | null = null;
      try {
        legacy = typeof row.cad_model === "string" ? JSON.parse(row.cad_model) : row.cad_model;
      } catch {
        continue;
      }
      if (!legacy?.stepPath) continue;

      const fileName = (legacy.fileName || "model.stp").replace(/'/g, "''");
      const stepPath = legacy.stepPath.replace(/'/g, "''");
      const uploadedAt = legacy.uploadedAt
        ? new Date(legacy.uploadedAt).toISOString().slice(0, 19).replace("T", " ")
        : new Date().toISOString().slice(0, 19).replace("T", " ");
      const uploadedBy = legacy.uploadedBy != null ? Number(legacy.uploadedBy) : "NULL";

      await queryRunner.query(`
        INSERT INTO item_cad_models (item_id, file_name, step_path, file_size, uploaded_at, uploaded_by)
        SELECT ${row.id}, '${fileName}', '${stepPath}', 0, '${uploadedAt}', ${uploadedBy === "NULL" ? "NULL" : uploadedBy}
        FROM DUAL
        WHERE NOT EXISTS (
          SELECT 1 FROM item_cad_models WHERE item_id = ${row.id} AND step_path = '${stepPath}'
        )
      `);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS item_cad_models`);
  }
}
