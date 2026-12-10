import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class CreateUserRoleHistory1794000000000 implements MigrationInterface {
    name = "CreateUserRoleHistory1794000000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        const tableExists = await queryRunner.hasTable("user_role_history");
        if (!tableExists) {
            await queryRunner.createTable(
                new Table({
                    name: "user_role_history",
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
                            name: "old_role",
                            type: "varchar",
                            length: "30",
                            isNullable: true,
                        },
                        {
                            name: "new_role",
                            type: "varchar",
                            length: "30",
                            isNullable: false,
                        },
                        {
                            name: "changed_by_user_id",
                            type: "int",
                            isNullable: true,
                        },
                        {
                            name: "changed_at",
                            type: "datetime",
                            default: "CURRENT_TIMESTAMP",
                        },
                    ],
                }),
                true
            );
        }

        try {
            await queryRunner.createIndex(
                "user_role_history",
                new TableIndex({
                    name: "IDX_user_role_history_user_id",
                    columnNames: ["user_id"],
                })
            );
        } catch (err) {
            // index may already exist from a previous partial migration run
        }

        try {
            await queryRunner.createIndex(
                "user_role_history",
                new TableIndex({
                    name: "IDX_user_role_history_changed_at",
                    columnNames: ["changed_at"],
                })
            );
        } catch (err) {
            // index may already exist from a previous partial migration run
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const tableExists = await queryRunner.hasTable("user_role_history");
        if (tableExists) {
            await queryRunner.dropTable("user_role_history");
        }
    }
}
