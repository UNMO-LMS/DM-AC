import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateBlogTable1777987140746 implements MigrationInterface {
    name = 'CreateBlogTable1777987140746'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS \`blogs\` (
                \`id\` int NOT NULL AUTO_INCREMENT, 
                \`title\` varchar(255) NOT NULL, 
                \`content\` longtext NOT NULL, 
                \`excerpt\` text NULL, 
                \`slug\` varchar(255) NOT NULL, 
                \`featuredImage\` longtext NULL, 
                \`isPublished\` tinyint NOT NULL DEFAULT 0, 
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), 
                \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), 
                UNIQUE INDEX \`IDX_BLOG_SLUG\` (\`slug\`), 
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE \`blogs\``);
    }
}
