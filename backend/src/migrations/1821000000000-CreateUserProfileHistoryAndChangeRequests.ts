import { MigrationInterface, QueryRunner, Table, TableIndex } from "typeorm";

export class CreateUserProfileHistoryAndChangeRequests1821000000000 implements MigrationInterface {
    name = "CreateUserProfileHistoryAndChangeRequests1821000000000";

    public async up(queryRunner: QueryRunner): Promise<void> {
        // 1. user_profile_history
        const historyExists = await queryRunner.hasTable("user_profile_history");
        if (!historyExists) {
            await queryRunner.createTable(
                new Table({
                    name: "user_profile_history",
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
                            name: "field_name",
                            type: "varchar",
                            length: "100",
                            isNullable: false,
                        },
                        {
                            name: "old_value",
                            type: "text",
                            isNullable: true,
                        },
                        {
                            name: "new_value",
                            type: "text",
                            isNullable: true,
                        },
                        {
                            name: "changed_by_user_id",
                            type: "int",
                            isNullable: true,
                        },
                        {
                            name: "changed_by_name",
                            type: "varchar",
                            length: "150",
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
                "user_profile_history",
                new TableIndex({
                    name: "IDX_user_profile_history_user_id",
                    columnNames: ["user_id"],
                })
            );
        } catch {}

        try {
            await queryRunner.createIndex(
                "user_profile_history",
                new TableIndex({
                    name: "IDX_user_profile_history_changed_at",
                    columnNames: ["changed_at"],
                })
            );
        } catch {}

        // 2. user_profile_change_requests
        const reqExists = await queryRunner.hasTable("user_profile_change_requests");
        if (!reqExists) {
            await queryRunner.createTable(
                new Table({
                    name: "user_profile_change_requests",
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
                            name: "manager_id",
                            type: "int",
                            isNullable: true,
                        },
                        {
                            name: "status",
                            type: "varchar",
                            length: "20",
                            default: "'pending'",
                        },
                        {
                            name: "proposed_changes",
                            type: "text",
                            isNullable: false,
                        },
                        {
                            name: "rejection_reason",
                            type: "text",
                            isNullable: true,
                        },
                        {
                            name: "reviewed_by_user_id",
                            type: "int",
                            isNullable: true,
                        },
                        {
                            name: "reviewed_by_name",
                            type: "varchar",
                            length: "150",
                            isNullable: true,
                        },
                        {
                            name: "created_at",
                            type: "datetime",
                            default: "CURRENT_TIMESTAMP",
                        },
                        {
                            name: "updated_at",
                            type: "datetime",
                            default: "CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP",
                        },
                    ],
                }),
                true
            );
        }

        try {
            await queryRunner.createIndex(
                "user_profile_change_requests",
                new TableIndex({
                    name: "IDX_user_profile_change_requests_user_id",
                    columnNames: ["user_id"],
                })
            );
        } catch {}

        try {
            await queryRunner.createIndex(
                "user_profile_change_requests",
                new TableIndex({
                    name: "IDX_user_profile_change_requests_manager_id",
                    columnNames: ["manager_id"],
                })
            );
        } catch {}
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasTable("user_profile_change_requests")) {
            await queryRunner.dropTable("user_profile_change_requests");
        }
        if (await queryRunner.hasTable("user_profile_history")) {
            await queryRunner.dropTable("user_profile_history");
        }
    }
}
