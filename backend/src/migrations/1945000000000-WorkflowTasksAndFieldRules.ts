import { MigrationInterface, QueryRunner } from "typeorm";

/** Field-level tag rules with warn/lock, plus a real table for workflow tasks. */
export class WorkflowTasksAndFieldRules1945000000000 implements MigrationInterface {
  name = "WorkflowTasksAndFieldRules1945000000000";

  private async hasIndex(q: QueryRunner, table: string, index: string): Promise<boolean> {
    const rows = await q.query(
      `SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ? LIMIT 1`,
      [table, index]
    );
    return rows.length > 0;
  }

  public async up(q: QueryRunner): Promise<void> {
    if (!(await q.hasColumn("entity_section_tag_rules", "field_key"))) {
      await q.query(
        "ALTER TABLE `entity_section_tag_rules` ADD COLUMN `field_key` varchar(100) NOT NULL DEFAULT '' AFTER `section_key`"
      );
    }
    if (!(await q.hasColumn("entity_section_tag_rules", "enforcement_mode"))) {
      await q.query(
        "ALTER TABLE `entity_section_tag_rules` ADD COLUMN `enforcement_mode` varchar(16) NOT NULL DEFAULT 'warn' AFTER `field_key`"
      );
    }
    if (!(await this.hasIndex(q, "entity_section_tag_rules", "UQ_estr_target_tag"))) {
      await q.query(
        "ALTER TABLE `entity_section_tag_rules` ADD UNIQUE INDEX `UQ_estr_target_tag` (`entity_type`, `section_key`, `field_key`, `required_tag_id`)"
      );
    }
    for (const old of ["IDX_estr_entity_section_tag", "IDX_estr_entity_section"]) {
      if (await this.hasIndex(q, "entity_section_tag_rules", old)) {
        await q.query(`ALTER TABLE \`entity_section_tag_rules\` DROP INDEX \`${old}\``);
      }
    }

    if (!(await q.hasColumn("record_edit_history", "field_key"))) {
      await q.query("ALTER TABLE `record_edit_history` ADD COLUMN `field_key` varchar(100) NULL");
    }

    await q.query(`
      CREATE TABLE IF NOT EXISTS \`workflow_tasks\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`entity_type\` varchar(50) NOT NULL,
        \`entity_id\` int NOT NULL,
        \`section_key\` varchar(100) NOT NULL,
        \`field_key\` varchar(100) NOT NULL DEFAULT '',
        \`tag_id\` int NOT NULL,
        \`assignee_id\` int NULL,
        \`status\` varchar(20) NOT NULL DEFAULT 'pending',
        \`entity_label\` varchar(255) NULL,
        \`entity_subtitle\` varchar(255) NULL,
        \`missing_fields\` json NULL,
        \`completed_manually\` tinyint NOT NULL DEFAULT 0,
        \`created_by\` int NULL,
        \`passed_by\` int NULL,
        \`pass_note\` varchar(500) NULL,
        \`assigned_at\` datetime NOT NULL,
        \`notified_at\` datetime NULL,
        \`completed_at\` datetime NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_workflow_tasks_target\` (\`entity_type\`, \`entity_id\`, \`section_key\`, \`field_key\`),
        KEY \`IDX_workflow_tasks_assignee\` (\`assignee_id\`, \`status\`),
        KEY \`IDX_workflow_tasks_tag\` (\`tag_id\`, \`status\`),
        CONSTRAINT \`FK_workflow_tasks_tag\` FOREIGN KEY (\`tag_id\`) REFERENCES \`workflow_tags\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_workflow_tasks_assignee\` FOREIGN KEY (\`assignee_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);

    await q.query(`
      CREATE TABLE IF NOT EXISTS \`workflow_task_events\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`task_id\` int NOT NULL,
        \`action\` varchar(20) NOT NULL,
        \`actor_id\` int NULL,
        \`from_user_id\` int NULL,
        \`to_user_id\` int NULL,
        \`note\` varchar(500) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        KEY \`IDX_workflow_task_events_task\` (\`task_id\`),
        CONSTRAINT \`FK_workflow_task_events_task\` FOREIGN KEY (\`task_id\`) REFERENCES \`workflow_tasks\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query("DROP TABLE IF EXISTS `workflow_task_events`");
    await q.query("DROP TABLE IF EXISTS `workflow_tasks`");
    if (await q.hasColumn("record_edit_history", "field_key")) {
      await q.query("ALTER TABLE `record_edit_history` DROP COLUMN `field_key`");
    }
    if (await q.hasColumn("entity_section_tag_rules", "field_key")) {
      // Field rules cannot be expressed by the old index.
      await q.query("DELETE FROM `entity_section_tag_rules` WHERE `field_key` <> ''");
      await q.query(
        "ALTER TABLE `entity_section_tag_rules` ADD UNIQUE INDEX `IDX_estr_entity_section_tag` (`entity_type`, `section_key`, `required_tag_id`)"
      );
      await q.query("ALTER TABLE `entity_section_tag_rules` DROP INDEX `UQ_estr_target_tag`");
      await q.query("ALTER TABLE `entity_section_tag_rules` DROP COLUMN `enforcement_mode`, DROP COLUMN `field_key`");
    }
  }
}
