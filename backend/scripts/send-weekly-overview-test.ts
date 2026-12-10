import "../src/config/loadEnv";
import { AppDataSource } from "../src/config/data-source";
import { sendWeeklyOverviewReport } from "../src/services/weeklyOverviewData.service";

async function main() {
  const recipient = process.argv[2] || "tabin@digiamplify.com";
  console.log(`📧 Preparing to send MRP Weekly Overview Report test email to ${recipient}...`);

  try {
    if (!AppDataSource.isInitialized) {
      console.log("Connecting to database...");
      await AppDataSource.initialize();
      console.log("✅ Database connected.");
    }

    const success = await sendWeeklyOverviewReport(new Date(), recipient);

    if (success) {
      console.log(`✅ Test email successfully sent to ${recipient}!`);
    } else {
      console.error(`❌ Failed to send test email to ${recipient}. Check SMTP/Resend logs above.`);
    }
  } catch (error) {
    console.error("❌ Error sending test email:", error);
  } finally {
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
    process.exit(0);
  }
}

main();
