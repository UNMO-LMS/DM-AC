import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds columns that may be missing on live when TypeORM synchronize is off or fails.
 * Safe to run multiple times (checks existence before adding).
 */
export class AddMissingColumnsForLive1770400000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ---------- purchase_orders (PO form / PDF features) ----------
    const poTable = await queryRunner.getTable("purchase_orders");
    if (poTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = poTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("purchase_orders", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("ship_to", { type: "text", isNullable: true });
      await addIfMissing("bill_to", { type: "text", isNullable: true });
      await addIfMissing("lead_time_days", { type: "int", isNullable: true });
      await addIfMissing("quote_ref", { type: "varchar", length: "100", isNullable: true });
      await addIfMissing("required_documentation", { type: "text", isNullable: true });
    }

    // ---------- sales_orders ----------
    const soTable = await queryRunner.getTable("sales_orders");
    if (soTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = soTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("sales_orders", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("shipping_method", { type: "varchar", length: "255", isNullable: true });
      await addIfMissing("attachments", { type: "text", isNullable: true });
    }

    // ---------- sales_order_items (timeline + item_id) ----------
    const soiTable = await queryRunner.getTable("sales_order_items");
    if (soiTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = soiTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("sales_order_items", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("ordered_date", { type: "date", isNullable: true });
      await addIfMissing("production_due_date", { type: "date", isNullable: true });
      await addIfMissing("ship_by_date", { type: "date", isNullable: true });
      await addIfMissing("delivery_due_date", { type: "date", isNullable: true });
      await addIfMissing("estimated_low_priority_date", { type: "date", isNullable: true });
      await addIfMissing("estimated_moderate_priority_date", { type: "date", isNullable: true });
      await addIfMissing("item_id", { type: "int", isNullable: true });
    }

    // ---------- sales_order_item_jobs (extra columns if table exists but columns missing) ----------
    const jobTable = await queryRunner.getTable("sales_order_item_jobs");
    if (jobTable) {
      const addIfMissing = async (name: string, col: Partial<TableColumn>) => {
        const existing = jobTable.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn("sales_order_item_jobs", new TableColumn({ name, ...col } as TableColumn));
        }
      };
      await addIfMissing("job_type", { type: "varchar", length: "50", default: "Scheduling" });
      await addIfMissing("material_cost_actual", { type: "decimal", precision: 10, scale: 2, isNullable: true });
      await addIfMissing("labor_cost_actual", { type: "decimal", precision: 10, scale: 2, isNullable: true });
      await addIfMissing("total_cost_actual", { type: "decimal", precision: 10, scale: 2, isNullable: true });
      await addIfMissing("margin_actual", { type: "decimal", precision: 10, scale: 2, isNullable: true });
      await addIfMissing("resources_allocated", { type: "tinyint", width: 1, default: 0 });
      await addIfMissing("allocation_date", { type: "datetime", isNullable: true });
      await addIfMissing("estimated_setup_time_minutes", { type: "int", isNullable: true });
      await addIfMissing("estimated_runtime_minutes", { type: "int", isNullable: true });
      await addIfMissing("required_machine_type", { type: "varchar", length: "255", isNullable: true });
      await addIfMissing("scheduling_priority", { type: "int", default: 0 });
      await addIfMissing("can_split", { type: "tinyint", width: 1, default: 0 });
      await addIfMissing("earliest_start_date", { type: "date", isNullable: true });
      await addIfMissing("latest_completion_date", { type: "date", isNullable: true });
    }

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
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Optional: drop added columns. Omitted to avoid data loss on rollback.
  }
}
