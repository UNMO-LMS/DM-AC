import "../src/config/loadEnv";
import dotenv from "dotenv";
dotenv.config();

import { AppDataSource } from "../src/config/data-source";
import { sendDailyAdminBrief } from "../src/cron/dailyAdminBrief.cron";

async function main() {
  const targetEmail = process.argv[2] || "tabinnoor2@gmail.com";
  console.log(`🚀 Triggering Daily Admin Brief test send for ${targetEmail}...`);

  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
    console.log("✔ Database connection initialized.");
  }

  await sendDailyAdminBrief(new Date(), targetEmail);
  console.log("Done.");
  process.exit(0);
}

main().catch((err) => {
  console.error("✖ Run Daily Admin Brief failed:", err);
  process.exit(1);
});
