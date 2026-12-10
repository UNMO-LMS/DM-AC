import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateRFQTable1779000000000 implements MigrationInterface {
    name = 'CreateRFQTable1779000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS \`rfqs\` (
                \`id\` int NOT NULL AUTO_INCREMENT, 
                \`rfqNumber\` varchar(50) NOT NULL, 
                \`scope\` varchar(50) NOT NULL, 
                \`status\` varchar(50) NOT NULL DEFAULT 'Draft', 
                \`items\` longtext NULL, 
                \`vendors\` longtext NULL, 
                \`internalNotes\` longtext NULL, 
                \`attachments\` longtext NULL, 
                \`subject\` varchar(255) NULL, 
                \`message\` longtext NULL, 
                \`createdAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), 
                \`updatedAt\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), 
                UNIQUE INDEX \`IDX_RFQ_NUMBER\` (\`rfqNumber\`), 
                PRIMARY KEY (\`id\`)
            ) ENGINE=InnoDB
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS \`rfqs\``);
    }
}
