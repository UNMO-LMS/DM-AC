import { format, subDays, parseISO } from "date-fns";
import { UsageTrackingService, londonDateString } from "../services/usageTrackingService";

const cron = require("node-cron");

/**
 * Aggregate yesterday's sessions into user_daily_usage shortly after midnight (London).
 * Also purges session logs older than USAGE_SESSION_RETENTION_MONTHS (default 12).
 */
export async function runDailyUsageAggregation(targetDate?: string) {
  const today = londonDateString();
  const dateStr = targetDate || format(subDays(parseISO(today), 1), "yyyy-MM-dd");
  const upserted = await UsageTrackingService.aggregateDailyUsage(dateStr);
  console.log(`[UsageCron] Aggregated ${dateStr}: ${upserted} user row(s)`);

  const months = Number(process.env.USAGE_SESSION_RETENTION_MONTHS || 12);
  const purged = await UsageTrackingService.purgeOldSessionLogs(months);
  if (purged > 0) {
    console.log(`[UsageCron] Purged ${purged} session log row(s) older than ${months} month(s)`);
  }
}

export function startDailyUsageAggregationCron() {
  const schedule = (process.env.DAILY_USAGE_AGGREGATION_CRON || "15 0 * * *").trim();
  cron.schedule(
    schedule,
    async () => {
      try {
        await runDailyUsageAggregation();
      } catch (error) {
        console.error("[UsageCron] Daily usage aggregation error:", error);
      }
    },
    { timezone: "Europe/London" }
  );
  console.log("✔ Daily Usage Aggregation Cron Job Started");
}
