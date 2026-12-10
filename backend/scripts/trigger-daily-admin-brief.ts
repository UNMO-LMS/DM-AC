import dotenv from "dotenv";
import * as path from "path";
dotenv.config({ path: path.join(__dirname, "..", ".env.local") });

import { AppDataSource } from "../src/config/data-source";
import { sendDailyAdminBrief } from "../src/cron/dailyAdminBrief.cron";

async function runTest() {
    try {
        console.log("Initializing database connection...");
        await AppDataSource.initialize();
        console.log("Database connected successfully.");

        console.log("Executing sendDailyAdminBrief with a test email...");
        // Replace with a safe test email or let it log internally
        const testEmail = "fahadm@strategic-innovations.co.uk";

        // Force the test script to use the live production server URL 
        // so Gmail can successfully download the images over the internet.
        process.env.API_BASE_URL = "https://api.digiamplify.com";

        // We pass today's date and the test email
        await sendDailyAdminBrief(new Date(), testEmail);

        console.log("Daily Admin Brief generated and email function called successfully.");
    } catch (error) {
        console.error("Error during test:", error);
    } finally {
        if (AppDataSource.isInitialized) {
            await AppDataSource.destroy();
        }
    }
}

runTest();
