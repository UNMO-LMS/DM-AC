import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddLocationAndPhotoToClockSessions1781541600000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumns("clock_sessions", [
            new TableColumn({
                name: "clock_in_location",
                type: "varchar",
                length: "500",
                isNullable: true
            }),
            new TableColumn({
                name: "clock_in_photo_url",
                type: "varchar",
                length: "255",
                isNullable: true
            }),
            new TableColumn({
                name: "clock_out_location",
                type: "varchar",
                length: "500",
                isNullable: true
            }),
            new TableColumn({
                name: "clock_out_photo_url",
                type: "varchar",
                length: "255",
                isNullable: true
            })
        ]);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("clock_sessions", "clock_in_location");
        await queryRunner.dropColumn("clock_sessions", "clock_in_photo_url");
        await queryRunner.dropColumn("clock_sessions", "clock_out_location");
        await queryRunner.dropColumn("clock_sessions", "clock_out_photo_url");
    }
}
