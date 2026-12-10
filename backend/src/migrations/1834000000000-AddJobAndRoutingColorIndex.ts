import { MigrationInterface, QueryRunner } from "typeorm";

export class AddJobAndRoutingColorIndex1834000000000 implements MigrationInterface {
  name = "AddJobAndRoutingColorIndex1834000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`sales_order_item_jobs\` ADD \`schedule_color_index\` int NULL`
    );
    await queryRunner.query(
      `ALTER TABLE \`routing\` ADD \`color_palette_index\` int NULL`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`routing\` DROP COLUMN \`color_palette_index\``);
    await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` DROP COLUMN \`schedule_color_index\``);
  }
}
