import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInvoiceRevisionNo1837500000000 implements MigrationInterface {
  name = "AddInvoiceRevisionNo1837500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`invoices\` ADD \`revision_no\` varchar(16) NULL DEFAULT '01'`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`invoices\` DROP COLUMN \`revision_no\``);
  }
}
