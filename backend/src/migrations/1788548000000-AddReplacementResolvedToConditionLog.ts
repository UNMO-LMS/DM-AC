import { MigrationInterface, QueryRunner } from "typeorm";

export class AddReplacementResolvedToConditionLog1788548000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`job_component_condition_logs\` ADD COLUMN \`replacement_resolved\` tinyint(1) NOT NULL DEFAULT 0`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`job_component_condition_logs\` DROP COLUMN \`replacement_resolved\``
    );
  }
}
