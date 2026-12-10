import { AppDataSource } from "../src/config/data-source";

async function main() {
  await AppDataSource.initialize();
  console.log("Database initialized. Checking quotation_items.free_issue_components column...");
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();

  const qiFiComp = await queryRunner.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_items' AND COLUMN_NAME = 'free_issue_components'`
  );

  if (!qiFiComp?.length) {
    console.log("Adding column free_issue_components to quotation_items...");
    await queryRunner.query(
      `ALTER TABLE \`quotation_items\` ADD COLUMN \`free_issue_components\` TEXT NULL DEFAULT NULL`
    );
    console.log("Added column free_issue_components to quotation_items successfully.");
  } else {
    console.log("Column free_issue_components already exists in quotation_items.");
  }

  await queryRunner.release();
  await AppDataSource.destroy();
}

main().catch(console.error);
