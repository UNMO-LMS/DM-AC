import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Xero contact IDs are UUIDs; codes like XERO-{uuid} need ~41 chars.
 * vendorCode / customerCode were varchar(20) and blocked inbound sync.
 */
export class ExpandVendorAndCustomerCodesForXero1807000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`vendors\`
      MODIFY \`vendorCode\` varchar(64) NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE \`customers\`
      MODIFY \`customerCode\` varchar(64) NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`vendors\`
      MODIFY \`vendorCode\` varchar(20) NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE \`customers\`
      MODIFY \`customerCode\` varchar(20) NOT NULL
    `);
  }
}
