import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateEstimationSessions1900000000000 implements MigrationInterface {
  name = "CreateEstimationSessions1900000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`estimation_sessions\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` int NOT NULL,
        \`file_name\` varchar(255) NULL,
        \`file_path\` varchar(512) NULL,
        \`file_mime\` varchar(100) NULL,
        \`file_size\` int NULL,
        \`item_name\` varchar(255) NULL,
        \`specification\` text NULL,
        \`quantity\` int NOT NULL DEFAULT 1,
        \`material\` varchar(120) NULL,
        \`grade\` varchar(120) NULL,
        \`extraction\` json NULL,
        \`extraction_confirmed\` tinyint NOT NULL DEFAULT 0,
        \`confirmed_fields\` json NULL,
        \`proposed_bom\` json NULL,
        \`proposed_routing\` json NULL,
        \`cost_result\` json NULL,
        \`chat_messages\` json NULL,
        \`status\` varchar(40) NOT NULL DEFAULT 'draft',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_estimation_sessions_user\` (\`user_id\`),
        CONSTRAINT \`FK_estimation_sessions_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`estimation_sessions\``);
  }
}
