const cron = require("node-cron");
import { TaskTimerService } from "../services/taskTimerService";
import { TaskCompletionService } from "../services/taskCompletionService";

/**
 * Task Timer Cron Job (SERVER-SIDE - runs independently of user session)
 * Runs every 15 seconds to check and update task statuses.
 *
 * - Automatically freezes setup when planned setup minutes elapse (labor still manual)
 * - Automatically completes tasks when planned runtime finishes (status=running only)
 * - Plan of 0 minutes → stop immediately (do not run continuously)
 * - Does NOT auto-start tasks: machinists must start setup and runtime manually
 */
export function startTaskTimerCron() {
  cron.schedule("*/15 * * * * *", async () => {
    try {
      // Auto-complete setup has been disabled based on user request.
      // Setup and Runtime timers must keep going until manually stopped by the machinist.

      // Update all task timers (this calculates completion ETA based on current time)
      await TaskTimerService.updateTaskTimers();
      
      // We no longer auto-complete tasks based on planned runtime
      // The machinist must manually mark the task as completed.

      // Do NOT auto-prepare or auto-start next tasks unless explicitly enabled
      // The auto-start task block has been removed as it relied on the auto-completion logic.
    } catch (error: any) {
      console.error("❌ [TaskTimer] Cron error:", error);
    }
  });

  console.log("✔ Task Timer Cron Job Started (every 15s)");
}
