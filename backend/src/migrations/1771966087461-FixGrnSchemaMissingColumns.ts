import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class FixGrnSchemaMissingColumns1771966087461 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Fix goods_receipts
        const goodsReceiptsTable = await queryRunner.getTable("goods_receipts");
        if (goodsReceiptsTable) {
            if (!goodsReceiptsTable.findColumnByName("attachments")) {
                await queryRunner.addColumn("goods_receipts", new TableColumn({
                    name: "attachments",
                    type: "text",
                    isNullable: true,
                }));
            }
        }

        // Fix goods_receipt_items
        const goodsReceiptItemsTable = await queryRunner.getTable("goods_receipt_items");
        if (goodsReceiptItemsTable) {
            // Rename purchase_order_item_id to po_item_id if it exists
            const oldPoCol = goodsReceiptItemsTable.findColumnByName("purchase_order_item_id");
            if (oldPoCol) {
                await queryRunner.renameColumn("goods_receipt_items", "purchase_order_item_id", "po_item_id");
            }

            if (!goodsReceiptItemsTable.findColumnByName("item_id")) {
                await queryRunner.addColumn("goods_receipt_items", new TableColumn({
                    name: "item_id",
                    type: "int",
                    isNullable: true,
                }));
            }

            if (!goodsReceiptItemsTable.findColumnByName("ordered_qty")) {
                await queryRunner.addColumn("goods_receipt_items", new TableColumn({
                    name: "ordered_qty",
                    type: "int",
                    default: 0,
                }));
            }

            // check issue_notes (might be comments)
            if (goodsReceiptItemsTable.findColumnByName("comments") && !goodsReceiptItemsTable.findColumnByName("issue_notes")) {
                await queryRunner.renameColumn("goods_receipt_items", "comments", "issue_notes");
            } else if (!goodsReceiptItemsTable.findColumnByName("issue_notes")) {
                await queryRunner.addColumn("goods_receipt_items", new TableColumn({
                    name: "issue_notes",
                    type: "text",
                    isNullable: true,
                }));
            }

            if (!goodsReceiptItemsTable.findColumnByName("expected_remaining_date")) {
                await queryRunner.addColumn("goods_receipt_items", new TableColumn({
                    name: "expected_remaining_date",
                    type: "date",
                    isNullable: true,
                }));
            }

            if (!goodsReceiptItemsTable.findColumnByName("attachments")) {
                await queryRunner.addColumn("goods_receipt_items", new TableColumn({
                    name: "attachments",
                    type: "text",
                    isNullable: true,
                }));
            }
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Usually, we would drop columns here, but for safety in production, we can leave it empty or implement carefully.
        // Given this is a fix for missing columns, dropping them might lose data if they were partially used.
    }

}
