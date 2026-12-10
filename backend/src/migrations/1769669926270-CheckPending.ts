import { MigrationInterface, QueryRunner } from "typeorm";

export class CheckPending1769669926270 implements MigrationInterface {
    name = 'CheckPending1769669926270'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // This migration was a massive auto-generated schema sync that failed on live due to existing constraints.
        // We are skipping it to allow the specific "AddCertificationsToItem" migration to run.
        console.log("SKIPPING CheckPending1769669926270 (Legacy Sync) to avoid errors.");
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // No-op
    }
}
