import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCalendarFieldsToPurchaseOrderItems1770295000000 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        const table = await queryRunner.getTable("purchase_order_items");
        const hasAddToCalendar = table?.findColumnByName("add_to_calendar");
        const hasCalendarEventId = table?.findColumnByName("calendar_event_id");

        if (!hasAddToCalendar) {
            await queryRunner.query(`
                ALTER TABLE purchase_order_items
                ADD COLUMN add_to_calendar TINYINT(1) NOT NULL DEFAULT 0 AFTER expected_receive_date;
            `);
        }

        if (!hasCalendarEventId) {
            await queryRunner.query(`
                ALTER TABLE purchase_order_items
                ADD COLUMN calendar_event_id INT NULL AFTER add_to_calendar;
            `);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("purchase_order_items", "calendar_event_id");
        await queryRunner.dropColumn("purchase_order_items", "add_to_calendar");
    }

}
