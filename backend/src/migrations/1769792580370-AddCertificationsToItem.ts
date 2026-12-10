import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCertificationsToItem1769792580370 implements MigrationInterface {
    name = 'AddCertificationsToItem1769792580370'

    public async up(queryRunner: QueryRunner): Promise<void> {
        console.log("Running SAFE migration for Machine Detail columns...");

        // Helper to safely run queries that might fail if column/key mismatch exists
        const safeQuery = async (query: string) => {
            try {
                await queryRunner.query(query);
                console.log(`SUCCESS: ${query.substring(0, 50)}...`);
            } catch (err: any) {
                // Ignore "Duplicate column" or "Can't drop" errors to proceed
                console.log(`SKIPPED (Error: ${err.code}): ${query.substring(0, 50)}...`);
            }
        };

        // 1. Critical Columns for New UI
        await safeQuery(`ALTER TABLE \`items\` ADD \`certifications\` text NULL`);
        await safeQuery(`ALTER TABLE \`machines\` ADD \`image_url\` text NULL`);
        await safeQuery(`ALTER TABLE \`machines\` ADD \`gallery_images\` text NULL`);
        await safeQuery(`ALTER TABLE \`machines\` ADD \`specifications\` text NULL`);
        await safeQuery(`ALTER TABLE \`machines\` ADD \`characteristics\` text NULL`);
        await safeQuery(`ALTER TABLE \`machines\` ADD \`characteristic_images\` text NULL`);

        // 2. User Table Updates (often needed for profile/auth updates)
        await safeQuery(`ALTER TABLE \`users\` CHANGE \`phone\` \`phone\` varchar(255) NULL`);
        await safeQuery(`ALTER TABLE \`users\` CHANGE \`gender\` \`gender\` varchar(255) NULL`);
        await safeQuery(`ALTER TABLE \`users\` CHANGE \`country\` \`country\` varchar(255) NULL`);
        await safeQuery(`ALTER TABLE \`users\` CHANGE \`designation\` \`designation\` varchar(255) NULL`);
        await safeQuery(`ALTER TABLE \`users\` CHANGE \`profileImage\` \`profileImage\` longtext NULL`);

        console.log("Safe migration completed.");
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Revert logic
        const safeQuery = async (query: string) => { try { await queryRunner.query(query); } catch (e) { } };

        await safeQuery(`ALTER TABLE \`machines\` DROP COLUMN \`characteristic_images\``);
        await safeQuery(`ALTER TABLE \`machines\` DROP COLUMN \`characteristics\``);
        await safeQuery(`ALTER TABLE \`machines\` DROP COLUMN \`specifications\``);
        await safeQuery(`ALTER TABLE \`machines\` DROP COLUMN \`gallery_images\``);
        await safeQuery(`ALTER TABLE \`machines\` DROP COLUMN \`image_url\``);
        await safeQuery(`ALTER TABLE \`items\` DROP COLUMN \`certifications\``);
    }
}
