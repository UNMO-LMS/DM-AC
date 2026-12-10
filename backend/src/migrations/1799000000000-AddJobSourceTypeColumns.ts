import { MigrationInterface, QueryRunner } from "typeorm";

export class AddJobSourceTypeColumns1799000000000 implements MigrationInterface {
  name = "AddJobSourceTypeColumns1799000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const addColumnIfMissing = async (column: string, ddl: string) => {
      const rows = await queryRunner.query(`
        SHOW COLUMNS FROM sales_order_item_jobs LIKE '${column}'
      `);
      if (!rows.length) {
        await queryRunner.query(`ALTER TABLE sales_order_item_jobs ADD COLUMN ${ddl}`);
      }
    };

    await addColumnIfMissing(
      "source_type",
      "`source_type` VARCHAR(40) NOT NULL DEFAULT 'standard_manufacture'"
    );
    await addColumnIfMissing(
      "subcontract_material_provided",
      "`subcontract_material_provided` TINYINT(1) NULL DEFAULT NULL"
    );
    await addColumnIfMissing(
      "free_issue_expected_date",
      "`free_issue_expected_date` DATE NULL DEFAULT NULL"
    );
    await addColumnIfMissing(
      "free_issue_received_date",
      "`free_issue_received_date` DATE NULL DEFAULT NULL"
    );

    // Backfill from SO line flags + job flags / notes
    await queryRunner.query(`
      UPDATE sales_order_item_jobs j
      LEFT JOIN sales_order_items i ON i.id = j.sales_order_item_id
      SET j.source_type = CASE
        WHEN j.is_fully_subcontracted = 1
          OR LOWER(COALESCE(j.status, '')) LIKE '%subcontract%'
          OR LOWER(COALESCE(j.job_notes, '')) LIKE '%fully subcontracted%'
          THEN 'subcontract_full'
        WHEN i.free_issue = 1 THEN 'free_issue'
        WHEN i.fulfillment_mode = 'STOCK_RESERVED'
          OR (COALESCE(i.reserve_qty, 0) > 0 AND COALESCE(i.reserve_qty, 0) >= COALESCE(i.quantity, 0) AND COALESCE(i.quantity, 0) > 0)
          OR LOWER(COALESCE(j.job_notes, '')) LIKE '%fulfilled using warehouse stock%'
          OR LOWER(COALESCE(j.job_notes, '')) LIKE '%completed via stock fulfillment%'
          THEN 'reserved'
        WHEN i.fulfillment_mode = 'PARTIAL_STOCK'
          OR (COALESCE(i.reserve_qty, 0) > 0 AND COALESCE(i.reserve_qty, 0) < COALESCE(i.quantity, 0))
          THEN 'reserved_partial'
        ELSE 'standard_manufacture'
      END
      WHERE j.parent_job_id IS NULL
    `);

    await queryRunner.query(`
      UPDATE sales_order_item_jobs j
      LEFT JOIN sales_order_items i ON i.id = j.sales_order_item_id
      SET
        j.free_issue_expected_date = COALESCE(j.free_issue_expected_date, i.free_issue_eta),
        j.subcontract_material_provided = CASE
          WHEN j.source_type = 'subcontract_full' AND j.resources_allocated = 1 THEN 1
          WHEN j.source_type = 'subcontract_full'
            AND LOWER(COALESCE(j.job_notes, '')) LIKE '%materials remain allocated%' THEN 1
          WHEN j.source_type = 'subcontract_full'
            AND LOWER(COALESCE(j.job_notes, '')) LIKE '%no materials were issued%' THEN 0
          WHEN j.source_type = 'subcontract_full'
            AND LOWER(COALESCE(j.job_notes, '')) LIKE '%materials returned to warehouse%' THEN 0
          ELSE j.subcontract_material_provided
        END
      WHERE j.parent_job_id IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const col of [
      "free_issue_received_date",
      "free_issue_expected_date",
      "subcontract_material_provided",
      "source_type",
    ]) {
      const rows = await queryRunner.query(`
        SHOW COLUMNS FROM sales_order_item_jobs LIKE '${col}'
      `);
      if (rows.length) {
        await queryRunner.query(`ALTER TABLE sales_order_item_jobs DROP COLUMN \`${col}\``);
      }
    }
  }
}
