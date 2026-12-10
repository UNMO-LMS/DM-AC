
import "reflect-metadata";
import { DataSource } from "typeorm";
import { loadEnv } from "../src/config/loadEnv"; // Adjust path as needed
import { AppDataSource } from "../src/config/data-source";

async function run() {
    console.log(">>> MANUAL MIGRATION SCRIPT STARTED <<<");

    // 1. Load Env
    loadEnv();

    // 2. Override with explicit args if provided (though process.env is usually enough)
    // Check what we have
    console.log("DEBUG: Environment Variables detected:");
    console.log("DB_HOST:", process.env.DB_HOST);
    console.log("DB_PORT:", process.env.DB_PORT);
    console.log("DB_USER:", process.env.DB_USER);
    console.log("DB_PASS:", process.env.DB_PASS ? "***** (Present)" : "MISSING/EMPTY");

    // 3. Create a fresh datasource to be absolutely sure what we are using
    // or use the imported one. Let's use the imported one but print its options first.

    console.log("DEBUG: DataSource Options:");
    const options = AppDataSource.options as any; // Cast to any to access hidden props if needed
    console.log("Host:", options.host);
    console.log("Port:", options.port);
    console.log("User:", options.username);
    console.log("Password:", options.password ? "*****" : "MISSING/EMPTY");
    console.log("Database:", options.database);

    try {
        console.log("Initializing DataSource...");
        await AppDataSource.initialize();
        console.log("DataSource initialized successfully!");

        console.log("Running migrations...");
        const migrations = await AppDataSource.runMigrations();
        console.log(`Executed ${migrations.length} migrations.`);
        migrations.forEach(m => console.log(` - ${m.name}`));

        console.log("DONE.");
        process.exit(0);
    } catch (error) {
        console.error("!!! ERROR during migration !!!");
        console.error(error);
        process.exit(1);
    }
}

run();
