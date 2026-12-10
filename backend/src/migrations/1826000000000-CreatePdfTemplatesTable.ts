import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePdfTemplatesTable1826000000000 implements MigrationInterface {
  name = "CreatePdfTemplatesTable1826000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`pdf_templates\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`pdfType\` varchar(64) NOT NULL,
        \`name\` varchar(128) NOT NULL,
        \`title\` varchar(128) NOT NULL DEFAULT '',
        \`subtitle\` varchar(255) NOT NULL DEFAULT '',
        \`docCode\` varchar(64) NOT NULL DEFAULT '',
        \`primaryColor\` varchar(32) NOT NULL DEFAULT '#BF0B1B',
        \`secondaryColor\` varchar(32) NOT NULL DEFAULT '#F3D0D3',
        \`fontFamily\` varchar(64) NOT NULL DEFAULT '"Inter", Arial, sans-serif',
        \`fontSize\` varchar(32) NOT NULL DEFAULT '11px',
        \`headerConfig\` json NULL,
        \`infoFieldsConfig\` json NULL,
        \`tableColumnsConfig\` json NULL,
        \`totalsConfig\` json NULL,
        \`termsAndConditions\` text NULL,
        \`footerNotes\` text NULL,
        \`customCss\` text NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_pdf_templates_type\` (\`pdfType\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`pdf_templates\``);
  }
}
