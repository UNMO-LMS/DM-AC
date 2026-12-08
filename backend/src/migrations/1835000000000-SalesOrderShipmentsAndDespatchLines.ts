import { MigrationInterface, QueryRunner } from "typeorm";

export class SalesOrderShipmentsAndDespatchLines1835000000000 implements MigrationInterface {
  name = "SalesOrderShipmentsAndDespatchLines1835000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`despatch_notes\` ADD \`shipment_seq\` int NULL`
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`despatch_note_lines\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`despatch_note_id\` int NOT NULL,
        \`sales_order_item_id\` int NOT NULL,
        \`quantity_shipped\` decimal(12,3) NOT NULL,
        \`unit\` varchar(32) NULL,
        INDEX \`IDX_DNL_DESPATCH_NOTE\` (\`despatch_note_id\`),
        PRIMARY KEY (\`id\`)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`despatch_note_lines\``);
    await queryRunner.query(`ALTER TABLE \`despatch_notes\` DROP COLUMN \`shipment_seq\``);
  }
}
