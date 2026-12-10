import { MigrationInterface, QueryRunner } from "typeorm";

export class AddJobProductionParts1838100000000 implements MigrationInterface {
  name = "AddJobProductionParts1838100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE \`job_production_parts\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`parent_job_id\` int NOT NULL,
        \`part_label\` varchar(32) NOT NULL,
        \`quantity\` int NOT NULL,
        \`from_operation_job_id\` int NULL,
        \`current_operation_job_id\` int NOT NULL,
        \`status\` varchar(32) NOT NULL DEFAULT 'waiting',
        \`current_assignment_id\` int NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_production_part_parent_job\` (\`parent_job_id\`),
        CONSTRAINT \`FK_production_part_parent_job\` FOREIGN KEY (\`parent_job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_production_part_assignment\` FOREIGN KEY (\`current_assignment_id\`) REFERENCES \`job_schedule_assignments\`(\`id\`) ON DELETE SET NULL
      ) ENGINE=InnoDB
    `);
    await queryRunner.query(`
      ALTER TABLE \`job_schedule_assignments\`
      ADD \`production_part_id\` int NULL
    `);
    await queryRunner.query(`
      ALTER TABLE \`job_schedule_assignments\`
      ADD CONSTRAINT \`FK_assignment_production_part\`
      FOREIGN KEY (\`production_part_id\`) REFERENCES \`job_production_parts\`(\`id\`) ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`job_schedule_assignments\` DROP FOREIGN KEY \`FK_assignment_production_part\``
    );
    await queryRunner.query(
      `ALTER TABLE \`job_schedule_assignments\` DROP COLUMN \`production_part_id\``
    );
    await queryRunner.query(`DROP TABLE \`job_production_parts\``);
  }
}
