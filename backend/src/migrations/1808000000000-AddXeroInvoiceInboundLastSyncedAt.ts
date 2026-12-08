import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddXeroInvoiceInboundLastSyncedAt1808000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("xero_connections");
    if (!table?.findColumnByName("invoice_inbound_last_synced_at")) {
      await queryRunner.addColumn(
        "xero_connections",
        new TableColumn({
          name: "invoice_inbound_last_synced_at",
          type: "datetime",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("xero_connections");
    if (table?.findColumnByName("invoice_inbound_last_synced_at")) {
      await queryRunner.dropColumn("xero_connections", "invoice_inbound_last_synced_at");
    }
  }
}
