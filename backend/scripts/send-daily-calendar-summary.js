require("dotenv").config({ path: ".env.local" });

try {
  require("ts-node/register/transpile-only");
} catch (err) {
  console.error("ts-node is required to run this script.", err?.message || err);
  process.exit(1);
}

const { AppDataSource } = require("../src/config/data-source");
const { sendDailyCalendarSummary } = require("../src/cron/dailyCalendarSummary.cron");

const testTo = process.argv[2] || process.env.TEST_EMAIL;

AppDataSource.initialize()
  .then(async () => {
    await sendDailyCalendarSummary(new Date(), testTo);
    console.log(testTo
      ? `Daily calendar summary test sent to ${testTo}.`
      : "Daily calendar summary sent to all users.");
  })
  .catch((err) => {
    console.error("Failed to send daily summary:", err?.message || err);
    process.exit(1);
  })
  .finally(() => {
    AppDataSource.destroy().catch(() => undefined);
  });
