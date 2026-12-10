import { MigrationInterface, QueryRunner } from "typeorm";

export class CreateItemCustomers1799300000000 implements MigrationInterface {
  name = "CreateItemCustomers1799300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS \`item_customers\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`item_id\` int NOT NULL,
        \`customer_id\` int NOT NULL,
        \`matched_keyword\` varchar(64) NULL,
        \`source\` varchar(16) NOT NULL DEFAULT 'auto',
        \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        PRIMARY KEY (\`id\`),
        UNIQUE KEY \`UQ_item_customers_item_customer\` (\`item_id\`, \`customer_id\`),
        KEY \`IDX_item_customers_item_id\` (\`item_id\`),
        KEY \`IDX_item_customers_customer_id\` (\`customer_id\`),
        CONSTRAINT \`FK_item_customers_item\` FOREIGN KEY (\`item_id\`) REFERENCES \`items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT \`FK_item_customers_customer\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS \`item_customers\``);
  }
}
