import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddXeroPoInboundLastSyncedAt1806000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("xero_connections");
    if (!table?.findColumnByName("po_inbound_last_synced_at")) {
      await queryRunner.addColumn(
        "xero_connections",
        new TableColumn({
          name: "po_inbound_last_synced_at",
          type: "datetime",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("xero_connections");
    if (table?.findColumnByName("po_inbound_last_synced_at")) {
      await queryRunner.dropColumn("xero_connections", "po_inbound_last_synced_at");
    }
  }
}
