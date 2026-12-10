import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddReplyToMessageIdToChatMessage1772200000000 implements MigrationInterface {
    name = 'AddReplyToMessageIdToChatMessage1772200000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn("chat_messages", new TableColumn({
            name: "reply_to_message_id",
            type: "int",
            isNullable: true,
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("chat_messages", "reply_to_message_id");
    }
}
