import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddCategoryToMachine1771958146902 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        try {
            await queryRunner.addColumn("machines", new TableColumn({
                name: "category",
                type: "enum",
                enum: ["machine", "process", "subcontractor"],
                default: "'machine'"
            }));
        } catch (e: any) {
            if (e.errno !== 1060) throw e;
            console.log("SKIPPED: 'category' already exists on 'machines'");
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("machines", "category");
    }

}
