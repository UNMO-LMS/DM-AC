import { MigrationInterface, QueryRunner } from "typeorm";

export class RepairFreeIssueInventory1796000000000 implements MigrationInterface {
  name = "RepairFreeIssueInventory1796000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Find all Goods Receipt Items for Free Issue (GRN-FREE-...)
    const grnItems = await queryRunner.query(`
      SELECT gri.id, gri.item_id, gri.received_qty, gri.remaining_qty, gr.grn_number
      FROM goods_receipt_items gri
      INNER JOIN goods_receipts gr ON gri.goods_receipt_id = gr.id
      WHERE gr.grn_number LIKE 'GRN-FREE-%'
    `);

    for (const item of grnItems) {
      const received = Number(item.received_qty || 0);
      const itemId = item.item_id;

      // 2. Set remaining_qty to received_qty if it is null or 0
      if (itemId && received > 0) {
        await queryRunner.query(`
          UPDATE goods_receipt_items 
          SET remaining_qty = ? 
          WHERE id = ?
        `, [received, item.id]);

        // 3. Ensure ItemInventory record exists and add quantity
        const inventories = await queryRunner.query(`
          SELECT id, quantity_on_hand, quantity_available 
          FROM item_inventory 
          WHERE item_id = ? AND location_id IS NULL
        `, [itemId]);

        if (inventories && inventories.length > 0) {
          const invId = inventories[0].id;
          await queryRunner.query(`
            UPDATE item_inventory 
            SET quantity_on_hand = quantity_on_hand + ?, 
                quantity_available = quantity_available + ?, 
                last_transaction_date = NOW() 
            WHERE id = ?
          `, [received, received, invId]);
        } else {
          await queryRunner.query(`
            INSERT INTO item_inventory 
              (item_id, location_id, quantity_on_hand, quantity_available, quantity_reserved, quantity_incoming, quantity_demand, last_transaction_date) 
            VALUES 
              (?, NULL, ?, ?, 0, 0, 0, NOW())
          `, [itemId, received, received]);
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // No-op down migration
  }
}
