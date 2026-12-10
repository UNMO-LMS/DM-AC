import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds routing_notes & bom_notes to items table, and
 * assigned_machinist_id & assigned_machinist_name to routing table.
 */
export class AddRoutingBomNotesAndMachinistAssignment1819000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ---------- items (routing_notes & bom_notes) ----------
    const itemTable = await queryRunner.getTable("items");
    if (itemTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = itemTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("items", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("routing_notes", { type: "text", isNullable: true });
      await addIfMissing("bom_notes", { type: "text", isNullable: true });
    }

    // ---------- routing (assigned_machinist_id & assigned_machinist_name) ----------
    const routingTable = await queryRunner.getTable("routing");
    if (routingTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = routingTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("routing", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("assigned_machinist_id", { type: "int", isNullable: true });
      await addIfMissing("assigned_machinist_name", { type: "varchar", length: "255", isNullable: true });
    }

    // ---------- sales_order_items (lead_time) ----------
    const soiTable = await queryRunner.getTable("sales_order_items");
    if (soiTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = soiTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("sales_order_items", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("lead_time", { type: "varchar", length: "100", isNullable: true });
    }
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Omitted to prevent accidental data loss on rollback.
  }
}
