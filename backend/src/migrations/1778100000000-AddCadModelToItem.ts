import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCadModelToItem1778100000000 implements MigrationInterface {
  name = "AddCadModelToItem1778100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(
        `ALTER TABLE \`items\` ADD \`cad_model\` text NULL`
      );
    } catch (err: any) {
      if (err?.code !== "ER_DUP_FIELDNAME") throw err;
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(`ALTER TABLE \`items\` DROP COLUMN \`cad_model\``);
    } catch (_) {
      // ignore
    }
  }
}
