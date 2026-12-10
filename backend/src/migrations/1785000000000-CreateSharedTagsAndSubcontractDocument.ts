import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateSharedTagsAndSubcontractDocument1785000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable("tags"))) {
      await queryRunner.query(`
        CREATE TABLE \`tags\` (
          \`id\` int NOT NULL AUTO_INCREMENT,
          \`label\` varchar(100) NOT NULL,
          \`color\` varchar(20) NOT NULL DEFAULT '#A00000',
          PRIMARY KEY (\`id\`),
          UNIQUE KEY \`UQ_tags_label\` (\`label\`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }

    if (!(await queryRunner.hasTable("vendor_tag_assignments"))) {
      await queryRunner.query(`
        CREATE TABLE \`vendor_tag_assignments\` (
          \`vendor_id\` int NOT NULL,
          \`tag_id\` int NOT NULL,
          PRIMARY KEY (\`vendor_id\`, \`tag_id\`),
          KEY \`IDX_vendor_tag_assignments_tag\` (\`tag_id\`),
          CONSTRAINT \`FK_vendor_tag_assignments_vendor\` FOREIGN KEY (\`vendor_id\`) REFERENCES \`vendors\` (\`id\`) ON DELETE CASCADE,
          CONSTRAINT \`FK_vendor_tag_assignments_tag\` FOREIGN KEY (\`tag_id\`) REFERENCES \`tags\` (\`id\`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    }

    const qiTable = await queryRunner.getTable("quotation_items");
    if (qiTable && !qiTable.findColumnByName("subcontract_document")) {
      await queryRunner.query(`
        ALTER TABLE \`quotation_items\`
        ADD COLUMN \`subcontract_document\` varchar(255) NULL
      `);
    }

    // Seed shared tags from existing item_tags vocabulary.
    const existingItemTags: { tag_name: string }[] = await queryRunner.query(
      `SELECT DISTINCT tag_name FROM item_tags WHERE tag_name IS NOT NULL AND TRIM(tag_name) != ''`
    );
    for (const row of existingItemTags) {
      const label = String(row.tag_name || "").trim();
      if (!label) continue;
      await queryRunner.query(
        `INSERT IGNORE INTO tags (label, color) VALUES (?, '#A00000')`,
        [label]
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const qiTable = await queryRunner.getTable("quotation_items");
    if (qiTable?.findColumnByName("subcontract_document")) {
      await queryRunner.dropColumn("quotation_items", "subcontract_document");
    }
    if (await queryRunner.hasTable("vendor_tag_assignments")) {
      await queryRunner.dropTable("vendor_tag_assignments");
    }
    if (await queryRunner.hasTable("tags")) {
      await queryRunner.dropTable("tags");
    }
  }
}
