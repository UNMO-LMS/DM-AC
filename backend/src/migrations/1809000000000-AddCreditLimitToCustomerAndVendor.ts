import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddCreditLimitToCustomerAndVendor1809000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add creditLimit to customers table
        await queryRunner.addColumn(
            "customers",
            new TableColumn({
                name: "creditLimit",
                type: "decimal",
                precision: 12,
                scale: 2,
                isNullable: true,
                default: null
            })
        );

        // Add creditLimit to vendors table
        await queryRunner.addColumn(
            "vendors",
            new TableColumn({
                name: "creditLimit",
                type: "decimal",
                precision: 12,
                scale: 2,
                isNullable: true,
                default: null
            })
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("customers", "creditLimit");
        await queryRunner.dropColumn("vendors", "creditLimit");
    }
}
