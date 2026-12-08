import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTimestampsToContractReviews1772484122644 implements MigrationInterface {
    name = 'AddTimestampsToContractReviews1772484122644'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const safeQuery = async (query: string) => {
            try {
                await queryRunner.query(query);
            } catch (e) {
                console.log(`Query failed or column already exists: ${query.substring(0, 50)}...`);
            }
        };

        // 1. Add columns to contract_commercial_review
        await safeQuery(`ALTER TABLE \`contract_commercial_review\` ADD \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`);
        await safeQuery(`ALTER TABLE \`contract_commercial_review\` ADD \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`);

        // 2. Add columns to contract_production_review
        await safeQuery(`ALTER TABLE \`contract_production_review\` ADD \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`);
        await safeQuery(`ALTER TABLE \`contract_production_review\` ADD \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`);

        // 3. Add columns to contract_quality_review
        await safeQuery(`ALTER TABLE \`contract_quality_review\` ADD \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`);
        await safeQuery(`ALTER TABLE \`contract_quality_review\` ADD \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`);

        // 4. Add columns to contract_supply_chain_review
        await safeQuery(`ALTER TABLE \`contract_supply_chain_review\` ADD \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)`);
        await safeQuery(`ALTER TABLE \`contract_supply_chain_review\` ADD \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`);

        // 5. Backfill the createdAt timestamps
        await safeQuery(`
            UPDATE contract_commercial_review ccr
            JOIN contracts c ON c.id = ccr.contractId
            SET ccr.createdAt = c.createdAt, ccr.updatedAt = c.createdAt
        `);
        await safeQuery(`
            UPDATE contract_production_review cpr
            JOIN contracts c ON c.id = cpr.contractId
            SET cpr.createdAt = c.createdAt, cpr.updatedAt = c.createdAt
        `);
        await safeQuery(`
            UPDATE contract_quality_review cqr
            JOIN contracts c ON c.id = cqr.contractId
            SET cqr.createdAt = c.createdAt, cqr.updatedAt = c.createdAt
        `);
        await safeQuery(`
            UPDATE contract_supply_chain_review csr
            JOIN contracts c ON c.id = csr.contractId
            SET csr.createdAt = c.createdAt, csr.updatedAt = c.createdAt
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` DROP COLUMN \`updatedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` DROP COLUMN \`createdAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_quality_review\` DROP COLUMN \`updatedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_quality_review\` DROP COLUMN \`createdAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`updatedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`createdAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` DROP COLUMN \`updatedAt\``);
        await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` DROP COLUMN \`createdAt\``);
    }

}
