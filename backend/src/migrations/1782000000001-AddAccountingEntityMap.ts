import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class AddAccountingEntityMap1782000000001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasTable = await queryRunner.hasTable("accounting_entity_map");
    if (hasTable) return;

    await queryRunner.createTable(
      new Table({
        name: "accounting_entity_map",
        columns: [
          { name: "id", type: "int", isPrimary: true, isGenerated: true, generationStrategy: "increment" },
          { name: "provider", type: "enum", enum: ["quickbooks", "xero"] },
          { name: "entity_type", type: "enum", enum: ["item", "vendor", "customer"] },
          { name: "mrp_id", type: "int" },
          { name: "mrp_code", type: "varchar", length: "100", isNullable: true },
          { name: "mrp_name", type: "varchar", length: "255", isNullable: true },
          { name: "external_id", type: "varchar", length: "255" },
          { name: "external_name", type: "varchar", length: "255", isNullable: true },
          { name: "mapped_by", type: "enum", enum: ["auto", "manual"], default: "'manual'" },
          { name: "created_at", type: "datetime", default: "CURRENT_TIMESTAMP" },
          { name: "updated_at", type: "datetime", default: "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" },
        ],
      }),
      true
    );

    await queryRunner.createIndex(
      "accounting_entity_map",
      new TableIndex({
        name: "uq_map",
        columnNames: ["provider", "entity_type", "mrp_id"],
        isUnique: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("accounting_entity_map")) {
      await queryRunner.dropTable("accounting_entity_map");
    }
  }
}
