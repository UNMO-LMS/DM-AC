import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBlogMetaFields1781541570893 implements MigrationInterface {
    name = 'AddBlogMetaFields1781541570893'

    public async up(queryRunner: QueryRunner): Promise<void> {
        if (!await queryRunner.hasColumn("blogs", "images")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` ADD \`images\` json NULL`);
        }
        if (!await queryRunner.hasColumn("blogs", "category")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` ADD \`category\` varchar(255) NULL`);
        }
        if (!await queryRunner.hasColumn("blogs", "tags")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` ADD \`tags\` json NULL`);
        }
        if (!await queryRunner.hasColumn("blogs", "metaTitle")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` ADD \`metaTitle\` varchar(255) NULL`);
        }
        if (!await queryRunner.hasColumn("blogs", "metaDescription")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` ADD \`metaDescription\` text NULL`);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasColumn("blogs", "metaDescription")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` DROP COLUMN \`metaDescription\``);
        }
        if (await queryRunner.hasColumn("blogs", "metaTitle")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` DROP COLUMN \`metaTitle\``);
        }
        if (await queryRunner.hasColumn("blogs", "tags")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` DROP COLUMN \`tags\``);
        }
        if (await queryRunner.hasColumn("blogs", "category")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` DROP COLUMN \`category\``);
        }
        if (await queryRunner.hasColumn("blogs", "images")) {
            await queryRunner.query(`ALTER TABLE \`blogs\` DROP COLUMN \`images\``);
        }
    }
}
