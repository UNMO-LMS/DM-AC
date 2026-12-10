import { MigrationInterface, QueryRunner } from "typeorm";

export class RenameGrnPrefixToLot1776200000000 implements MigrationInterface {
  name = "RenameGrnPrefixToLot1776200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Only change the prefix text, keep the rest of the identifier intact.
    // Examples:
    // - "GRN-00012" -> "LOT-00012"
    // - "GRN-34-17123456789" -> "LOT-34-17123456789"
    // - "GRN 00012" -> "LOT 00012"
    await queryRunner.query(`
      UPDATE goods_receipts
      SET grn_number = CONCAT('LOT', SUBSTRING(grn_number, 4))
      WHERE grn_number LIKE 'GRN%';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE goods_receipts
      SET grn_number = CONCAT('GRN', SUBSTRING(grn_number, 4))
      WHERE grn_number LIKE 'LOT%';
    `);
  }
}

