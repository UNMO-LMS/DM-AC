import { MigrationInterface, QueryRunner } from "typeorm";

export class AddIncludeTaxToQuotation1776400000000 implements MigrationInterface {
  name = "AddIncludeTaxToQuotation1776400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasColumn("quotations", "include_tax");
    if (!has) {
      await queryRunner.query(`ALTER TABLE \`quotations\` ADD \`include_tax\` boolean NOT NULL DEFAULT 1`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const has = await queryRunner.hasColumn("quotations", "include_tax");
    if (has) {
      await queryRunner.query(`ALTER TABLE \`quotations\` DROP COLUMN \`include_tax\``);
    }
  }
}

