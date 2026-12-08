import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateDespatchNotesAndHistories1823000000000 implements MigrationInterface {
  name = "CreateDespatchNotesAndHistories1823000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`despatch_notes\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`sales_order_id\` int NOT NULL,
        \`despatch_number\` varchar(100) NOT NULL,
        \`customer_name\` varchar(255) NULL,
        \`customer_po\` varchar(255) NULL,
        \`sales_order_number\` varchar(100) NULL,
        \`shipping_address\` text NULL,
        \`package_length\` varchar(50) NULL,
        \`package_width\` varchar(50) NULL,
        \`package_height\` varchar(50) NULL,
        \`package_weight\` varchar(50) NULL,
        \`box_dimensions_text\` varchar(255) NULL,
        \`notes\` text NULL,
        \`version\` int NOT NULL DEFAULT 1,
        \`created_by_user_id\` int NULL,
        \`created_by_name\` varchar(255) NULL,
        \`updated_by_user_id\` int NULL,
        \`updated_by_name\` varchar(255) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        INDEX \`IDX_DN_SALES_ORDER\` (\`sales_order_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`despatch_note_histories\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`despatch_note_id\` int NOT NULL,
        \`sales_order_id\` int NOT NULL,
        \`version\` int NOT NULL,
        \`box_dimensions_text\` varchar(255) NULL,
        \`package_length\` varchar(50) NULL,
        \`package_width\` varchar(50) NULL,
        \`package_height\` varchar(50) NULL,
        \`package_weight\` varchar(50) NULL,
        \`notes\` text NULL,
        \`items_snapshot\` longtext NULL,
        \`updated_by_user_id\` int NULL,
        \`updated_by_name\` varchar(255) NULL,
        \`summary\` varchar(500) NULL,
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        INDEX \`IDX_DNH_DESPATCH_NOTE\` (\`despatch_note_id\`),
        INDEX \`IDX_DNH_SALES_ORDER\` (\`sales_order_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`despatch_note_histories\``);
    await queryRunner.query(`DROP TABLE IF EXISTS \`despatch_notes\``);
  }
}
