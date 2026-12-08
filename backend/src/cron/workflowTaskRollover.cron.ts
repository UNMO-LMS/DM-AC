const cron = require("node-cron");
import { AppDataSource } from "../config/data-source";
import { Notification } from "../entity/Notification";
import { todayIsoDate, withLatePrefix, stripLatePrefix } from "../services/workflow/taskScheduleMeta";

/** Mark incomplete workflow tasks from prior days as late (runs daily at 00:05). */
export async function rollOverIncompleteWorkflowTasks(): Promise<number> {
  const today = todayIsoDate();
  const repo = AppDataSource.getRepository(Notification);
  const rows = await repo.find({
    where: { type: "your_turn" },
    order: { createdAt: "DESC" },
    take: 500,
  });

  let updated = 0;
  for (const n of rows) {
    const meta = (n.meta || {}) as Record<string, unknown>;
    const status = String(meta.taskStatus || "pending").toLowerCase();
    if (status === "completed") continue;

    const assignedDate = String(meta.assignedDate || n.createdAt?.toISOString?.().slice(0, 10) || "");
    if (!assignedDate || assignedDate >= today) continue;
    if (meta.isLate === true) continue;

    n.meta = { ...meta, isLate: true, dueDate: today };
    n.message = withLatePrefix(stripLatePrefix(n.message));
    await repo.save(n);
    updated++;
  }
  return updated;
}

export function startWorkflowTaskRolloverCron() {
  cron.schedule("5 0 * * *", async () => {
    try {
      const count = await rollOverIncompleteWorkflowTasks();
      if (count > 0) {
        console.log(`✔ Workflow task rollover: marked ${count} task(s) as late`);
      }
    } catch (err) {
      console.error("[WorkflowTaskRollover] failed", err);
    }
  });
  console.log("✔ Workflow task rollover cron started (daily 00:05)");
}
