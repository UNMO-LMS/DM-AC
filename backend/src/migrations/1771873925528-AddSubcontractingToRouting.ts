import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSubcontractingToRouting1771873925528 implements MigrationInterface {
    name = 'AddSubcontractingToRouting1771873925528'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const safeQuery = async (query: string) => {
            try {
                await queryRunner.query(query);
            } catch (err: any) {
                console.log(`SKIPPED: ${query.substring(0, 80)}... (${err.code || err})`);
            }
        };

        // Add subcontracting columns to the routing table
        await safeQuery(`ALTER TABLE \`routing\` ADD \`is_subcontracted\` tinyint NOT NULL DEFAULT 0`);
        await safeQuery(`ALTER TABLE \`routing\` ADD \`vendor_id\` int NULL`);
        await safeQuery(`ALTER TABLE \`routing\` ADD \`expected_lead_time_days\` int NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Remove subcontracting columns from the routing table
        await queryRunner.query(`ALTER TABLE \`routing\` DROP COLUMN \`expected_lead_time_days\``);
        await queryRunner.query(`ALTER TABLE \`routing\` DROP COLUMN \`vendor_id\``);
        await queryRunner.query(`ALTER TABLE \`routing\` DROP COLUMN \`is_subcontracted\``);
    }
}
