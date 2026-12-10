import { MigrationInterface, QueryRunner } from "typeorm";

export class DespatchSignatureAndUserTemplates1920000000000 implements MigrationInterface {
  name = "DespatchSignatureAndUserTemplates1920000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`despatch_notes\`
        ADD COLUMN \`signature_kind\` varchar(16) NULL AFTER \`updated_by_name\`,
        ADD COLUMN \`signature_payload\` longtext NULL AFTER \`signature_kind\`,
        ADD COLUMN \`signature_display_name\` varchar(255) NULL AFTER \`signature_payload\`,
        ADD COLUMN \`signed_by_user_id\` int NULL AFTER \`signature_display_name\`,
        ADD COLUMN \`signed_at\` datetime NULL AFTER \`signed_by_user_id\`
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`user_signature_templates\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` int NOT NULL,
        \`label\` varchar(128) NOT NULL,
        \`kind\` varchar(16) NOT NULL,
        \`payload\` longtext NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX \`IDX_USER_SIG_TEMPLATES_USER\` (\`user_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`user_signature_templates\``);
    await queryRunner.query(`
      ALTER TABLE \`despatch_notes\`
        DROP COLUMN \`signed_at\`,
        DROP COLUMN \`signed_by_user_id\`,
        DROP COLUMN \`signature_display_name\`,
        DROP COLUMN \`signature_payload\`,
        DROP COLUMN \`signature_kind\`
    `);
  }
}
