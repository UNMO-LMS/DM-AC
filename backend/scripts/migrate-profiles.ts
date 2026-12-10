import { AppDataSource } from "../src/config/data-source";

async function run() {
  await AppDataSource.initialize();
  
  try {
    console.log("Adding profilePicture to customers...");
    await AppDataSource.query("ALTER TABLE customers ADD COLUMN profilePicture TEXT;");
    console.log("Success.");
  } catch (e: any) {
    console.log("Maybe already exists or error: ", e.message);
  }

  try {
    console.log("Adding profilePicture to vendors...");
    await AppDataSource.query("ALTER TABLE vendors ADD COLUMN profilePicture TEXT;");
    console.log("Success.");
  } catch (e: any) {
    console.log("Maybe already exists or error: ", e.message);
  }

  process.exit(0);
}

run();
