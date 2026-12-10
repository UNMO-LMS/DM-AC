import { MigrationInterface, QueryRunner } from "typeorm";

export class UpdateContractReviewWorkflow1776600000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. Commercial Review
        await this.addColumnIfNotExists(queryRunner, "contract_commercial_review", "drawingSupplied", "enum('Yes','No') NOT NULL DEFAULT 'No'");

        // 2. Production Review
        await this.addColumnIfNotExists(queryRunner, "contract_production_review", "routingCorrect", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_production_review", "coatingRequired", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_production_review", "testingRequired", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_production_review", "toolingAvailable", "enum('Yes','No') NOT NULL DEFAULT 'No'");

        // 3. Quality Review
        await this.addColumnIfNotExists(queryRunner, "contract_quality_review", "additionalSpecs", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_quality_review", "inspectionReportRequired", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_quality_review", "platingCoatingSpecsRequired", "enum('Yes','No','N/A') NOT NULL DEFAULT 'N/A'");
        await this.addColumnIfNotExists(queryRunner, "contract_quality_review", "testingSpecsRequired", "enum('Yes','No','N/A') NOT NULL DEFAULT 'N/A'");

        // 4. Supply Chain Review
        await this.addColumnIfNotExists(queryRunner, "contract_supply_chain_review", "materialAvailableFromStock", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_supply_chain_review", "approvedSuppliersAvailable", "enum('Yes','No') NOT NULL DEFAULT 'No'");
        await this.addColumnIfNotExists(queryRunner, "contract_supply_chain_review", "quotationsReceived", "enum('Yes','No') NOT NULL DEFAULT 'No'");
    }

    private async addColumnIfNotExists(queryRunner: QueryRunner, tableName: string, columnName: string, columnDef: string): Promise<void> {
        const cols = await queryRunner.query(
            `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = '${tableName}' AND COLUMN_NAME = '${columnName}'`
        );
        if (cols.length === 0) {
            await queryRunner.query(`ALTER TABLE \`${tableName}\` ADD \`${columnName}\` ${columnDef}`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop columns if needed, but usually down is not run on live
        await queryRunner.query("ALTER TABLE `contract_commercial_review` DROP COLUMN `drawingSupplied`").catch(() => {});
        
        await queryRunner.query("ALTER TABLE `contract_production_review` DROP COLUMN `routingCorrect`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_production_review` DROP COLUMN `coatingRequired`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_production_review` DROP COLUMN `testingRequired`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_production_review` DROP COLUMN `toolingAvailable`").catch(() => {});

        await queryRunner.query("ALTER TABLE `contract_quality_review` DROP COLUMN `additionalSpecs`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_quality_review` DROP COLUMN `inspectionReportRequired`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_quality_review` DROP COLUMN `platingCoatingSpecsRequired`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_quality_review` DROP COLUMN `testingSpecsRequired`").catch(() => {});

        await queryRunner.query("ALTER TABLE `contract_supply_chain_review` DROP COLUMN `materialAvailableFromStock`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_supply_chain_review` DROP COLUMN `approvedSuppliersAvailable`").catch(() => {});
        await queryRunner.query("ALTER TABLE `contract_supply_chain_review` DROP COLUMN `quotationsReceived`").catch(() => {});
    }
}
