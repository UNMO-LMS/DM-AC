import { MigrationInterface, QueryRunner } from "typeorm";

export class AddFreeIssueGrnOwnershipAndSequences1830000000000 implements MigrationInterface {
    name = "AddFreeIssueGrnOwnershipAndSequences1830000000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        const customerColumns = await queryRunner.query("SHOW COLUMNS FROM customers LIKE 'free_issue_tag'");
        if (customerColumns.length === 0) {
            await queryRunner.query(
                "ALTER TABLE customers ADD COLUMN free_issue_tag varchar(32) NULL AFTER customerCode"
            );
        }

        const sequenceTables = await queryRunner.query("SHOW TABLES LIKE 'customer_free_issue_sequences'");
        if (sequenceTables.length === 0) {
            await queryRunner.query(`
        CREATE TABLE customer_free_issue_sequences (
          id int NOT NULL AUTO_INCREMENT,
          customer_id int NOT NULL,
          tag varchar(32) NOT NULL,
          next_sequence int NOT NULL DEFAULT 1,
          created_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
          updated_at datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
          PRIMARY KEY (id),
          UNIQUE KEY UQ_customer_free_issue_sequence_customer (customer_id),
          CONSTRAINT FK_customer_free_issue_sequence_customer
            FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
        ) ENGINE=InnoDB
      `);
        }

        const receiptColumns = await queryRunner.query("SHOW COLUMNS FROM goods_receipt_items LIKE 'ownership_source'");
        if (receiptColumns.length === 0) {
            await queryRunner.query(
                "ALTER TABLE goods_receipt_items ADD COLUMN ownership_source varchar(32) NULL AFTER remaining_qty"
            );
            await queryRunner.query(`
        UPDATE goods_receipt_items gri
        INNER JOIN goods_receipts gr ON gr.id = gri.goods_receipt_id
        LEFT JOIN purchase_orders po ON po.id = gr.po_id
        SET gri.ownership_source = CASE
          WHEN gr.grn_number LIKE 'GRN-FREE-%' THEN 'customer_free_issue'
          WHEN po.customer_id IS NOT NULL AND po.vendor_id IS NULL THEN 'blank_po_replacement'
          ELSE 'warehouse'
        END
        WHERE gri.ownership_source IS NULL
      `);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const receiptColumns = await queryRunner.query("SHOW COLUMNS FROM goods_receipt_items LIKE 'ownership_source'");
        if (receiptColumns.length > 0) {
            await queryRunner.query("ALTER TABLE goods_receipt_items DROP COLUMN ownership_source");
        }

        const sequenceTables = await queryRunner.query("SHOW TABLES LIKE 'customer_free_issue_sequences'");
        if (sequenceTables.length > 0) {
            await queryRunner.query("DROP TABLE customer_free_issue_sequences");
        }

        const customerColumns = await queryRunner.query("SHOW COLUMNS FROM customers LIKE 'free_issue_tag'");
        if (customerColumns.length > 0) {
            await queryRunner.query("ALTER TABLE customers DROP COLUMN free_issue_tag");
        }
    }
}
