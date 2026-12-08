import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddIsWonToQuotationItem1810000000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn(
            "quotation_items",
            new TableColumn({
                name: "isWon",
                type: "boolean",
                isNullable: false,
                default: true // Default to true so existing won quotes maintain their items as won
            })
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("quotation_items", "isWon");
    }
}
