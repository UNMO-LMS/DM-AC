import { MigrationInterface, QueryRunner } from "typeorm";

export class InvoiceDespatchNoteLink1836000000000 implements MigrationInterface {
  name = "InvoiceDespatchNoteLink1836000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`invoices\` ADD \`despatch_note_id\` int NULL`
    );
    await queryRunner.query(
      `ALTER TABLE \`invoices\` ADD \`shipment_seq\` int NULL`
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`UQ_invoice_despatch_note\` ON \`invoices\` (\`despatch_note_id\`)`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX \`UQ_invoice_despatch_note\` ON \`invoices\``);
    await queryRunner.query(`ALTER TABLE \`invoices\` DROP COLUMN \`shipment_seq\``);
    await queryRunner.query(`ALTER TABLE \`invoices\` DROP COLUMN \`despatch_note_id\``);
  }
}
