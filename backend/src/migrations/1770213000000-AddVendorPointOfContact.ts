import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddVendorPointOfContact1770213000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("vendors");
        const column = table?.findColumnByName("pointOfContact");
        if (!column) {
            await queryRunner.addColumn("vendors", new TableColumn({
                name: "pointOfContact",
                type: "varchar",
                length: "150",
                isNullable: true
            }));
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("vendors");
        const column = table?.findColumnByName("pointOfContact");
        if (column) {
            await queryRunner.dropColumn("vendors", "pointOfContact");
        }
    }

}
