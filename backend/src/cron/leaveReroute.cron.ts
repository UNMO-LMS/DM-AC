const cron = require("node-cron");
import { rerouteWorkForLeaveActiveToday } from "../services/workflow/leaveJobRerouteService";

/**
 * Each morning (and optionally on an interval), reassign open shop-floor ops
 * and document tasks for anyone whose approved leave covers today.
 */
export async function runLeaveRerouteForToday() {
  const result = await rerouteWorkForLeaveActiveToday();
  console.log(
    `[LeaveReroute] Active leave check: ${result.absences} absence(s), ` +
      `${result.jobOpsNotified} job op(s), ${result.documentTasksRerouted} document task(s) rerouted`
  );
  return result;
}

export function startLeaveRerouteCron() {
  // Default: 06:15 UK daily (just after admin brief), override with LEAVE_REROUTE_CRON
  const schedule = (process.env.LEAVE_REROUTE_CRON || "15 6 * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        await runLeaveRerouteForToday();
      } catch (error) {
        console.error("[LeaveReroute] cron error:", error);
      }
    },
    { timezone: "Europe/London" }
  );

  console.log(`✔ Leave Reroute Cron Job Started (${schedule} Europe/London)`);
}
