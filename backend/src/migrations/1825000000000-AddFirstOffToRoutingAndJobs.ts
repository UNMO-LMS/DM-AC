import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds first-off fields (required, duration, cost, status, approvals/rejections, notes)
 * to routing, sales_order_item_jobs, and job_schedule_assignments tables.
 */
export class AddFirstOffToRoutingAndJobs1825000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Helper to safely add column if missing
    const addIfMissing = async (tableName: string, name: string, col: Partial<TableColumn>) => {
      const table = await queryRunner.getTable(tableName);
      if (table) {
        const existing = table.findColumnByName(name);
        if (!existing) {
          await queryRunner.addColumn(tableName, new TableColumn({ name, ...col } as TableColumn));
        }
      }
    };

    // 1. ---------- routing ----------
    await addIfMissing("routing", "first_off_required", { type: "tinyint", default: 0 });
    await addIfMissing("routing", "first_off_duration_minutes", { type: "decimal", precision: 10, scale: 2, default: 0 });
    await addIfMissing("routing", "first_off_cost", { type: "decimal", precision: 12, scale: 2, default: 0 });

    // 2. ---------- sales_order_item_jobs ----------
    await addIfMissing("sales_order_item_jobs", "first_off_required", { type: "tinyint", default: 0 });
    await addIfMissing("sales_order_item_jobs", "first_off_duration_minutes", { type: "decimal", precision: 10, scale: 2, default: 0 });
    await addIfMissing("sales_order_item_jobs", "first_off_cost", { type: "decimal", precision: 12, scale: 2, default: 0 });

    // 3. ---------- job_schedule_assignments ----------
    await addIfMissing("job_schedule_assignments", "first_off_required", { type: "tinyint", default: 0 });
    await addIfMissing("job_schedule_assignments", "first_off_duration_minutes", { type: "decimal", precision: 10, scale: 2, default: 0 });
    await addIfMissing("job_schedule_assignments", "first_off_cost", { type: "decimal", precision: 12, scale: 2, default: 0 });
    await addIfMissing("job_schedule_assignments", "first_off_status", {
      type: "varchar",
      length: "32",
      default: "'not_required'",
    });
    await addIfMissing("job_schedule_assignments", "first_off_approved_by_user_id", { type: "int", isNullable: true });
    await addIfMissing("job_schedule_assignments", "first_off_approved_by_name", { type: "varchar", length: "255", isNullable: true });
    await addIfMissing("job_schedule_assignments", "first_off_approved_at", { type: "datetime", isNullable: true });
    await addIfMissing("job_schedule_assignments", "first_off_rejected_by_user_id", { type: "int", isNullable: true });
    await addIfMissing("job_schedule_assignments", "first_off_rejected_by_name", { type: "varchar", length: "255", isNullable: true });
    await addIfMissing("job_schedule_assignments", "first_off_rejected_at", { type: "datetime", isNullable: true });
    await addIfMissing("job_schedule_assignments", "first_off_notes", { type: "text", isNullable: true });
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Omitted to prevent accidental data loss.
  }
}
