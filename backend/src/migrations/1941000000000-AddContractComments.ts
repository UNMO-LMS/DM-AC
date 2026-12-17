import { MigrationInterface, QueryRunner } from "typeorm";

export class AddContractComments1941000000000 implements MigrationInterface {
  name = "AddContractComments1941000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("contract_comments")) return;

    await queryRunner.query(`
      CREATE TABLE \`contract_comments\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`commentText\` text NOT NULL,
        \`attachmentPath\` varchar(500) NULL,
        \`attachmentName\` varchar(255) NULL,
        \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`contractId\` int NULL,
        \`userId\` int NULL,
        \`parentCommentId\` int NULL,
        PRIMARY KEY (\`id\`),
        KEY \`IDX_contract_comments_contract\` (\`contractId\`)
      ) ENGINE=InnoDB
    `);

    await queryRunner.query(`
      ALTER TABLE \`contract_comments\`
      ADD CONSTRAINT \`FK_contract_comments_contract\`
      FOREIGN KEY (\`contractId\`) REFERENCES \`contracts\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE \`contract_comments\`
      ADD CONSTRAINT \`FK_contract_comments_user\`
      FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE \`contract_comments\`
      ADD CONSTRAINT \`FK_contract_comments_parent\`
      FOREIGN KEY (\`parentCommentId\`) REFERENCES \`contract_comments\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("contract_comments"))) return;
    await queryRunner.query(`DROP TABLE \`contract_comments\``);
  }
}