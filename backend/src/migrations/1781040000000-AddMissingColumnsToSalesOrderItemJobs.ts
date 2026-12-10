import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddMissingColumnsToSalesOrderItemJobs1781040000000 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = "sales_order_item_jobs";
        
        const hasJobType = await queryRunner.hasColumn(table, "job_type");
        if (!hasJobType) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "job_type",
                type: "enum",
                enum: ["Production", "Scheduling"],
                default: "'Scheduling'"
            }));
        }

        const hasResourcesAllocated = await queryRunner.hasColumn(table, "resources_allocated");
        if (!hasResourcesAllocated) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "resources_allocated",
                type: "boolean",
                default: false
            }));
        }

        const hasAllocationDate = await queryRunner.hasColumn(table, "allocation_date");
        if (!hasAllocationDate) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "allocation_date",
                type: "datetime",
                isNullable: true
            }));
        }

        const hasParentJobId = await queryRunner.hasColumn(table, "parent_job_id");
        if (!hasParentJobId) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "parent_job_id",
                type: "int",
                isNullable: true
            }));
        }

        const hasDismissedStockPrompt = await queryRunner.hasColumn(table, "dismissed_stock_prompt");
        if (!hasDismissedStockPrompt) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "dismissed_stock_prompt",
                type: "boolean",
                default: false
            }));
        }

        const hasEstSetupTime = await queryRunner.hasColumn(table, "estimated_setup_time_minutes");
        if (!hasEstSetupTime) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "estimated_setup_time_minutes",
                type: "int",
                isNullable: true
            }));
        }

        const hasEstRuntime = await queryRunner.hasColumn(table, "estimated_runtime_minutes");
        if (!hasEstRuntime) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "estimated_runtime_minutes",
                type: "int",
                isNullable: true
            }));
        }

        const hasReqMachine = await queryRunner.hasColumn(table, "required_machine_type");
        if (!hasReqMachine) {
            await queryRunner.addColumn(table, new TableColumn({
                name: "required_machine_type",
                type: "varchar",
                length: "255",
                isNullable: true
            }));
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Safe down migration is optional since it's an additive schema fix
    }
}
