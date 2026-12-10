import { MigrationInterface, QueryRunner } from "typeorm";

export class AddJobMaterialAllocationHistoryFields1733054500000 implements MigrationInterface {
    name = 'AddJobMaterialAllocationHistoryFields1733054500000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`job_material_allocations\` ADD \`original_quantity_allocated\` decimal(10,2) NOT NULL DEFAULT '0.00'`);
        await queryRunner.query(`ALTER TABLE \`job_material_allocations\` ADD \`quantity_reused\` decimal(10,2) NOT NULL DEFAULT '0.00'`);
        await queryRunner.query(`ALTER TABLE \`job_material_allocations\` ADD \`quantity_destroyed\` decimal(10,2) NOT NULL DEFAULT '0.00'`);
        
        // Let's populate the initial original_quantity_allocated from quantity_allocated so existing records don't break.
        await queryRunner.query(`UPDATE \`job_material_allocations\` SET \`original_quantity_allocated\` = \`quantity_allocated\``);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE \`job_material_allocations\` DROP COLUMN \`quantity_destroyed\``);
        await queryRunner.query(`ALTER TABLE \`job_material_allocations\` DROP COLUMN \`quantity_reused\``);
        await queryRunner.query(`ALTER TABLE \`job_material_allocations\` DROP COLUMN \`original_quantity_allocated\``);
    }
}
