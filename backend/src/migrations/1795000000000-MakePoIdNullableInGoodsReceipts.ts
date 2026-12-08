import { MigrationInterface, QueryRunner } from "typeorm";

export class MakePoIdNullableInGoodsReceipts1795000000000 implements MigrationInterface {
  name = "MakePoIdNullableInGoodsReceipts1795000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(
        `ALTER TABLE \`goods_receipts\` DROP FOREIGN KEY \`FK_f03f68a6a9c40e2ff70c9399884\``
      );
    } catch (e) {
      console.warn("Failed to drop FK constraint by name, querying metadata...", e);
      const rows = await queryRunner.query(`
        SELECT CONSTRAINT_NAME
        FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'goods_receipts'
          AND COLUMN_NAME = 'po_id'
          AND REFERENCED_TABLE_NAME = 'purchase_orders'
      `);
      if (rows && rows.length > 0) {
        const fkName = rows[0].CONSTRAINT_NAME || rows[0].constraint_name;
        if (fkName) {
          await queryRunner.query(`ALTER TABLE \`goods_receipts\` DROP FOREIGN KEY \`${fkName}\``);
        }
      }
    }

    // Modify po_id column to be nullable
    await queryRunner.query(
      `ALTER TABLE \`goods_receipts\` MODIFY COLUMN \`po_id\` int NULL`
    );

    // Re-add foreign key constraint with cascade
    await queryRunner.query(
      `ALTER TABLE \`goods_receipts\` ADD CONSTRAINT \`FK_f03f68a6a9c40e2ff70c9399884\` FOREIGN KEY (\`po_id\`) REFERENCES \`purchase_orders\` (\`id\`) ON DELETE CASCADE`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(`ALTER TABLE \`goods_receipts\` DROP FOREIGN KEY \`FK_f03f68a6a9c40e2ff70c9399884\``);
    } catch {}
    await queryRunner.query(`ALTER TABLE \`goods_receipts\` MODIFY COLUMN \`po_id\` int NOT NULL`);
    try {
      await queryRunner.query(
        `ALTER TABLE \`goods_receipts\` ADD CONSTRAINT \`FK_f03f68a6a9c40e2ff70c9399884\` FOREIGN KEY (\`po_id\`) REFERENCES \`purchase_orders\` (\`id\`) ON DELETE CASCADE`
      );
    } catch {}
  }
}
