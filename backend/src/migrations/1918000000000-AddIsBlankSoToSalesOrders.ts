import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsBlankSoToSalesOrders1918000000000 implements MigrationInterface {
  name = "AddIsBlankSoToSalesOrders1918000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'sales_orders'
          AND COLUMN_NAME = 'is_blank_so'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists = 0,
        'ALTER TABLE \`sales_orders\` ADD COLUMN \`is_blank_so\` tinyint(1) NOT NULL DEFAULT 0',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);

    await queryRunner.query(`
      UPDATE \`sales_orders\`
      SET \`is_blank_so\` = 0
      WHERE \`is_blank_so\` IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      SET @col_exists := (
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'sales_orders'
          AND COLUMN_NAME = 'is_blank_so'
      )
    `);
    await queryRunner.query(`
      SET @sql := IF(
        @col_exists > 0,
        'ALTER TABLE \`sales_orders\` DROP COLUMN \`is_blank_so\`',
        'SELECT 1'
      )
    `);
    await queryRunner.query(`PREPARE stmt FROM @sql`);
    await queryRunner.query(`EXECUTE stmt`);
    await queryRunner.query(`DEALLOCATE PREPARE stmt`);
  }
}
