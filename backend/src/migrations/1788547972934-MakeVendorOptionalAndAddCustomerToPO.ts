import { MigrationInterface, QueryRunner } from "typeorm";

export class MakeVendorOptionalAndAddCustomerToPO1788547972934 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`purchase_orders\` MODIFY \`vendor_id\` int NULL`);
        await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD \`customer_id\` int NULL`);
        await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD CONSTRAINT \`FK_PO_Customer\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\`(\`id\`) ON DELETE SET NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP FOREIGN KEY \`FK_PO_Customer\``);
        await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP COLUMN \`customer_id\``);
        await queryRunner.query(`ALTER TABLE \`purchase_orders\` MODIFY \`vendor_id\` int NOT NULL`);
    }

}
