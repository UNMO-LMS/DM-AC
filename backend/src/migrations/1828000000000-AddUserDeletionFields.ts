import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddUserDeletionFields1828000000000 implements MigrationInterface {
    name = 'AddUserDeletionFields1828000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("users");
        
        if (table && !table.findColumnByName("deleted_at")) {
            await queryRunner.addColumn("users", new TableColumn({
                name: "deleted_at",
                type: "datetime",
                isNullable: true,
            }));
        }

        if (table && !table.findColumnByName("deletion_requested_at")) {
            await queryRunner.addColumn("users", new TableColumn({
                name: "deletion_requested_at",
                type: "datetime",
                isNullable: true,
            }));
        }

        if (table && !table.findColumnByName("deletion_requested_by")) {
            await queryRunner.addColumn("users", new TableColumn({
                name: "deletion_requested_by",
                type: "int",
                isNullable: true,
            }));
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("users");

        if (table && table.findColumnByName("deletion_requested_by")) {
            await queryRunner.dropColumn("users", "deletion_requested_by");
        }
        if (table && table.findColumnByName("deletion_requested_at")) {
            await queryRunner.dropColumn("users", "deletion_requested_at");
        }
        if (table && table.findColumnByName("deleted_at")) {
            await queryRunner.dropColumn("users", "deleted_at");
        }
    }
}
