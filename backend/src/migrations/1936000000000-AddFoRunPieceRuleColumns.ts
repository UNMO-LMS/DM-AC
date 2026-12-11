import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Additive FO_RUN_PIECE_RULE support:
 * - run_rule_planned: marks rows whose estimated_runtime was computed with (qty-1)
 * - setup_attempt_count / fo_attempt_count: FO reject rework + audit
 * Existing rows keep defaults (run_rule_planned NULL = legacy full qty).
 *
 * Idempotent: server.ts may already have created these via safeAddColumn before migrate runs.
 */
export class AddFoRunPieceRuleColumns1936000000000 implements MigrationInterface {
  name = "AddFoRunPieceRuleColumns1936000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const addIfMissing = async (tableName: string, name: string, col: Partial<TableColumn>) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      if (!table.findColumnByName(name)) {
        await queryRunner.addColumn(tableName, new TableColumn({ name, ...col } as TableColumn));
      }
    };

    await addIfMissing("job_schedule_assignments", "run_rule_planned", {
      type: "tinyint",
      isNullable: true,
      default: null,
    });
    await addIfMissing("job_schedule_assignments", "setup_attempt_count", {
      type: "int",
      default: 1,
    });
    await addIfMissing("job_schedule_assignments", "fo_attempt_count", {
      type: "int",
      default: 0,
    });
    await addIfMissing("sales_order_item_jobs", "run_rule_planned", {
      type: "tinyint",
      isNullable: true,
      default: null,
    });
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const dropIfExists = async (tableName: string, name: string) => {
      const table = await queryRunner.getTable(tableName);
      if (!table) return;
      if (table.findColumnByName(name)) {
        await queryRunner.dropColumn(tableName, name);
      }
    };

    await dropIfExists("sales_order_item_jobs", "run_rule_planned");
    await dropIfExists("job_schedule_assignments", "fo_attempt_count");
    await dropIfExists("job_schedule_assignments", "setup_attempt_count");
    await dropIfExists("job_schedule_assignments", "run_rule_planned");
  }
}