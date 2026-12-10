import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIsCompletedToContractReviews1772490331188 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const safeQuery = async (query: string) => {
            try {
                await queryRunner.query(query);
            } catch (e) {
                console.log(`Query failed or column already exists: ${query.substring(0, 50)}...`);
            }
        };

        await safeQuery(`ALTER TABLE \`contract_commercial_review\` ADD \`isCompleted\` enum('Yes', 'No') NOT NULL DEFAULT 'No'`);
        await safeQuery(`ALTER TABLE \`contract_commercial_review\` ADD \`completedAt\` datetime NULL`);

        await safeQuery(`ALTER TABLE \`contract_production_review\` ADD \`isCompleted\` enum('Yes', 'No') NOT NULL DEFAULT 'No'`);
        await safeQuery(`ALTER TABLE \`contract_production_review\` ADD \`completedAt\` datetime NULL`);

        await safeQuery(`ALTER TABLE \`contract_quality_review\` ADD \`isCompleted\` enum('Yes', 'No') NOT NULL DEFAULT 'No'`);
        await safeQuery(`ALTER TABLE \`contract_quality_review\` ADD \`completedAt\` datetime NULL`);

        await safeQuery(`ALTER TABLE \`contract_supply_chain_review\` ADD \`isCompleted\` enum('Yes', 'No') NOT NULL DEFAULT 'No'`);
        await safeQuery(`ALTER TABLE \`contract_supply_chain_review\` ADD \`completedAt\` datetime NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` DROP COLUMN \`completedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` DROP COLUMN \`isCompleted\``);
        await queryRunner.query(`ALTER TABLE \`contract_quality_review\` DROP COLUMN \`completedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_quality_review\` DROP COLUMN \`isCompleted\``);
        await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`completedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`isCompleted\``);
        await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` DROP COLUMN \`completedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` DROP COLUMN \`isCompleted\``);
    }

}
