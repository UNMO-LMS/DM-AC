import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateWorkflowTagEngine1793000000000 implements MigrationInterface {
  name = "CreateWorkflowTagEngine1793000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`workflow_tags\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`name\` varchar(100) NOT NULL,
        \`description\` varchar(255) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_workflow_tags_name\` (\`name\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`workflow_tag_memberships\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`tag_id\` int NOT NULL,
        \`employee_id\` int NOT NULL,
        \`priority_order\` int NOT NULL DEFAULT 1,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_wtm_tag_employee\` (\`tag_id\`, \`employee_id\`),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_wtm_tag\` FOREIGN KEY (\`tag_id\`) REFERENCES \`workflow_tags\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_wtm_employee\` FOREIGN KEY (\`employee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`entity_section_tag_rules\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`entity_type\` varchar(50) NOT NULL,
        \`section_key\` varchar(100) NOT NULL,
        \`required_tag_id\` int NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_estr_entity_section\` (\`entity_type\`, \`section_key\`),
        PRIMARY KEY (\`id\`),
        CONSTRAINT \`FK_estr_tag\` FOREIGN KEY (\`required_tag_id\`) REFERENCES \`workflow_tags\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`status_transition_rules\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`entity_type\` varchar(50) NOT NULL,
        \`from_status\` varchar(50) NOT NULL,
        \`to_status\` varchar(50) NOT NULL,
        \`completion_strategy_key\` varchar(80) NOT NULL,
        \`strategy_config\` text NULL,
        \`notify_tag_ids\` varchar(255) NULL,
        \`email_template_key\` varchar(100) NULL,
        \`notification_message\` varchar(500) NULL,
        \`is_active\` tinyint NOT NULL DEFAULT 1,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_str_entity_from\` (\`entity_type\`, \`from_status\`)
      ) ENGINE=InnoDB
    `);

    // Extend record_edit_history for tag-violation context
    const cols: Array<{ name: string; ddl: string }> = [
      { name: "section_key", ddl: "ALTER TABLE `record_edit_history` ADD COLUMN `section_key` varchar(100) NULL" },
      { name: "required_tag_id", ddl: "ALTER TABLE `record_edit_history` ADD COLUMN `required_tag_id` int NULL" },
      { name: "was_tag_violation", ddl: "ALTER TABLE `record_edit_history` ADD COLUMN `was_tag_violation` tinyint NOT NULL DEFAULT 0" },
      { name: "summary", ddl: "ALTER TABLE `record_edit_history` ADD COLUMN `summary` varchar(500) NULL" },
    ];
    for (const c of cols) {
      const exists = await queryRunner.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'record_edit_history' AND COLUMN_NAME = ?`,
        [c.name]
      );
      if (!exists?.length) {
        await queryRunner.query(c.ddl);
      }
    }

    // Widen action for status_changed
    try {
      await queryRunner.query(
        `ALTER TABLE \`record_edit_history\` MODIFY COLUMN \`action\` varchar(40) NOT NULL`
      );
    } catch {
      /* already wide enough */
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`status_transition_rules\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`entity_section_tag_rules\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`workflow_tag_memberships\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`workflow_tags\``);
  }
}
