import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Allow job material allocations from warehouse on-hand that was never
 * received via a GRN (e.g. opening stock set on item create).
 */
export class NullableGrnItemOnJobMaterialAllocation1793200000000 implements MigrationInterface {
  name = "NullableGrnItemOnJobMaterialAllocation1793200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("job_material_allocations");
    if (!table) return;

    const col = table.findColumnByName("grn_item_id");
    if (!col || col.isNullable) return;

    const fk = table.foreignKeys.find((f) => f.columnNames.includes("grn_item_id"));
    if (fk) {
      await queryRunner.dropForeignKey("job_material_allocations", fk);
    }

    await queryRunner.query(
      `ALTER TABLE \`job_material_allocations\` MODIFY \`grn_item_id\` int NULL`
    );

    // Recreate FK as nullable (SET NULL on delete)
    try {
      await queryRunner.query(`
        ALTER TABLE \`job_material_allocations\`
        ADD CONSTRAINT \`FK_job_material_alloc_grn_item_nullable\`
        FOREIGN KEY (\`grn_item_id\`) REFERENCES \`goods_receipt_items\`(\`id\`)
        ON DELETE SET NULL ON UPDATE NO ACTION
      `);
    } catch (err) {
      console.warn(
        "[NullableGrnItemOnJobMaterialAllocation] Could not recreate FK (column is still nullable):",
        err
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("job_material_allocations");
    if (!table) return;

    const fk = table.foreignKeys.find((f) => f.columnNames.includes("grn_item_id"));
    if (fk) {
      await queryRunner.dropForeignKey("job_material_allocations", fk);
    }

    await queryRunner.query(
      `DELETE FROM \`job_material_allocations\` WHERE \`grn_item_id\` IS NULL`
    );
    await queryRunner.query(
      `ALTER TABLE \`job_material_allocations\` MODIFY \`grn_item_id\` int NOT NULL`
    );
  }
}
