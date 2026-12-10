import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateEntitySectionSequence1793000000002 implements MigrationInterface {
  name = "CreateEntitySectionSequence1793000000002";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`entity_section_sequences\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`entity_type\` varchar(50) NOT NULL,
        \`section_key\` varchar(100) NOT NULL,
        \`sort_order\` int NOT NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE INDEX \`IDX_ess_entity_section\` (\`entity_type\`, \`section_key\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB
    `);

    const defaults: Array<[string, string, number]> = [
      ["quotation", "quotation_information", 1],
      ["quotation", "timeline_commercial_terms", 2],
      ["quotation", "quotation_items", 3],
      ["customer", "customer_information", 1],
      ["customer", "billing_compliance_details", 2],
      ["customer", "point_of_contact", 3],
    ];

    for (const [entityType, sectionKey, sortOrder] of defaults) {
      await queryRunner.query(
        `INSERT IGNORE INTO \`entity_section_sequences\` (\`entity_type\`, \`section_key\`, \`sort_order\`)
         VALUES (?, ?, ?)`,
        [entityType, sectionKey, sortOrder]
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`entity_section_sequences\``);
  }
}
