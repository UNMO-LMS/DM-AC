import { MigrationInterface, QueryRunner } from "typeorm";
import {
  DEFAULT_VENDOR_NDA_FORM_SCHEMA,
  DEFAULT_VENDOR_NDA_LEGAL_HTML,
} from "../utils/defaultVendorNdaFormSchema";

export class VendorNdaApprovalFoundation1939000000000 implements MigrationInterface {
  name = "VendorNdaApprovalFoundation1939000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    async function vendorsHasColumn(column: string): Promise<boolean> {
      const table = await queryRunner.getTable("vendors");
      return !!table?.findColumnByName(column);
    }

    if (!(await vendorsHasColumn("nda_grandfathered"))) {
      await queryRunner.query(
        `ALTER TABLE \`vendors\` ADD \`nda_grandfathered\` tinyint(1) NOT NULL DEFAULT 1`
      );
    }
    if (!(await vendorsHasColumn("nda_status"))) {
      await queryRunner.query(`ALTER TABLE \`vendors\` ADD \`nda_status\` varchar(32) NULL`);
    }
    if (!(await vendorsHasColumn("nda_approved_at"))) {
      await queryRunner.query(`ALTER TABLE \`vendors\` ADD \`nda_approved_at\` datetime NULL`);
    }
    if (!(await vendorsHasColumn("nda_signed_pdf_path"))) {
      await queryRunner.query(`ALTER TABLE \`vendors\` ADD \`nda_signed_pdf_path\` varchar(512) NULL`);
    }

    /* Existing + sync/script-created vendors: grandfathered. Manual create overrides when flag ON. */
    await queryRunner.query(`UPDATE \`vendors\` SET \`nda_grandfathered\` = 1`);

    if (!(await queryRunner.hasTable("vendor_nda_document_versions"))) {
      await queryRunner.query(`
        CREATE TABLE \`vendor_nda_document_versions\` (
          \`id\` int NOT NULL AUTO_INCREMENT,
          \`version\` int NOT NULL,
          \`title\` varchar(255) NOT NULL DEFAULT 'Vendor NDA',
          \`body_html\` mediumtext NOT NULL,
          \`form_schema_json\` json NOT NULL,
          \`effective_at\` datetime NULL,
          \`is_active\` tinyint(1) NOT NULL DEFAULT 1,
          \`created_at\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          KEY \`IDX_vendor_nda_doc_version_active\` (\`is_active\`, \`version\`)
        ) ENGINE=InnoDB
      `);
    }

    if (!(await queryRunner.hasTable("vendor_nda_requests"))) {
      await queryRunner.query(`
        CREATE TABLE \`vendor_nda_requests\` (
          \`id\` bigint NOT NULL AUTO_INCREMENT,
          \`vendor_id\` int NOT NULL,
          \`document_version_id\` int NOT NULL,
          \`token_hash\` varchar(64) NOT NULL,
          \`sent_to_email\` varchar(255) NOT NULL,
          \`personal_message\` text NULL,
          \`sent_by_user_id\` int NULL,
          \`expires_at\` datetime NOT NULL,
          \`delivery_status\` varchar(32) NOT NULL DEFAULT 'unknown',
          \`provider_message_id\` varchar(255) NULL,
          \`reminder_sent_at\` datetime NULL,
          \`opened_at\` datetime NULL,
          \`consumed_at\` datetime NULL,
          \`created_at\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`UQ_vendor_nda_requests_token_hash\` (\`token_hash\`),
          KEY \`IDX_vendor_nda_requests_vendor_created\` (\`vendor_id\`, \`created_at\`)
        ) ENGINE=InnoDB
      `);
    }

    if (!(await queryRunner.hasTable("vendor_nda_submissions"))) {
      await queryRunner.query(`
        CREATE TABLE \`vendor_nda_submissions\` (
          \`id\` bigint NOT NULL AUTO_INCREMENT,
          \`request_id\` bigint NOT NULL,
          \`vendor_id\` int NOT NULL,
          \`document_version_id\` int NOT NULL,
          \`answers_json\` json NOT NULL,
          \`signature_storage_key\` varchar(512) NULL,
          \`signer_ip\` varchar(64) NULL,
          \`submitted_at\` datetime NOT NULL,
          \`decision\` varchar(32) NULL,
          \`rejected_reason\` text NULL,
          \`decided_by_user_id\` int NULL,
          \`decided_at\` datetime NULL,
          \`signed_pdf_storage_key\` varchar(512) NULL,
          \`created_at\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          KEY \`IDX_vendor_nda_submissions_vendor_created\` (\`vendor_id\`, \`created_at\`),
          KEY \`IDX_vendor_nda_submissions_request\` (\`request_id\`)
        ) ENGINE=InnoDB
      `);
    }

    if (!(await queryRunner.hasTable("vendor_nda_events"))) {
      await queryRunner.query(`
        CREATE TABLE \`vendor_nda_events\` (
          \`id\` bigint NOT NULL AUTO_INCREMENT,
          \`vendor_id\` int NOT NULL,
          \`request_id\` bigint NULL,
          \`submission_id\` bigint NULL,
          \`event_type\` varchar(64) NOT NULL,
          \`actor_user_id\` int NULL,
          \`meta_json\` json NULL,
          \`created_at\` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (\`id\`),
          KEY \`IDX_vendor_nda_events_vendor_created\` (\`vendor_id\`, \`created_at\`)
        ) ENGINE=InnoDB
      `);
    }

    const existingSeed = await queryRunner.query(
      `SELECT id FROM vendor_nda_document_versions WHERE version = 1 LIMIT 1`
    );
    if (!existingSeed?.length) {
      await queryRunner.query(
        `INSERT INTO vendor_nda_document_versions (version, title, body_html, form_schema_json, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [
          1,
          "Vendor NDA (placeholder)",
          DEFAULT_VENDOR_NDA_LEGAL_HTML,
          JSON.stringify(DEFAULT_VENDOR_NDA_FORM_SCHEMA),
        ]
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable("vendor_nda_events")) {
      await queryRunner.query(`DROP TABLE \`vendor_nda_events\``);
    }
    if (await queryRunner.hasTable("vendor_nda_submissions")) {
      await queryRunner.query(`DROP TABLE \`vendor_nda_submissions\``);
    }
    if (await queryRunner.hasTable("vendor_nda_requests")) {
      await queryRunner.query(`DROP TABLE \`vendor_nda_requests\``);
    }
    if (await queryRunner.hasTable("vendor_nda_document_versions")) {
      await queryRunner.query(`DROP TABLE \`vendor_nda_document_versions\``);
    }

    async function dropVendorCol(column: string): Promise<void> {
      const table = await queryRunner.getTable("vendors");
      if (table?.findColumnByName(column)) {
        await queryRunner.dropColumn("vendors", column);
      }
    }
    await dropVendorCol("nda_signed_pdf_path");
    await dropVendorCol("nda_approved_at");
    await dropVendorCol("nda_status");
    await dropVendorCol("nda_grandfathered");
  }
}