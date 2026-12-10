import { MigrationInterface, QueryRunner } from "typeorm";

export class AllowMultipleGrnsPerPo1771900000000 implements MigrationInterface {
  name = "AllowMultipleGrnsPerPo1771900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 80)}... (${err.code || err})`);
      }
    };

    await safeQuery(
      `ALTER TABLE \`goods_receipts\` DROP FOREIGN KEY \`FK_f03f68a6a9c40e2ff70c9399884\``
    );
    await safeQuery(
      `DROP INDEX \`IDX_f03f68a6a9c40e2ff70c939988\` ON \`goods_receipts\``
    );
    await safeQuery(
      `CREATE INDEX \`IDX_goods_receipts_po_id\` ON \`goods_receipts\` (\`po_id\`)`
    );
    await safeQuery(
      `ALTER TABLE \`goods_receipts\` ADD CONSTRAINT \`FK_f03f68a6a9c40e2ff70c9399884\` FOREIGN KEY (\`po_id\`) REFERENCES \`purchase_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`goods_receipts\` DROP FOREIGN KEY \`FK_f03f68a6a9c40e2ff70c9399884\``
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_goods_receipts_po_id\` ON \`goods_receipts\``
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`IDX_f03f68a6a9c40e2ff70c939988\` ON \`goods_receipts\` (\`po_id\`)`
    );
    await queryRunner.query(
      `ALTER TABLE \`goods_receipts\` ADD CONSTRAINT \`FK_f03f68a6a9c40e2ff70c9399884\` FOREIGN KEY (\`po_id\`) REFERENCES \`purchase_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`
    );
  }
}
