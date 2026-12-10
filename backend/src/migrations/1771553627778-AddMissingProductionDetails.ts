import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddMissingProductionDetails1771553627778 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        try {
            await queryRunner.addColumns("contract_production_review", [
                new TableColumn({ name: "routingDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "programmeDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "customerReqDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "capacityDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "coatingType", type: "varchar", length: "255", isNullable: true }),
                new TableColumn({ name: "testingDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "specialToolingDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "subConDetails", type: "text", isNullable: true }),
                new TableColumn({ name: "deliveryTimescaleDetails", type: "text", isNullable: true }),
            ]);
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: production columns already exist");
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumns("contract_production_review", [
            "routingDetails",
            "programmeDetails",
            "customerReqDetails",
            "capacityDetails",
            "coatingType",
            "testingDetails",
            "specialToolingDetails",
            "subConDetails",
            "deliveryTimescaleDetails",
        ]);
    }

}
