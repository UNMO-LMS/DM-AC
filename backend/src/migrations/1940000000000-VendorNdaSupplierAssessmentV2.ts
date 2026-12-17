import { MigrationInterface, QueryRunner } from "typeorm";
import {
  DEFAULT_VENDOR_NDA_FORM_SCHEMA,
  DEFAULT_VENDOR_NDA_LEGAL_HTML,
} from "../utils/defaultVendorNdaFormSchema";

export class VendorNdaSupplierAssessmentV21940000000000 implements MigrationInterface {
  name = "VendorNdaSupplierAssessmentV21940000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("vendor_nda_requests");
    if (table && !table.findColumnByName("draft_answers_json")) {
      await queryRunner.query(
        `ALTER TABLE \`vendor_nda_requests\` ADD \`draft_answers_json\` json NULL`
      );
    }
    if (table && !table.findColumnByName("draft_updated_at")) {
      await queryRunner.query(
        `ALTER TABLE \`vendor_nda_requests\` ADD \`draft_updated_at\` datetime NULL`
      );
    }

    await queryRunner.query(`UPDATE \`vendor_nda_document_versions\` SET \`is_active\` = 0 WHERE \`is_active\` = 1`);

    const existingV2 = await queryRunner.query(
      `SELECT id FROM vendor_nda_document_versions WHERE version = 2 LIMIT 1`
    );
    if (!existingV2?.length) {
      await queryRunner.query(
        `INSERT INTO vendor_nda_document_versions (version, title, body_html, form_schema_json, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [
          2,
          "Supplier Assessment Form + NDA",
          DEFAULT_VENDOR_NDA_LEGAL_HTML,
          JSON.stringify(DEFAULT_VENDOR_NDA_FORM_SCHEMA),
        ]
      );
    } else {
      await queryRunner.query(
        `UPDATE vendor_nda_document_versions
         SET title = ?, body_html = ?, form_schema_json = ?, is_active = 1
         WHERE version = 2`,
        [
          "Supplier Assessment Form + NDA",
          DEFAULT_VENDOR_NDA_LEGAL_HTML,
          JSON.stringify(DEFAULT_VENDOR_NDA_FORM_SCHEMA),
        ]
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("vendor_nda_requests");
    if (table?.findColumnByName("draft_updated_at")) {
      await queryRunner.query(`ALTER TABLE \`vendor_nda_requests\` DROP COLUMN \`draft_updated_at\``);
    }
    if (table?.findColumnByName("draft_answers_json")) {
      await queryRunner.query(`ALTER TABLE \`vendor_nda_requests\` DROP COLUMN \`draft_answers_json\``);
    }
    await queryRunner.query(`UPDATE \`vendor_nda_document_versions\` SET \`is_active\` = 0 WHERE \`version\` = 2`);
    await queryRunner.query(`UPDATE \`vendor_nda_document_versions\` SET \`is_active\` = 1 WHERE \`version\` = 1`);
  }
}