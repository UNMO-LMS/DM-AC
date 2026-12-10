import { MigrationInterface, QueryRunner } from "typeorm";

export class AddDespatchNoteRevisionNo1838200000000 implements MigrationInterface {
  name = "AddDespatchNoteRevisionNo1838200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`despatch_notes\` ADD \`revision_no\` varchar(16) NULL DEFAULT '01'`
    );
    await queryRunner.query(
      `UPDATE \`despatch_notes\` SET \`revision_no\` = LPAD(CAST(\`version\` AS CHAR), 2, '0') WHERE \`revision_no\` IS NULL OR \`revision_no\` = ''`
    );
    await queryRunner.query(
      `ALTER TABLE \`despatch_note_histories\` ADD \`revision_no\` varchar(16) NULL`
    );
    await queryRunner.query(
      `UPDATE \`despatch_note_histories\` SET \`revision_no\` = LPAD(CAST(\`version\` AS CHAR), 2, '0') WHERE \`revision_no\` IS NULL OR \`revision_no\` = ''`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`despatch_note_histories\` DROP COLUMN \`revision_no\``);
    await queryRunner.query(`ALTER TABLE \`despatch_notes\` DROP COLUMN \`revision_no\``);
  }
}
