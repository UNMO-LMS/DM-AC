import { MigrationInterface, QueryRunner } from "typeorm";

export class SectionTagRulesMultiTag1793000000001 implements MigrationInterface {
  name = "SectionTagRulesMultiTag1793000000001";

  public async up(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(
        `ALTER TABLE \`entity_section_tag_rules\` DROP INDEX \`IDX_estr_entity_section\``
      );
    } catch {
      /* index may not exist */
    }
    await queryRunner.query(`
      CREATE UNIQUE INDEX \`IDX_estr_entity_section_tag\`
      ON \`entity_section_tag_rules\` (\`entity_type\`, \`section_key\`, \`required_tag_id\`)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(
        `ALTER TABLE \`entity_section_tag_rules\` DROP INDEX \`IDX_estr_entity_section_tag\``
      );
    } catch {
      /* ignore */
    }
    await queryRunner.query(`
      CREATE UNIQUE INDEX \`IDX_estr_entity_section\`
      ON \`entity_section_tag_rules\` (\`entity_type\`, \`section_key\`)
    `);
  }
}
