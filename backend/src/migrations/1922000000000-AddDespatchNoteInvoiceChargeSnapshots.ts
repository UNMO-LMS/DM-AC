import { MigrationInterface, QueryRunner } from "typeorm";

/** Issue 2: snapshot shipping/cert/discount on despatch_notes at invoice confirm. NULL = legacy recompute. */
export class AddDespatchNoteInvoiceChargeSnapshots1922000000000 implements MigrationInterface {
  name = "AddDespatchNoteInvoiceChargeSnapshots1922000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = "despatch_notes";
    const adds: Array<[string, string]> = [
      ["resolved_shipping_amount", "decimal(14,2) NULL"],
      ["resolved_certifications_amount", "decimal(14,2) NULL"],
      ["resolved_discount_amount", "decimal(14,2) NULL"],
      ["invoice_charges_confirmed_at", "datetime NULL"],
      ["invoice_charges_confirmed_by_user_id", "int NULL"],
    ];
    for (const [col, ddl] of adds) {
      const rows = await queryRunner.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [table, col]
      );
      if (!Array.isArray(rows) || rows.length === 0) {
        await queryRunner.query(`ALTER TABLE \`${table}\` ADD \`${col}\` ${ddl}`);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const col of [
      "invoice_charges_confirmed_by_user_id",
      "invoice_charges_confirmed_at",
      "resolved_discount_amount",
      "resolved_certifications_amount",
      "resolved_shipping_amount",
    ]) {
      await queryRunner.query(`ALTER TABLE \`despatch_notes\` DROP COLUMN \`${col}\``).catch(() => {});
    }
  }
}
