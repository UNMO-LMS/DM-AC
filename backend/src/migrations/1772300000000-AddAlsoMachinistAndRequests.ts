import { MigrationInterface, QueryRunner, Table, TableForeignKey } from "typeorm";

export class AddAlsoMachinistAndRequests1772300000000 implements MigrationInterface {
  name = "AddAlsoMachinistAndRequests1772300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(`
        ALTER TABLE \`users\`
        ADD COLUMN \`also_machinist_approved_at\` datetime NULL
      `);
    } catch (e) {
      console.log("Column 'also_machinist_approved_at' already exists, skipping...");
    }

    try {
      await queryRunner.createTable(
        new Table({
          name: "machinist_requests",
          columns: [
            {
              name: "id",
              type: "int",
              isPrimary: true,
              isGenerated: true,
              generationStrategy: "increment",
            },
            {
              name: "user_id",
              type: "int",
              isNullable: false,
            },
            {
              name: "status",
              type: "varchar",
              length: "20",
              default: "'pending'",
            },
            {
              name: "requested_machine_ids",
              type: "json",
              isNullable: true,
            },
            {
              name: "pin_hash",
              type: "varchar",
              length: "255",
              isNullable: true,
            },
            {
              name: "requested_at",
              type: "datetime",
              default: "CURRENT_TIMESTAMP",
            },
            {
              name: "approved_at",
              type: "datetime",
              isNullable: true,
            },
            {
              name: "approved_by_id",
              type: "int",
              isNullable: true,
            },
          ],
        }),
        true
      );
    } catch (e) {
      console.log("Table 'machinist_requests' already exists, skipping...");
    }

    try {
      await queryRunner.createForeignKey(
        "machinist_requests",
        new TableForeignKey({
          name: "FK_machinist_requests_user_id",
          columnNames: ["user_id"],
          referencedColumnNames: ["id"],
          referencedTableName: "users",
          onDelete: "CASCADE",
        })
      );
    } catch (e) {
      console.log("ForeignKey 'FK_machinist_requests_user_id' already exists, skipping...");
    }

    try {
      await queryRunner.createForeignKey(
        "machinist_requests",
        new TableForeignKey({
          name: "FK_machinist_requests_approved_by_id",
          columnNames: ["approved_by_id"],
          referencedColumnNames: ["id"],
          referencedTableName: "users",
          onDelete: "SET NULL",
        })
      );
    } catch (e) {
      console.log("ForeignKey 'FK_machinist_requests_approved_by_id' already exists, skipping...");
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey("machinist_requests", "FK_machinist_requests_approved_by_id");
    await queryRunner.dropForeignKey("machinist_requests", "FK_machinist_requests_user_id");
    await queryRunner.dropTable("machinist_requests");
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`also_machinist_approved_at\``);
  }
}
