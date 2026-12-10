import { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePurchaseOrderItemEditHistory1837400000000 implements MigrationInterface {
  name = "CreatePurchaseOrderItemEditHistory1837400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS purchase_order_item_edit_history (
        id INT NOT NULL AUTO_INCREMENT,
        po_id INT NOT NULL,
        version_group_id VARCHAR(36) NOT NULL,
        po_item_id INT NULL,
        item_title VARCHAR(255) NULL,
        change_type VARCHAR(20) NOT NULL,
        field_name VARCHAR(64) NULL,
        old_value TEXT NULL,
        new_value TEXT NULL,
        updated_by VARCHAR(255) NULL,
        updated_by_user_id INT NULL,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (id),
        INDEX idx_po_item_hist_po (po_id),
        INDEX idx_po_item_hist_version (version_group_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS purchase_order_item_edit_history`);
  }
}
