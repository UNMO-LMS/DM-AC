import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Adds Milling machine to the machines table for use in routing operations.
 * Safe to run on live: inserts only if Milling does not already exist.
 */
export class AddMillingMachine1772800000000 implements MigrationInterface {
  name = "AddMillingMachine1772800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Insert Milling machine if not exists (by name or code)
    await queryRunner.query(`
      INSERT INTO \`machines\` (name, code, machine_type, category, status, is_active, setup_time_minutes)
      SELECT 'Milling', 'MILL', 'Milling', 'machine', 'active', 1, 0
      FROM DUAL
      WHERE NOT EXISTS (SELECT 1 FROM \`machines\` WHERE LOWER(name) = 'milling' OR code = 'MILL')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Optional: remove Milling if it was added by this migration
    await queryRunner.query(`
      DELETE FROM \`machines\` WHERE name = 'Milling' AND code = 'MILL'
    `);
  }
}
