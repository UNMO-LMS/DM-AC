import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateJobNcrs1944000000000 implements MigrationInterface {
  name = "CreateJobNcrs1944000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("job_ncrs")) return;

    await queryRunner.query(`
      CREATE TABLE \`job_ncrs\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`job_id\` int NOT NULL,
        \`ncr_no\` varchar(32) NOT NULL,
        \`ncr_type\` varchar(64) NOT NULL DEFAULT 'Internal',
        \`rma_sdr_no\` varchar(255) NULL,
        \`raised_by\` varchar(255) NULL,
        \`raised_by_user_id\` int NULL,
        \`raised_date\` varchar(32) NULL,
        \`customer_ncr_no\` varchar(128) NULL,
        \`job_no\` varchar(64) NULL,
        \`part_drg_no\` text NULL,
        \`part_description\` text NULL,
        \`customer\` varchar(255) NULL,
        \`customer_po\` varchar(128) NULL,
        \`customer_contact\` varchar(255) NULL,
        \`quantity_affected\` varchar(64) NULL,
        \`nc_class\` varchar(128) NULL,
        \`quantity_in_batch\` varchar(64) NULL,
        \`detailed_description\` text NULL,
        \`containment_actions\` text NULL,
        \`root_causes\` text NULL,
        \`corrective_actions\` text NULL,
        \`verification_name\` varchar(255) NULL,
        \`verification_date\` varchar(32) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_job_ncrs_ncr_no\` (\`ncr_no\`),
        KEY \`idx_job_ncrs_job_id\` (\`job_id\`),
        CONSTRAINT \`FK_job_ncrs_job\` FOREIGN KEY (\`job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_job_ncrs_raised_by\` FOREIGN KEY (\`raised_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("job_ncrs"))) return;
    await queryRunner.query(`DROP TABLE \`job_ncrs\``);
  }
}