import { MigrationInterface, QueryRunner } from "typeorm";

export class StockJobsAndFinishedGoodsLots1934000000000 implements MigrationInterface {
  name = "StockJobsAndFinishedGoodsLots1934000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`sales_order_item_jobs\`
      MODIFY COLUMN \`sales_order_item_id\` int NULL
    `);

    await queryRunner.query(`
      SET @col := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'sales_order_item_jobs'
          AND COLUMN_NAME = 'catalog_item_id'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col = 0,
        'ALTER TABLE \`sales_order_item_jobs\` ADD COLUMN \`catalog_item_id\` int NULL',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);

    await queryRunner.query(`
      SET @col := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'sales_order_item_jobs'
          AND COLUMN_NAME = 'job_origin'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col = 0,
        "ALTER TABLE \`sales_order_item_jobs\` ADD COLUMN \`job_origin\` varchar(20) NOT NULL DEFAULT 'sales_order'",
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`finished_goods_lots\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`production_job_id\` int NOT NULL,
        \`item_id\` int NOT NULL,
        \`qty_produced\` int NOT NULL DEFAULT 0,
        \`qty_available\` int NOT NULL DEFAULT 0,
        \`qty_reserved\` int NOT NULL DEFAULT 0,
        \`qty_shipped\` int NOT NULL DEFAULT 0,
        \`posted_at\` datetime NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_fg_lot_item\` (\`item_id\`),
        INDEX \`IDX_fg_lot_job\` (\`production_job_id\`),
        CONSTRAINT \`FK_fg_lot_job\` FOREIGN KEY (\`production_job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_fg_lot_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`items\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`sales_order_item_fg_reservations\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`sales_order_item_id\` int NOT NULL,
        \`finished_goods_lot_id\` int NOT NULL,
        \`quantity\` int NOT NULL,
        \`shipped_at\` datetime NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        INDEX \`IDX_so_fg_res_so_item\` (\`sales_order_item_id\`),
        INDEX \`IDX_so_fg_res_lot\` (\`finished_goods_lot_id\`),
        CONSTRAINT \`FK_so_fg_res_so_item\` FOREIGN KEY (\`sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_so_fg_res_lot\` FOREIGN KEY (\`finished_goods_lot_id\`) REFERENCES \`finished_goods_lots\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    await queryRunner.query(`
      SET @col := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'job_material_allocations'
          AND COLUMN_NAME = 'finished_goods_lot_id'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col = 0,
        'ALTER TABLE \`job_material_allocations\` ADD COLUMN \`finished_goods_lot_id\` int NULL',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);

    // Migrate blank SO jobs → stock jobs
    await queryRunner.query(`
      UPDATE sales_order_item_jobs j
      INNER JOIN sales_order_items soi ON soi.id = j.sales_order_item_id
      INNER JOIN sales_orders so ON so.id = soi.sales_order_id
      SET
        j.job_origin = 'stock',
        j.catalog_item_id = COALESCE(j.catalog_item_id, soi.item_id),
        j.source_type = IF(j.source_type = 'standard_manufacture', 'stock_manufacture', j.source_type)
      WHERE so.is_blank_so = 1
        AND j.parent_job_id IS NULL
    `);

    await queryRunner.query(`
      UPDATE sales_order_item_jobs j
      SET j.job_number = CONCAT('SJ-', LPAD(j.id, 5, '0'))
      WHERE j.job_origin = 'stock'
        AND (j.job_number IS NULL OR j.job_number = '' OR j.job_number NOT LIKE 'SJ-%')
    `);

    // Backfill finished goods lots for completed stock-origin jobs with produced qty
    await queryRunner.query(`
      INSERT INTO finished_goods_lots (
        production_job_id,
        item_id,
        qty_produced,
        qty_available,
        qty_reserved,
        qty_shipped,
        posted_at,
        created_at,
        updated_at
      )
      SELECT
        j.id,
        COALESCE(j.catalog_item_id, soi.item_id),
        GREATEST(0, COALESCE(j.produced_qty, 0)),
        GREATEST(0, COALESCE(j.produced_qty, 0) - COALESCE(j.shipped_qty, 0)),
        0,
        GREATEST(0, COALESCE(j.shipped_qty, 0)),
        COALESCE(j.inventory_posted_at, j.updated_at, NOW()),
        NOW(),
        NOW()
      FROM sales_order_item_jobs j
      LEFT JOIN sales_order_items soi ON soi.id = j.sales_order_item_id
      WHERE j.job_origin = 'stock'
        AND j.parent_job_id IS NULL
        AND j.job_type = 'Production'
        AND COALESCE(j.produced_qty, 0) > 0
        AND COALESCE(j.catalog_item_id, soi.item_id) IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM finished_goods_lots fgl WHERE fgl.production_job_id = j.id
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`sales_order_item_fg_reservations\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`finished_goods_lots\``);
    await queryRunner.query(`
      ALTER TABLE \`job_material_allocations\`
      DROP COLUMN IF EXISTS \`finished_goods_lot_id\`
    `);
    await queryRunner.query(`
      ALTER TABLE \`sales_order_item_jobs\`
      DROP COLUMN IF EXISTS \`job_origin\`,
      DROP COLUMN IF EXISTS \`catalog_item_id\`
    `);
  }
}