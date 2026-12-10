import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Xero/QB UUIDs were stored in quote_ref, vendorCode, and customerCode.
 * Those IDs live on xero_po_id / AccountingEntityMap. Clear them from
 * user-facing fields so they no longer appear on PO forms or PDFs.
 *
 * Production columns are camelCase (`vendorCode` / `customerCode`), not snake_case.
 */
export class ClearXeroIdsFromUserFacingFields1817000000000 implements MigrationInterface {
  name = "ClearXeroIdsFromUserFacingFields1817000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await this.hasColumn(queryRunner, "purchase_orders", "quote_ref")) {
      await queryRunner.query(`
        UPDATE \`purchase_orders\`
        SET \`quote_ref\` = NULL
        WHERE \`quote_ref\` REGEXP '^(XERO-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|QB-[0-9]+)(-[0-9]+)?$'
      `);
    }

    const vendorCodeCol = await this.firstExistingColumn(queryRunner, "vendors", [
      "vendorCode",
      "vendor_code",
    ]);
    if (vendorCodeCol) {
      await queryRunner.query(`
        UPDATE \`vendors\`
        SET \`${vendorCodeCol}\` = CONCAT('VEND-', \`id\`)
        WHERE \`${vendorCodeCol}\` REGEXP '^(XERO-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|QB-[0-9]+)(-[0-9]+)?$'
      `);
    }

    const customerCodeCol = await this.firstExistingColumn(queryRunner, "customers", [
      "customerCode",
      "customer_code",
    ]);
    if (customerCodeCol) {
      await queryRunner.query(`
        UPDATE \`customers\`
        SET \`${customerCodeCol}\` = CONCAT('CUST-', \`id\`)
        WHERE \`${customerCodeCol}\` REGEXP '^(XERO-[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|QB-[0-9]+)(-[0-9]+)?$'
      `);
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Non-reversible: original Xero UUIDs in quote_ref / codes are not reconstructed.
  }

  private async hasColumn(
    queryRunner: QueryRunner,
    table: string,
    column: string
  ): Promise<boolean> {
    const rows: Array<{ cnt: number | string }> = await queryRunner.query(
      `
        SELECT COUNT(*) AS cnt
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = ?
          AND COLUMN_NAME = ?
      `,
      [table, column]
    );
    return Number(rows?.[0]?.cnt || 0) > 0;
  }

  private async firstExistingColumn(
    queryRunner: QueryRunner,
    table: string,
    columns: string[]
  ): Promise<string | null> {
    for (const column of columns) {
      if (await this.hasColumn(queryRunner, table, column)) return column;
    }
    return null;
  }
}
