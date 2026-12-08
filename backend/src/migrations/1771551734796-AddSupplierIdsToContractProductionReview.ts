import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from "typeorm";

export class AddSupplierIdsToContractProductionReview1771551734796 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        try {
            await queryRunner.addColumn("contract_production_review", new TableColumn({
                name: "coatingSupplierId",
                type: "int",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: coatingSupplierId already exists");
        }

        try {
            await queryRunner.addColumn("contract_production_review", new TableColumn({
                name: "subConSupplierId",
                type: "int",
                isNullable: true
            }));
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: subConSupplierId already exists");
        }

        try {
            await queryRunner.createForeignKey("contract_production_review", new TableForeignKey({
                columnNames: ["coatingSupplierId"],
                referencedColumnNames: ["id"],
                referencedTableName: "vendors",
                onDelete: "SET NULL"
            }));
        } catch (e: any) {
            if (e.errno !== 1061 && e.errno !== 1826 && e.code !== 'ER_FK_DUP_NAME') throw e;
            console.log("SKIPPED: FK for coatingSupplierId already exists");
        }

        try {
            await queryRunner.createForeignKey("contract_production_review", new TableForeignKey({
                columnNames: ["subConSupplierId"],
                referencedColumnNames: ["id"],
                referencedTableName: "vendors",
                onDelete: "SET NULL"
            }));
        } catch (e: any) {
            if (e.errno !== 1061 && e.errno !== 1826 && e.code !== 'ER_FK_DUP_NAME') throw e;
            console.log("SKIPPED: FK for subConSupplierId already exists");
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("contract_production_review");

        const coatingForeignKey = table!.foreignKeys.find(fk => fk.columnNames.indexOf("coatingSupplierId") !== -1);
        if (coatingForeignKey) await queryRunner.dropForeignKey("contract_production_review", coatingForeignKey);

        const subConForeignKey = table!.foreignKeys.find(fk => fk.columnNames.indexOf("subConSupplierId") !== -1);
        if (subConForeignKey) await queryRunner.dropForeignKey("contract_production_review", subConForeignKey);

        await queryRunner.dropColumn("contract_production_review", "coatingSupplierId");
        await queryRunner.dropColumn("contract_production_review", "subConSupplierId");
    }

}
