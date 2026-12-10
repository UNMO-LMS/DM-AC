import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from "typeorm";

export class CreateClockRecordsTable1772243854333 implements MigrationInterface {
    name = 'CreateClockRecordsTable1772243854333'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query("DROP TABLE IF EXISTS `clock_records`");

        await queryRunner.createTable(new Table({
            name: "clock_records",
            columns: [
                {
                    name: "id",
                    type: "int",
                    isPrimary: true,
                    isGenerated: true,
                    generationStrategy: "increment"
                },
                {
                    name: "user_id",
                    type: "int"
                },
                {
                    name: "date",
                    type: "date"
                },
                {
                    name: "clock_in_at",
                    type: "datetime",
                    isNullable: true
                },
                {
                    name: "clock_out_at",
                    type: "datetime",
                    isNullable: true
                },
                {
                    name: "total_minutes",
                    type: "int",
                    isNullable: true
                },
                {
                    name: "created_at",
                    type: "datetime",
                    default: "CURRENT_TIMESTAMP"
                },
                {
                    name: "updated_at",
                    type: "datetime",
                    default: "CURRENT_TIMESTAMP",
                    onUpdate: "CURRENT_TIMESTAMP"
                }
            ]
        }), true);

        await queryRunner.createIndex("clock_records", new TableIndex({
            name: "IDX_clock_records_user_id_date",
            columnNames: ["user_id", "date"],
            isUnique: true
        }));

        await queryRunner.createForeignKey("clock_records", new TableForeignKey({
            name: "FK_clock_records_user_id",
            columnNames: ["user_id"],
            referencedColumnNames: ["id"],
            referencedTableName: "users",
            onDelete: "CASCADE"
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropForeignKey("clock_records", "FK_clock_records_user_id");
        await queryRunner.dropIndex("clock_records", "IDX_clock_records_user_id_date");
        await queryRunner.dropTable("clock_records");
    }
}
