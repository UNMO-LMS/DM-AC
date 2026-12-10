import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class RemoveFulcrumFromContract1771552790343 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        try {
            await queryRunner.dropColumn("contracts", "fulcrum");
        } catch (e: any) {
            if (!e.message?.includes("was not found")) throw e;
            console.log("SKIPPED: 'fulcrum' column already dropped from 'contracts'");
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn("contracts", new TableColumn({
            name: "fulcrum",
            type: "enum",
            enum: ["Yes", "No"],
            default: "'No'"
        }));
    }

}
