import { AppDataSource } from "../config/data-source";
import { DEFAULT_CONTRACT_REVIEW_TEMPLATE } from "../utils/defaultContractReviewTemplate";

async function run() {
  await AppDataSource.initialize();
  const queryRunner = AppDataSource.createQueryRunner();
  await queryRunner.connect();

  try {
    const existing = await queryRunner.query(`SELECT id FROM contract_review_templates LIMIT 1`);
    if (existing.length > 0) {
      console.log("Template already seeded!");
      process.exit(0);
    }

    await queryRunner.query(
      `INSERT INTO contract_review_templates (version, schema_json, is_active, created_by) VALUES (?, ?, ?, ?)`,
      [1, JSON.stringify(DEFAULT_CONTRACT_REVIEW_TEMPLATE), true, 'system']
    );

    console.log("Successfully seeded default contract review template schema!");
  } catch (err) {
    console.error("Failed to seed template:", err);
  } finally {
    await queryRunner.release();
    process.exit(0);
  }
}

run();
