import { MigrationInterface, QueryRunner } from "typeorm";

export class AddRfqToQuotation1789054144733 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`quotations\` ADD \`rfq_id\` int NULL`);
        await queryRunner.query(`ALTER TABLE \`quotations\` ADD CONSTRAINT \`FK_rfq_id_quotation\` FOREIGN KEY (\`rfq_id\`) REFERENCES \`rfqs\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`quotations\` DROP FOREIGN KEY \`FK_rfq_id_quotation\``);
        await queryRunner.query(`ALTER TABLE \`quotations\` DROP COLUMN \`rfq_id\``);
    }

}
