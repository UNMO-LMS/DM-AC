import { MigrationInterface, QueryRunner } from "typeorm";

export class ExpandCustomerNotesToText1935000000000 implements MigrationInterface {
  name = "ExpandCustomerNotesToText1935000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (
      (await queryRunner.hasTable("quotations")) &&
      (await queryRunner.hasColumn("quotations", "customer_notes"))
    ) {
      await queryRunner.query(
        `ALTER TABLE \`quotations\` MODIFY COLUMN \`customer_notes\` TEXT NULL`
      );
    }

    if (
      (await queryRunner.hasTable("sales_orders")) &&
      (await queryRunner.hasColumn("sales_orders", "customer_notes"))
    ) {
      await queryRunner.query(
        `ALTER TABLE \`sales_orders\` MODIFY COLUMN \`customer_notes\` TEXT NULL`
      );
    }
  }

  public async down(): Promise<void> {
    // No-op: shrinking TEXT back to varchar(255) could truncate saved customer notes.
  }
}
