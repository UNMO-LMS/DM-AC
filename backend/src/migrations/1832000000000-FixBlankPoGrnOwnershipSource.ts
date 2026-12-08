import { MigrationInterface, QueryRunner } from "typeorm";

export class FixBlankPoGrnOwnershipSource1832000000000 implements MigrationInterface {
  name = "FixBlankPoGrnOwnershipSource1832000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const receiptColumns = await queryRunner.query(
      "SHOW COLUMNS FROM goods_receipt_items LIKE 'ownership_source'"
    );
    if (receiptColumns.length === 0) return;

    await queryRunner.query(`
      UPDATE goods_receipt_items gri
      INNER JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
      INNER JOIN purchase_orders po ON po.id = gr.po_id
      SET gri.ownership_source = 'blank_po_replacement'
      WHERE po.customer_id IS NOT NULL
        AND po.vendor_id IS NULL
        AND COALESCE(gri.ownership_source, 'customer_free_issue') != 'blank_po_replacement'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    /* ownership_source values are corrected data — no safe automatic rollback */
  }
}
