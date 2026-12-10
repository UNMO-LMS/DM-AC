import { MigrationInterface, QueryRunner } from "typeorm";

export class WorkflowTagTypesAndDocumentTags1814000000000 implements MigrationInterface {
  name = "WorkflowTagTypesAndDocumentTags1814000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const tagCols = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'workflow_tags'`
    );
    const existing = new Set((tagCols || []).map((r: { COLUMN_NAME: string }) => r.COLUMN_NAME));

    if (!existing.has("tag_type")) {
      await queryRunner.query(`
        ALTER TABLE \`workflow_tags\`
          ADD COLUMN \`tag_type\` ENUM('machine', 'process', 'other') NOT NULL DEFAULT 'other'
      `);
    }
    if (!existing.has("resource_id")) {
      await queryRunner.query(`
        ALTER TABLE \`workflow_tags\`
          ADD COLUMN \`resource_id\` int NULL
      `);
    }

    const fkExists = await queryRunner.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'workflow_tags'
        AND CONSTRAINT_NAME = 'FK_workflow_tags_resource'
    `);
    if (!fkExists?.length) {
      await queryRunner.query(`
        ALTER TABLE \`workflow_tags\`
          ADD CONSTRAINT \`FK_workflow_tags_resource\`
          FOREIGN KEY (\`resource_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE SET NULL
      `);
    }

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`document_workflow_tags\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`entity_type\` varchar(50) NOT NULL,
        \`entity_id\` int NOT NULL,
        \`tag_id\` int NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`created_by\` int NULL,
        UNIQUE INDEX \`IDX_dwt_entity_tag\` (\`entity_type\`, \`entity_id\`, \`tag_id\`),
        INDEX \`IDX_dwt_entity\` (\`entity_type\`, \`entity_id\`),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_dwt_tag\` FOREIGN KEY (\`tag_id\`) REFERENCES \`workflow_tags\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`document_workflow_tags\``);

    const fkExists = await queryRunner.query(`
      SELECT CONSTRAINT_NAME FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'workflow_tags'
        AND CONSTRAINT_NAME = 'FK_workflow_tags_resource'
    `);
    if (fkExists?.length) {
      await queryRunner.query(`ALTER TABLE \`workflow_tags\` DROP FOREIGN KEY \`FK_workflow_tags_resource\``);
    }

    const tagCols = await queryRunner.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'workflow_tags'`
    );
    const existing = new Set((tagCols || []).map((r: { COLUMN_NAME: string }) => r.COLUMN_NAME));
    if (existing.has("resource_id")) {
      await queryRunner.query(`ALTER TABLE \`workflow_tags\` DROP COLUMN \`resource_id\``);
    }
    if (existing.has("tag_type")) {
      await queryRunner.query(`ALTER TABLE \`workflow_tags\` DROP COLUMN \`tag_type\``);
    }
  }
}
