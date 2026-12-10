import { AppDataSource } from "../config/data-source";
import { DEFAULT_CONTRACT_REVIEW_TEMPLATE } from "../utils/defaultContractReviewTemplate";

async function run() {
    await AppDataSource.initialize();
    const queryRunner = AppDataSource.createQueryRunner();
    await queryRunner.connect();

    const applyToIncomplete = process.argv.includes("--apply-to-incomplete");
    const versionArg = process.argv.find((arg) => arg.startsWith("--version="));
    const requestedVersion = versionArg ? parseInt(versionArg.split("=")[1], 10) : undefined;

    if (versionArg && (isNaN(requestedVersion) || requestedVersion! <= 0)) {
        console.error("Invalid version supplied. Use --version=<positive integer>");
        process.exit(1);
    }

    try {
        await queryRunner.startTransaction();

        const currentRows = await queryRunner.query(
            `SELECT version FROM contract_review_templates ORDER BY id DESC LIMIT 1`
        );
        const nextVersion = requestedVersion ?? ((currentRows.length > 0 ? currentRows[0].version : 0) + 1);

        await queryRunner.query(`UPDATE contract_review_templates SET is_active = FALSE`);

        await queryRunner.query(
            `INSERT INTO contract_review_templates (version, schema_json, is_active, created_by)
       VALUES (?, ?, ?, ?)`,
            [nextVersion, JSON.stringify(DEFAULT_CONTRACT_REVIEW_TEMPLATE), true, "system"]
        );

        if (applyToIncomplete) {
            await queryRunner.query(
                `UPDATE contracts SET cr_custom_schema = ? WHERE is_completed = 0 OR is_completed IS NULL`,
                [JSON.stringify(DEFAULT_CONTRACT_REVIEW_TEMPLATE)]
            );
        }

        await queryRunner.commitTransaction();

        console.log(`Successfully overwrote the active contract review template to version ${nextVersion}.`);
        console.log(`applyToIncomplete=${applyToIncomplete}`);
    } catch (error) {
        console.error("Failed to overwrite contract review template:", error);
        await queryRunner.rollbackTransaction();
        process.exit(1);
    } finally {
        await queryRunner.release();
        process.exit(0);
    }
}

run();
