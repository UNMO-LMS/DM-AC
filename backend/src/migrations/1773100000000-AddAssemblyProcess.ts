import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Adds Assembly as a process (machine) and operation template.
 * When user clicks Assembly in routing, they see total startup time, runtime, and notes.
 */
export class AddAssemblyProcess1773100000000 implements MigrationInterface {
  name = "AddAssemblyProcess1773100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add Assembly to machines table as a process (if not exists)
    await queryRunner.query(`
      INSERT INTO \`machines\` (name, code, machine_type, category, status, is_active, setup_time_minutes, created_at, updated_at)
      SELECT 'Assembly', 'ASSEMBLY', 'Assembly', 'process', 'active', 1, 0, NOW(), NOW()
      FROM DUAL
      WHERE NOT EXISTS (SELECT 1 FROM \`machines\` WHERE LOWER(name) = 'assembly' OR code = 'ASSEMBLY')
    `);

    // Add Assembly to operation_templates (if not exists)
    await queryRunner.query(`
      INSERT INTO \`operation_templates\` (operation_name, machine_type, default_setup_time_minutes, default_runtime_per_unit_minutes, created_by, is_system_default, created_at, updated_at)
      SELECT 'Assembly', 'Assembly', 0, 0, NULL, 1, NOW(), NOW()
      FROM DUAL
      WHERE NOT EXISTS (SELECT 1 FROM \`operation_templates\` WHERE LOWER(operation_name) = 'assembly')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM \`operation_templates\` WHERE LOWER(operation_name) = 'assembly'
    `);
    await queryRunner.query(`
      DELETE FROM \`machines\` WHERE name = 'Assembly' AND code = 'ASSEMBLY'
    `);
  }
}
