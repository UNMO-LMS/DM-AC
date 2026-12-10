import { MigrationInterface, QueryRunner } from "typeorm";

/** SO internal notes were varchar(255) and truncated long messages; quotation comments already TEXT. */
export class ExpandInternalNoteCommentText1838200000000 implements MigrationInterface {
  name = "ExpandInternalNoteCommentText1838200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("sales_order_comments")) {
      if (await queryRunner.hasColumn("sales_order_comments", "comment")) {
        await queryRunner.query(
          `ALTER TABLE \`sales_order_comments\` MODIFY \`comment\` TEXT NOT NULL`
        );
      }
    }
    if (await queryRunner.hasTable("quotation_comments")) {
      if (await queryRunner.hasColumn("quotation_comments", "comment")) {
        await queryRunner.query(
          `ALTER TABLE \`quotation_comments\` MODIFY \`comment\` TEXT NOT NULL`
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("sales_order_comments")) {
      if (await queryRunner.hasColumn("sales_order_comments", "comment")) {
        await queryRunner.query(
          `ALTER TABLE \`sales_order_comments\` MODIFY \`comment\` VARCHAR(255) NOT NULL`
        );
      }
    }
  }
}
