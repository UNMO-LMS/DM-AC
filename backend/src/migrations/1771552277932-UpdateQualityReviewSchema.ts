import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class UpdateQualityReviewSchema1771552277932 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add additionalDocsDetails
        try {
            await queryRunner.addColumn("contract_quality_review", new TableColumn({
                name: "additionalDocsDetails",
                type: "text",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: additionalDocsDetails already exists");
        }

        // Add coatingsCaptured
        try {
            await queryRunner.addColumn("contract_quality_review", new TableColumn({
                name: "coatingsCaptured",
                type: "varchar",
                length: "255",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: coatingsCaptured already exists");
        }

        // Rename marketingDetails to markingDetails
        try {
            await queryRunner.renameColumn("contract_quality_review", "marketingDetails", "markingDetails");
        } catch (e: any) {
            if (e.errno && e.errno !== 1054) throw e;
            console.log("SKIPPED: marketingDetails not found to rename");
        }

        // Change Enums to Varchar
        // inspectionRequired
        try {
            await queryRunner.changeColumn("contract_quality_review", "inspectionRequired", new TableColumn({
                name: "inspectionRequired",
                type: "varchar",
                length: "255",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno && e.errno !== 1054) throw e;
            console.log("SKIPPED: inspectionRequired not found to change");
        }

        // require100Inspection
        try {
            await queryRunner.changeColumn("contract_quality_review", "require100Inspection", new TableColumn({
                name: "require100Inspection",
                type: "varchar",
                length: "255",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno && e.errno !== 1054) throw e;
            console.log("SKIPPED: require100Inspection not found to change");
        }

        // platingCoatingSpecs
        try {
            await queryRunner.changeColumn("contract_quality_review", "platingCoatingSpecs", new TableColumn({
                name: "platingCoatingSpecs",
                type: "varchar",
                length: "255",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno && e.errno !== 1054) throw e;
            console.log("SKIPPED: platingCoatingSpecs not found to change");
        }

        // testingCaptured
        try {
            await queryRunner.changeColumn("contract_quality_review", "testingCaptured", new TableColumn({
                name: "testingCaptured",
                type: "varchar",
                length: "255",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno && e.errno !== 1054) throw e;
            console.log("SKIPPED: testingCaptured not found to change");
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Revert columns to Enum
        await queryRunner.changeColumn("contract_quality_review", "testingCaptured", new TableColumn({
            name: "testingCaptured",
            type: "enum",
            enum: ["Yes", "No"],
            isNullable: false
        }));

        await queryRunner.changeColumn("contract_quality_review", "platingCoatingSpecs", new TableColumn({
            name: "platingCoatingSpecs",
            type: "enum",
            enum: ["Yes", "No"],
            isNullable: false
        }));

        await queryRunner.changeColumn("contract_quality_review", "require100Inspection", new TableColumn({
            name: "require100Inspection",
            type: "enum",
            enum: ["Yes", "No"],
            isNullable: false
        }));

        await queryRunner.changeColumn("contract_quality_review", "inspectionRequired", new TableColumn({
            name: "inspectionRequired",
            type: "enum",
            enum: ["Yes", "No"],
            isNullable: false
        }));

        // Rename back
        await queryRunner.renameColumn("contract_quality_review", "markingDetails", "marketingDetails");

        // Drop added columns
        await queryRunner.dropColumn("contract_quality_review", "coatingsCaptured");
        await queryRunner.dropColumn("contract_quality_review", "additionalDocsDetails");
    }

}
