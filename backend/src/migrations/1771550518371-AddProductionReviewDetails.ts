import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProductionReviewDetails1771550518371 implements MigrationInterface {
    name = 'AddProductionReviewDetails1771550518371'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Safe drop of potential conflicting keys/indexes
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` DROP FOREIGN KEY \`FK_user_machines_machine\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` DROP FOREIGN KEY \`FK_user_machines_user\``); } catch (err) { }
        try { await queryRunner.query(`DROP INDEX \`IDX_user_machines_user_machine\` ON \`user_machines\``); } catch (err) { }

        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`routingDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`programmeDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`customerReqDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`capacityDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`coatingType\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`testingDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`specialToolingDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`subConDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` ADD \`deliveryTimescaleDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`phone\` \`phone\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`gender\` \`gender\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`country\` \`country\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`designation\` \`designation\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`profileImage\` \`profileImage\` longtext NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`approval_token\` \`approval_token\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`approved_at\` \`approved_at\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`rejected_at\` \`rejected_at\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`blocked_at\` \`blocked_at\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`resetToken\` \`resetToken\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`resetTokenExpiresAt\` \`resetTokenExpiresAt\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`last_seen_at\` \`last_seen_at\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`pin_hash\` \`pin_hash\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` DROP FOREIGN KEY \`FK_f44b6030adb3b9abd5f899c5d1e\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` DROP FOREIGN KEY \`FK_5a690d4e030eb466f2e5b763283\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` DROP FOREIGN KEY \`FK_3d9e5e192c0e714b4352c7dc2c4\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` CHANGE \`customerId\` \`customerId\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` CHANGE \`userId\` \`userId\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` CHANGE \`parentCommentId\` \`parentCommentId\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`emailAddress\` \`emailAddress\` varchar(150) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`shippingMethod\` \`shippingMethod\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`address\` \`address\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`billingAddress\` \`billingAddress\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`shippingAddress\` \`shippingAddress\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`paymentTerms\` \`paymentTerms\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`points_of_contact\` \`points_of_contact\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` DROP FOREIGN KEY \`FK_884027863b66f5e9eabaaa956bd\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` CHANGE \`attachment_path\` \`attachment_path\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` CHANGE \`quotation_id\` \`quotation_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP FOREIGN KEY \`FK_c9e2dea84928feba1d24874c160\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`item_subtitle\` \`item_subtitle\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`total\` \`total\` decimal(10,2) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`item_id\` \`item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`quotation_id\` \`quotation_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` DROP FOREIGN KEY \`FK_6c655818e6753ed41eb755b8bcb\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_id\` \`customer_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_name\` \`customer_name\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_phone\` \`customer_phone\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_email\` \`customer_email\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_address\` \`customer_address\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`shipping_method\` \`shipping_method\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`payment_terms\` \`payment_terms\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_notes\` \`customer_notes\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_po\` \`customer_po\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`status\` \`status\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`priority\` \`priority\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`currency_code\` \`currency_code\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_tier\` \`customer_tier\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`sales_person\` \`sales_person\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`last_modified_by\` \`last_modified_by\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`expiration_date\` \`expiration_date\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`quoted_date\` \`quoted_date\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`low_priority_date\` \`low_priority_date\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`moderate_priority_date\` \`moderate_priority_date\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`high_priority_date\` \`high_priority_date\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`subtotal\` \`subtotal\` decimal(10,2) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`tax_amount\` \`tax_amount\` decimal(10,2) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`total_amount\` \`total_amount\` decimal(10,2) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`pointOfContact\` \`pointOfContact\` varchar(150) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`emailAddress\` \`emailAddress\` varchar(150) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`shippingMethod\` \`shippingMethod\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`address\` \`address\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`shippingAddress\` \`shippingAddress\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`billingAddress\` \`billingAddress\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`paymentTerms\` \`paymentTerms\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`speciality\` \`speciality\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`accounting_code\` \`accounting_code\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`item_notes\` \`item_notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`expected_receive_date\` \`expected_receive_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`add_to_calendar\` \`add_to_calendar\` tinyint(1) NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`calendar_event_id\` \`calendar_event_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`parent_item_id\` \`parent_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`item_id\` \`item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_comments\` CHANGE \`attachment_path\` \`attachment_path\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`po_attachments\` CHANGE \`file_size\` \`file_size\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP FOREIGN KEY \`FK_bdab0ead28df1ee5283a111d1af\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`item_subtitle\` \`item_subtitle\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`ordered_date\` \`ordered_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`production_due_date\` \`production_due_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`ship_by_date\` \`ship_by_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`delivery_due_date\` \`delivery_due_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`estimated_low_priority_date\` \`estimated_low_priority_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`estimated_moderate_priority_date\` \`estimated_moderate_priority_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`item_id\` \`item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` DROP FOREIGN KEY \`FK_4c42c33a1d146ea64014acf18ea\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` CHANGE \`attachment_path\` \`attachment_path\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` DROP FOREIGN KEY \`FK_1fb56bee917dfd98ada56d626de\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_name\` \`customer_name\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_phone\` \`customer_phone\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_email\` \`customer_email\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_address\` \`customer_address\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`shipping_method\` \`shipping_method\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`payment_terms\` \`payment_terms\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_po\` \`customer_po\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_notes\` \`customer_notes\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`status\` \`status\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`priority\` \`priority\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`payment_status\` \`payment_status\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`shipped_status\` \`shipped_status\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`currency_code\` \`currency_code\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_tier\` \`customer_tier\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`sales_person\` \`sales_person\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_id\` \`customer_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` DROP FOREIGN KEY \`FK_643855f71468af7c801a7e063ac\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`priority\` \`priority\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`due_date\` \`due_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`job_notes\` \`job_notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`allocation_date\` \`allocation_date\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`estimated_setup_time_minutes\` \`estimated_setup_time_minutes\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`estimated_runtime_minutes\` \`estimated_runtime_minutes\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`required_machine_type\` \`required_machine_type\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`earliest_start_date\` \`earliest_start_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`latest_completion_date\` \`latest_completion_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`sales_order_item_id\` \`sales_order_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP FOREIGN KEY \`FK_482973c0bf34ea93f7cbe922626\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP FOREIGN KEY \`FK_e6e001a08974d1ee629c79fde9f\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`receiving_status\` \`receiving_status\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`notes_to_vendor\` \`notes_to_vendor\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`ship_to\` \`ship_to\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`bill_to\` \`bill_to\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`quote_ref\` \`quote_ref\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`required_documentation\` \`required_documentation\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`sales_order_item_job_id\` \`sales_order_item_job_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`po_item_id\` \`po_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`item_id\` \`item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`quality_status\` \`quality_status\` varchar(30) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`issue_notes\` \`issue_notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`received_date\` \`received_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`received_by\` \`received_by\` varchar(120) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`partNo\` \`partNo\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`orderNo\` \`orderNo\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`date\` \`date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`supplementaryInfo\` \`supplementaryInfo\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`finalApprovalDate\` \`finalApprovalDate\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`approvedBy\` \`approvedBy\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`attachments\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`attachments\` json NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`revisionNo\` \`revisionNo\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`parts_in_stock_quantity\` \`parts_in_stock_quantity\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`scrappage\` \`scrappage\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`comm_approved_by\` \`comm_approved_by\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`rawMaterialSize\` \`rawMaterialSize\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`partsPerPiece\` \`partsPerPiece\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`operationsNotes\` \`operationsNotes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_quality_review\` CHANGE \`marketingDetails\` \`marketingDetails\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_quality_review\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_quality_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`supplyLeadTime\` \`supplyLeadTime\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`inventoryBuffer\` \`inventoryBuffer\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`budgetFits\` \`budgetFits\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`description\` \`description\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`date\` \`date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`startTime\` \`startTime\` time NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`endTime\` \`endTime\` time NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`deadline\` \`deadline\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`startDate\` \`startDate\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`endDate\` \`endDate\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`leaveType\` \`leaveType\` enum ('sickness', 'paid_leave', 'other') NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` DROP COLUMN \`guests\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` ADD \`guests\` json NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`location\` \`location\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`videoLink\` \`videoLink\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` DROP COLUMN \`attachments\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` ADD \`attachments\` json NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`assignedTo\` \`assignedTo\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`createdBy\` \`createdBy\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`isFullDay\` \`isFullDay\` tinyint(1) NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`notificationSent\` \`notificationSent\` tinyint(1) NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`isCompleted\` \`isCompleted\` tinyint(1) NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`completedAt\` \`completedAt\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`statusOverride\` \`statusOverride\` varchar(20) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` CHANGE \`type\` \`type\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` CHANGE \`icon\` \`icon\` varchar(20) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` DROP COLUMN \`meta\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` ADD \`meta\` json NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` CHANGE \`isRead\` \`isRead\` tinyint(1) NOT NULL DEFAULT '0'`); } catch (err) { }
        await queryRunner.query(`ALTER TABLE \`support_messages\` CHANGE \`emailMessageId\` \`emailMessageId\` varchar(255) NULL`);
        await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`userId\` \`userId\` int NULL`);
        await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`guestToken\` \`guestToken\` varchar(64) NULL`);
        await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`guestName\` \`guestName\` varchar(255) NULL`);
        await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`guestEmail\` \`guestEmail\` varchar(255) NULL`);
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` DROP FOREIGN KEY \`FK_849af2177daf7cf0f326f1364d0\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` DROP FOREIGN KEY \`FK_580612f37b722950df4a9154a2a\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`fileType\` \`fileType\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`uploadedBy\` \`uploadedBy\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`sales_order_item_id\` \`sales_order_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` DROP FOREIGN KEY \`FK_80edd41a841b612ea7aac6460f0\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`itemImage\` \`itemImage\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`itemSubtitle\` \`itemSubtitle\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`vendorId\` \`vendorId\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`vendorName\` \`vendorName\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`speciality\` \`speciality\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`item_type\` \`item_type\` enum ('Make Sell', 'Buy Sell', 'Buy Lot Tracked', 'Make Only', 'Buy Only') NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`item_category\` \`item_category\` enum ('Raw Material', 'Consumable Tool', 'Asset Tool') NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`revision\` \`revision\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`location\` \`location\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`default_unit_price\` \`default_unit_price\` decimal(10,2) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`description\` \`description\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`material\` \`material\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`grade\` \`grade\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`material_grade_spec\` \`material_grade_spec\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`shelf_life_days\` \`shelf_life_days\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`storage_temperature\` \`storage_temperature\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`material_notes\` \`material_notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`supplier_notes\` \`supplier_notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`shape\` \`shape\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`thickness\` \`thickness\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`length\` \`length\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`width\` \`width\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`height\` \`height\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`certifications\` \`certifications\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`maximum_stock_level\` \`maximum_stock_level\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_inventory\` CHANGE \`location_id\` \`location_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_inventory\` CHANGE \`last_transaction_date\` \`last_transaction_date\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`source_type\` \`source_type\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`source_id\` \`source_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`location_id\` \`location_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`lot_number\` \`lot_number\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`created_by\` \`created_by\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_lots\` CHANGE \`expiry_date\` \`expiry_date\` date NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_lots\` CHANGE \`location_id\` \`location_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_lots\` CHANGE \`certification_document\` \`certification_document\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_vendors\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_vendors\` CHANGE \`minimum_order_quantity\` \`minimum_order_quantity\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_vendors\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_shifts\` DROP FOREIGN KEY \`FK_55dd4897f1e69b8e54d612c3487\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_shifts\` CHANGE \`machine_id\` \`machine_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` DROP FOREIGN KEY \`FK_1b4d28570f1eccba37786a41270\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` DROP FOREIGN KEY \`FK_be528b8ad4a68c6833911987314\``); } catch (err) { }
        try { await queryRunner.query(`DROP INDEX \`IDX_7098ac57fe111349eebf16441d\` ON \`job_schedule_assignments\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`scheduled_start_time\` \`scheduled_start_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`scheduled_end_time\` \`scheduled_end_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_start_time\` \`actual_start_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_end_time\` \`actual_end_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_setup_start_time\` \`actual_setup_start_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_operation_start_time\` \`actual_operation_start_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`setup_time_minutes\` \`setup_time_minutes\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`estimated_runtime_minutes\` \`estimated_runtime_minutes\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_runtime_minutes\` \`actual_runtime_minutes\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`assigned_quantity\` \`assigned_quantity\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`sequence_order\` \`sequence_order\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`assigned_by\` \`assigned_by\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`queue_position\` \`queue_position\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`started_at\` \`started_at\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`completed_at\` \`completed_at\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`estimated_completion_time\` \`estimated_completion_time\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`job_id\` \`job_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`machine_id\` \`machine_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` DROP FOREIGN KEY \`FK_dace36b3447ae45282aa9ac0a92\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` CHANGE \`description\` \`description\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` CHANGE \`created_by\` \`created_by\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` CHANGE \`machine_id\` \`machine_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`machine_type\` \`machine_type\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`image_url\` \`image_url\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`gallery_images\` \`gallery_images\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`specifications\` \`specifications\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`characteristics\` \`characteristics\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`characteristic_images\` \`characteristic_images\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`capacity_per_hour\` \`capacity_per_hour\` decimal(10,2) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`description\` \`description\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`location\` \`location\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` CHANGE \`user_id\` \`user_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` CHANGE \`machine_id\` \`machine_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`unit_of_measure\` \`unit_of_measure\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_shelf_life_days\` \`raw_shelf_life_days\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_hazardous_flag\` \`raw_hazardous_flag\` tinyint NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_storage_temperature\` \`raw_storage_temperature\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_material_grade_spec\` \`raw_material_grade_spec\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_material_notes\` \`raw_material_notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`work_center_id\` \`work_center_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`machine_type\` \`machine_type\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`image_url\` \`image_url\` varchar(500) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`operation_templates\` CHANGE \`machine_type\` \`machine_type\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`operation_templates\` CHANGE \`created_by\` \`created_by\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_checklist\` CHANGE \`requirement\` \`requirement\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_checklist\` CHANGE \`result\` \`result\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_checklist\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`test_type\` \`test_type\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`specification\` \`specification\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`measured_value\` \`measured_value\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`unit\` \`unit\` varchar(50) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`tolerance\` \`tolerance\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`result\` \`result\` enum ('Pass', 'Fail', 'Within Tolerance', 'Out of Tolerance') NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`defect_location\` \`defect_location\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`root_cause\` \`root_cause\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`corrective_action\` \`corrective_action\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`assigned_to\` \`assigned_to\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`resolution_date\` \`resolution_date\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_86aac0f5eac7afe88680716e59a\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_f34726602f038add564a0701bc0\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_1f23670d16555f12ee4bb292a9b\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_247ad1d5948b91e5e924736b827\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_1b741f95067d2b10983d4e5a190\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_f5b96479ec0b3875970abea6a55\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_965cc78cb049f9f499d0bb5ad12\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`inspected_by_user_id\` \`inspected_by_user_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`scheduled_date\` \`scheduled_date\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`completion_date\` \`completion_date\` datetime NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_purchase_order_id\` \`related_purchase_order_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_purchase_order_item_id\` \`related_purchase_order_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_job_id\` \`related_job_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_sales_order_id\` \`related_sales_order_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_sales_order_item_id\` \`related_sales_order_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_item_id\` \`related_item_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`item_description\` \`item_description\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`batch_number\` \`batch_number\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`lot_number\` \`lot_number\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`sample_method\` \`sample_method\` varchar(100) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`overall_result\` \`overall_result\` enum ('Pass', 'Fail', 'Conditional') NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`notes\` \`notes\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`recommendations\` \`recommendations\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`corrective_actions\` \`corrective_actions\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`attachments\` \`attachments\` text NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`record_edit_history\` CHANGE \`updated_by\` \`updated_by\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`record_edit_history\` CHANGE \`updated_by_user_id\` \`updated_by_user_id\` int NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quickbooks_connections\` CHANGE \`company_name\` \`company_name\` varchar(255) NULL`); } catch (err) { }
        try { await queryRunner.query(`CREATE INDEX \`IDX_7098ac57fe111349eebf16441d\` ON \`job_schedule_assignments\` (\`machine_id\`, \`scheduled_start_time\`)`); } catch (err) { }
        try { await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_4311a3344e14cb4a52fb87b4cc\` ON \`user_machines\` (\`user_id\`, \`machine_id\`)`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` ADD CONSTRAINT \`FK_f44b6030adb3b9abd5f899c5d1e\` FOREIGN KEY (\`customerId\`) REFERENCES \`customers\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` ADD CONSTRAINT \`FK_5a690d4e030eb466f2e5b763283\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` ADD CONSTRAINT \`FK_3d9e5e192c0e714b4352c7dc2c4\` FOREIGN KEY (\`parentCommentId\`) REFERENCES \`customer_comments\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` ADD CONSTRAINT \`FK_884027863b66f5e9eabaaa956bd\` FOREIGN KEY (\`quotation_id\`) REFERENCES \`quotations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` ADD CONSTRAINT \`FK_c9e2dea84928feba1d24874c160\` FOREIGN KEY (\`quotation_id\`) REFERENCES \`quotations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` ADD CONSTRAINT \`FK_6c655818e6753ed41eb755b8bcb\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` ADD CONSTRAINT \`FK_bdab0ead28df1ee5283a111d1af\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` ADD CONSTRAINT \`FK_4c42c33a1d146ea64014acf18ea\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` ADD CONSTRAINT \`FK_1fb56bee917dfd98ada56d626de\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` ADD CONSTRAINT \`FK_643855f71468af7c801a7e063ac\` FOREIGN KEY (\`sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD CONSTRAINT \`FK_482973c0bf34ea93f7cbe922626\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD CONSTRAINT \`FK_e6e001a08974d1ee629c79fde9f\` FOREIGN KEY (\`sales_order_item_job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` ADD CONSTRAINT \`FK_849af2177daf7cf0f326f1364d0\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` ADD CONSTRAINT \`FK_580612f37b722950df4a9154a2a\` FOREIGN KEY (\`sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` ADD CONSTRAINT \`FK_80edd41a841b612ea7aac6460f0\` FOREIGN KEY (\`vendorId\`) REFERENCES \`vendors\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_shifts\` ADD CONSTRAINT \`FK_55dd4897f1e69b8e54d612c3487\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` ADD CONSTRAINT \`FK_1b4d28570f1eccba37786a41270\` FOREIGN KEY (\`job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` ADD CONSTRAINT \`FK_be528b8ad4a68c6833911987314\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` ADD CONSTRAINT \`FK_dace36b3447ae45282aa9ac0a92\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` ADD CONSTRAINT \`FK_4e51d7add7f88737fd18a59b2b4\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` ADD CONSTRAINT \`FK_389b1ce5fc1d6b0f15e7a3d41b9\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_86aac0f5eac7afe88680716e59a\` FOREIGN KEY (\`inspected_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_f34726602f038add564a0701bc0\` FOREIGN KEY (\`related_purchase_order_id\`) REFERENCES \`purchase_orders\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_1f23670d16555f12ee4bb292a9b\` FOREIGN KEY (\`related_purchase_order_item_id\`) REFERENCES \`purchase_order_items\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_247ad1d5948b91e5e924736b827\` FOREIGN KEY (\`related_job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_1b741f95067d2b10983d4e5a190\` FOREIGN KEY (\`related_sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_f5b96479ec0b3875970abea6a55\` FOREIGN KEY (\`related_sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_965cc78cb049f9f499d0bb5ad12\` FOREIGN KEY (\`related_item_id\`) REFERENCES \`items\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_965cc78cb049f9f499d0bb5ad12\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_f5b96479ec0b3875970abea6a55\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_1b741f95067d2b10983d4e5a190\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_247ad1d5948b91e5e924736b827\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_1f23670d16555f12ee4bb292a9b\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_f34726602f038add564a0701bc0\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` DROP FOREIGN KEY \`FK_86aac0f5eac7afe88680716e59a\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` DROP FOREIGN KEY \`FK_389b1ce5fc1d6b0f15e7a3d41b9\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` DROP FOREIGN KEY \`FK_4e51d7add7f88737fd18a59b2b4\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` DROP FOREIGN KEY \`FK_dace36b3447ae45282aa9ac0a92\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` DROP FOREIGN KEY \`FK_be528b8ad4a68c6833911987314\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` DROP FOREIGN KEY \`FK_1b4d28570f1eccba37786a41270\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_shifts\` DROP FOREIGN KEY \`FK_55dd4897f1e69b8e54d612c3487\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` DROP FOREIGN KEY \`FK_80edd41a841b612ea7aac6460f0\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` DROP FOREIGN KEY \`FK_580612f37b722950df4a9154a2a\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` DROP FOREIGN KEY \`FK_849af2177daf7cf0f326f1364d0\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP FOREIGN KEY \`FK_e6e001a08974d1ee629c79fde9f\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` DROP FOREIGN KEY \`FK_482973c0bf34ea93f7cbe922626\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` DROP FOREIGN KEY \`FK_643855f71468af7c801a7e063ac\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` DROP FOREIGN KEY \`FK_1fb56bee917dfd98ada56d626de\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` DROP FOREIGN KEY \`FK_4c42c33a1d146ea64014acf18ea\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` DROP FOREIGN KEY \`FK_bdab0ead28df1ee5283a111d1af\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` DROP FOREIGN KEY \`FK_6c655818e6753ed41eb755b8bcb\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` DROP FOREIGN KEY \`FK_c9e2dea84928feba1d24874c160\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` DROP FOREIGN KEY \`FK_884027863b66f5e9eabaaa956bd\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` DROP FOREIGN KEY \`FK_3d9e5e192c0e714b4352c7dc2c4\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` DROP FOREIGN KEY \`FK_5a690d4e030eb466f2e5b763283\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` DROP FOREIGN KEY \`FK_f44b6030adb3b9abd5f899c5d1e\``); } catch (err) { }
        try { await queryRunner.query(`DROP INDEX \`IDX_4311a3344e14cb4a52fb87b4cc\` ON \`user_machines\``); } catch (err) { }
        try { await queryRunner.query(`DROP INDEX \`IDX_7098ac57fe111349eebf16441d\` ON \`job_schedule_assignments\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quickbooks_connections\` CHANGE \`company_name\` \`company_name\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`record_edit_history\` CHANGE \`updated_by_user_id\` \`updated_by_user_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`record_edit_history\` CHANGE \`updated_by\` \`updated_by\` varchar(255) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`attachments\` \`attachments\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`corrective_actions\` \`corrective_actions\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`recommendations\` \`recommendations\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`notes\` \`notes\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`overall_result\` \`overall_result\` enum COLLATE "utf8mb4_unicode_ci" ('Pass', 'Fail', 'Conditional') NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`sample_method\` \`sample_method\` varchar(100) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`lot_number\` \`lot_number\` varchar(100) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`batch_number\` \`batch_number\` varchar(100) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`item_description\` \`item_description\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_item_id\` \`related_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_sales_order_item_id\` \`related_sales_order_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_sales_order_id\` \`related_sales_order_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_job_id\` \`related_job_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_purchase_order_item_id\` \`related_purchase_order_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`related_purchase_order_id\` \`related_purchase_order_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`completion_date\` \`completion_date\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`scheduled_date\` \`scheduled_date\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` CHANGE \`inspected_by_user_id\` \`inspected_by_user_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_965cc78cb049f9f499d0bb5ad12\` FOREIGN KEY (\`related_item_id\`) REFERENCES \`items\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_f5b96479ec0b3875970abea6a55\` FOREIGN KEY (\`related_sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_1b741f95067d2b10983d4e5a190\` FOREIGN KEY (\`related_sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_247ad1d5948b91e5e924736b827\` FOREIGN KEY (\`related_job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_1f23670d16555f12ee4bb292a9b\` FOREIGN KEY (\`related_purchase_order_item_id\`) REFERENCES \`purchase_order_items\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_f34726602f038add564a0701bc0\` FOREIGN KEY (\`related_purchase_order_id\`) REFERENCES \`purchase_orders\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspections\` ADD CONSTRAINT \`FK_86aac0f5eac7afe88680716e59a\` FOREIGN KEY (\`inspected_by_user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`resolution_date\` \`resolution_date\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`assigned_to\` \`assigned_to\` varchar(255) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`corrective_action\` \`corrective_action\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`root_cause\` \`root_cause\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_non_conformances\` CHANGE \`defect_location\` \`defect_location\` varchar(255) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`notes\` \`notes\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`result\` \`result\` enum COLLATE "utf8mb4_unicode_ci" ('Pass', 'Fail', 'Within Tolerance', 'Out of Tolerance') NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`tolerance\` \`tolerance\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`unit\` \`unit\` varchar(50) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`measured_value\` \`measured_value\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`specification\` \`specification\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_tests\` CHANGE \`test_type\` \`test_type\` varchar(100) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_checklist\` CHANGE \`notes\` \`notes\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_checklist\` CHANGE \`result\` \`result\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quality_inspection_checklist\` CHANGE \`requirement\` \`requirement\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`operation_templates\` CHANGE \`created_by\` \`created_by\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`operation_templates\` CHANGE \`machine_type\` \`machine_type\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`image_url\` \`image_url\` varchar(500) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`machine_type\` \`machine_type\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`routing\` CHANGE \`work_center_id\` \`work_center_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_material_notes\` \`raw_material_notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_material_grade_spec\` \`raw_material_grade_spec\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_storage_temperature\` \`raw_storage_temperature\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_hazardous_flag\` \`raw_hazardous_flag\` tinyint NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`raw_shelf_life_days\` \`raw_shelf_life_days\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`bom\` CHANGE \`unit_of_measure\` \`unit_of_measure\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` CHANGE \`machine_id\` \`machine_id\` int NOT NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` CHANGE \`user_id\` \`user_id\` int NOT NULL`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`location\` \`location\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`description\` \`description\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`capacity_per_hour\` \`capacity_per_hour\` decimal(10,2) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`characteristic_images\` \`characteristic_images\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`characteristics\` \`characteristics\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`specifications\` \`specifications\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`gallery_images\` \`gallery_images\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`image_url\` \`image_url\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machines\` CHANGE \`machine_type\` \`machine_type\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` CHANGE \`machine_id\` \`machine_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` CHANGE \`created_by\` \`created_by\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` CHANGE \`description\` \`description\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_maintenance\` ADD CONSTRAINT \`FK_dace36b3447ae45282aa9ac0a92\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`machine_id\` \`machine_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`job_id\` \`job_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`estimated_completion_time\` \`estimated_completion_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`completed_at\` \`completed_at\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`started_at\` \`started_at\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`queue_position\` \`queue_position\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`assigned_by\` \`assigned_by\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`sequence_order\` \`sequence_order\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`assigned_quantity\` \`assigned_quantity\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_runtime_minutes\` \`actual_runtime_minutes\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`estimated_runtime_minutes\` \`estimated_runtime_minutes\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`setup_time_minutes\` \`setup_time_minutes\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_operation_start_time\` \`actual_operation_start_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_setup_start_time\` \`actual_setup_start_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_end_time\` \`actual_end_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`actual_start_time\` \`actual_start_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`scheduled_end_time\` \`scheduled_end_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` CHANGE \`scheduled_start_time\` \`scheduled_start_time\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`CREATE INDEX \`IDX_7098ac57fe111349eebf16441d\` ON \`job_schedule_assignments\` (\`machine_id\`, \`scheduled_start_time\`)`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` ADD CONSTRAINT \`FK_be528b8ad4a68c6833911987314\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`job_schedule_assignments\` ADD CONSTRAINT \`FK_1b4d28570f1eccba37786a41270\` FOREIGN KEY (\`job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_shifts\` CHANGE \`machine_id\` \`machine_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`machine_shifts\` ADD CONSTRAINT \`FK_55dd4897f1e69b8e54d612c3487\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        await queryRunner.query(`ALTER TABLE \`item_vendors\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`);
        await queryRunner.query(`ALTER TABLE \`item_vendors\` CHANGE \`minimum_order_quantity\` \`minimum_order_quantity\` int NULL DEFAULT 'NULL'`);
        await queryRunner.query(`ALTER TABLE \`item_vendors\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL DEFAULT 'NULL'`);
        await queryRunner.query(`ALTER TABLE \`item_lots\` CHANGE \`certification_document\` \`certification_document\` text NULL DEFAULT 'NULL'`);
        await queryRunner.query(`ALTER TABLE \`item_lots\` CHANGE \`location_id\` \`location_id\` int NULL DEFAULT 'NULL'`);
        await queryRunner.query(`ALTER TABLE \`item_lots\` CHANGE \`expiry_date\` \`expiry_date\` date NULL DEFAULT 'NULL'`);
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`created_by\` \`created_by\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`lot_number\` \`lot_number\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`location_id\` \`location_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`source_id\` \`source_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_transactions\` CHANGE \`source_type\` \`source_type\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_inventory\` CHANGE \`last_transaction_date\` \`last_transaction_date\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`item_inventory\` CHANGE \`location_id\` \`location_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`maximum_stock_level\` \`maximum_stock_level\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`certifications\` \`certifications\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`height\` \`height\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`width\` \`width\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`length\` \`length\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`thickness\` \`thickness\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`shape\` \`shape\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`supplier_notes\` \`supplier_notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`material_notes\` \`material_notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`storage_temperature\` \`storage_temperature\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`shelf_life_days\` \`shelf_life_days\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`material_grade_spec\` \`material_grade_spec\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`grade\` \`grade\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`material\` \`material\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`description\` \`description\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`default_unit_price\` \`default_unit_price\` decimal(10,2) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`location\` \`location\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`revision\` \`revision\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`item_category\` \`item_category\` enum ('Raw Material', 'Consumable Tool', 'Asset Tool') NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`item_type\` \`item_type\` enum ('Make Sell', 'Buy Sell', 'Buy Lot Tracked', 'Make Only', 'Buy Only') NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`speciality\` \`speciality\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`vendorName\` \`vendorName\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`vendorId\` \`vendorId\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`itemSubtitle\` \`itemSubtitle\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` CHANGE \`itemImage\` \`itemImage\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`items\` ADD CONSTRAINT \`FK_80edd41a841b612ea7aac6460f0\` FOREIGN KEY (\`vendorId\`) REFERENCES \`vendors\`(\`id\`) ON DELETE SET NULL ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`sales_order_item_id\` \`sales_order_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`uploadedBy\` \`uploadedBy\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` CHANGE \`fileType\` \`fileType\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` ADD CONSTRAINT \`FK_580612f37b722950df4a9154a2a\` FOREIGN KEY (\`sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_attachments\` ADD CONSTRAINT \`FK_849af2177daf7cf0f326f1364d0\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`guestEmail\` \`guestEmail\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`guestName\` \`guestName\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`guestToken\` \`guestToken\` varchar(64) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`support_conversations\` CHANGE \`userId\` \`userId\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`support_messages\` CHANGE \`emailMessageId\` \`emailMessageId\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` CHANGE \`isRead\` \`isRead\` tinyint NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` DROP COLUMN \`meta\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` ADD \`meta\` longtext COLLATE "utf8mb4_bin" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` CHANGE \`icon\` \`icon\` varchar(20) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`notifications\` CHANGE \`type\` \`type\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`statusOverride\` \`statusOverride\` varchar(20) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`completedAt\` \`completedAt\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`isCompleted\` \`isCompleted\` tinyint NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`notificationSent\` \`notificationSent\` tinyint NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`isFullDay\` \`isFullDay\` tinyint NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`createdBy\` \`createdBy\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`assignedTo\` \`assignedTo\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` DROP COLUMN \`attachments\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` ADD \`attachments\` longtext COLLATE "utf8mb4_bin" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`videoLink\` \`videoLink\` varchar(255) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`location\` \`location\` varchar(255) COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` DROP COLUMN \`guests\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` ADD \`guests\` longtext COLLATE "utf8mb4_bin" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`leaveType\` \`leaveType\` enum COLLATE "utf8mb4_unicode_ci" ('sickness', 'paid_leave', 'other') NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`endDate\` \`endDate\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`startDate\` \`startDate\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`deadline\` \`deadline\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`endTime\` \`endTime\` time NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`startTime\` \`startTime\` time NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`date\` \`date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`calendar_events\` CHANGE \`description\` \`description\` text COLLATE "utf8mb4_unicode_ci" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`budgetFits\` \`budgetFits\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`inventoryBuffer\` \`inventoryBuffer\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_supply_chain_review\` CHANGE \`supplyLeadTime\` \`supplyLeadTime\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_quality_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_quality_review\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_quality_review\` CHANGE \`marketingDetails\` \`marketingDetails\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`operationsNotes\` \`operationsNotes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`partsPerPiece\` \`partsPerPiece\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` CHANGE \`rawMaterialSize\` \`rawMaterialSize\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`comm_approved_by\` \`comm_approved_by\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`reviewedBy\` \`reviewedBy\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`scrappage\` \`scrappage\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`parts_in_stock_quantity\` \`parts_in_stock_quantity\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_commercial_review\` CHANGE \`revisionNo\` \`revisionNo\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` DROP COLUMN \`attachments\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` ADD \`attachments\` longtext COLLATE "utf8mb4_bin" NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`approvedBy\` \`approvedBy\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`finalApprovalDate\` \`finalApprovalDate\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`supplementaryInfo\` \`supplementaryInfo\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`date\` \`date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`orderNo\` \`orderNo\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contracts\` CHANGE \`partNo\` \`partNo\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`received_by\` \`received_by\` varchar(120) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipts\` CHANGE \`received_date\` \`received_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`issue_notes\` \`issue_notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`quality_status\` \`quality_status\` varchar(30) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`item_id\` \`item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`goods_receipt_items\` CHANGE \`po_item_id\` \`po_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`sales_order_item_job_id\` \`sales_order_item_job_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`required_documentation\` \`required_documentation\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`quote_ref\` \`quote_ref\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`bill_to\` \`bill_to\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`ship_to\` \`ship_to\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`notes_to_vendor\` \`notes_to_vendor\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` CHANGE \`receiving_status\` \`receiving_status\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD CONSTRAINT \`FK_e6e001a08974d1ee629c79fde9f\` FOREIGN KEY (\`sales_order_item_job_id\`) REFERENCES \`sales_order_item_jobs\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_orders\` ADD CONSTRAINT \`FK_482973c0bf34ea93f7cbe922626\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`sales_order_item_id\` \`sales_order_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`latest_completion_date\` \`latest_completion_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`earliest_start_date\` \`earliest_start_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`required_machine_type\` \`required_machine_type\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`estimated_runtime_minutes\` \`estimated_runtime_minutes\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`estimated_setup_time_minutes\` \`estimated_setup_time_minutes\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`allocation_date\` \`allocation_date\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`job_notes\` \`job_notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`due_date\` \`due_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` CHANGE \`priority\` \`priority\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_item_jobs\` ADD CONSTRAINT \`FK_643855f71468af7c801a7e063ac\` FOREIGN KEY (\`sales_order_item_id\`) REFERENCES \`sales_order_items\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_id\` \`customer_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`sales_person\` \`sales_person\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_tier\` \`customer_tier\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`currency_code\` \`currency_code\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`shipped_status\` \`shipped_status\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`payment_status\` \`payment_status\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`priority\` \`priority\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`status\` \`status\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_notes\` \`customer_notes\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_po\` \`customer_po\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`payment_terms\` \`payment_terms\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`shipping_method\` \`shipping_method\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_address\` \`customer_address\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_email\` \`customer_email\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_phone\` \`customer_phone\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` CHANGE \`customer_name\` \`customer_name\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_orders\` ADD CONSTRAINT \`FK_1fb56bee917dfd98ada56d626de\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` CHANGE \`attachment_path\` \`attachment_path\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_comments\` ADD CONSTRAINT \`FK_4c42c33a1d146ea64014acf18ea\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`sales_order_id\` \`sales_order_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`item_id\` \`item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`estimated_moderate_priority_date\` \`estimated_moderate_priority_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`estimated_low_priority_date\` \`estimated_low_priority_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`delivery_due_date\` \`delivery_due_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`ship_by_date\` \`ship_by_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`production_due_date\` \`production_due_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`ordered_date\` \`ordered_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` CHANGE \`item_subtitle\` \`item_subtitle\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`sales_order_items\` ADD CONSTRAINT \`FK_bdab0ead28df1ee5283a111d1af\` FOREIGN KEY (\`sales_order_id\`) REFERENCES \`sales_orders\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`po_attachments\` CHANGE \`file_size\` \`file_size\` varchar(50) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_comments\` CHANGE \`attachment_path\` \`attachment_path\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`item_id\` \`item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`parent_item_id\` \`parent_item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`calendar_event_id\` \`calendar_event_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`add_to_calendar\` \`add_to_calendar\` tinyint NOT NULL DEFAULT '0'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`expected_receive_date\` \`expected_receive_date\` date NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`item_notes\` \`item_notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`purchase_order_items\` CHANGE \`accounting_code\` \`accounting_code\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`lead_time_days\` \`lead_time_days\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`speciality\` \`speciality\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`paymentTerms\` \`paymentTerms\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`billingAddress\` \`billingAddress\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`shippingAddress\` \`shippingAddress\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`address\` \`address\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`shippingMethod\` \`shippingMethod\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`emailAddress\` \`emailAddress\` varchar(150) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`vendors\` CHANGE \`pointOfContact\` \`pointOfContact\` varchar(150) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`total_amount\` \`total_amount\` decimal(10,2) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`tax_amount\` \`tax_amount\` decimal(10,2) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`subtotal\` \`subtotal\` decimal(10,2) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`high_priority_date\` \`high_priority_date\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`moderate_priority_date\` \`moderate_priority_date\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`low_priority_date\` \`low_priority_date\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`quoted_date\` \`quoted_date\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`expiration_date\` \`expiration_date\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`last_modified_by\` \`last_modified_by\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`sales_person\` \`sales_person\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_tier\` \`customer_tier\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`currency_code\` \`currency_code\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`priority\` \`priority\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`status\` \`status\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_po\` \`customer_po\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_notes\` \`customer_notes\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`payment_terms\` \`payment_terms\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`shipping_method\` \`shipping_method\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_address\` \`customer_address\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_email\` \`customer_email\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_phone\` \`customer_phone\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_name\` \`customer_name\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` CHANGE \`customer_id\` \`customer_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotations\` ADD CONSTRAINT \`FK_6c655818e6753ed41eb755b8bcb\` FOREIGN KEY (\`customer_id\`) REFERENCES \`customers\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`quotation_id\` \`quotation_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`item_id\` \`item_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`total\` \`total\` decimal(10,2) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` CHANGE \`item_subtitle\` \`item_subtitle\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_items\` ADD CONSTRAINT \`FK_c9e2dea84928feba1d24874c160\` FOREIGN KEY (\`quotation_id\`) REFERENCES \`quotations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` CHANGE \`quotation_id\` \`quotation_id\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` CHANGE \`attachment_path\` \`attachment_path\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`quotation_comments\` ADD CONSTRAINT \`FK_884027863b66f5e9eabaaa956bd\` FOREIGN KEY (\`quotation_id\`) REFERENCES \`quotations\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`attachments\` \`attachments\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`points_of_contact\` \`points_of_contact\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`notes\` \`notes\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`paymentTerms\` \`paymentTerms\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`shippingAddress\` \`shippingAddress\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`billingAddress\` \`billingAddress\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`address\` \`address\` text NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`shippingMethod\` \`shippingMethod\` varchar(100) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customers\` CHANGE \`emailAddress\` \`emailAddress\` varchar(150) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` CHANGE \`parentCommentId\` \`parentCommentId\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` CHANGE \`userId\` \`userId\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` CHANGE \`customerId\` \`customerId\` int NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` ADD CONSTRAINT \`FK_3d9e5e192c0e714b4352c7dc2c4\` FOREIGN KEY (\`parentCommentId\`) REFERENCES \`customer_comments\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` ADD CONSTRAINT \`FK_5a690d4e030eb466f2e5b763283\` FOREIGN KEY (\`userId\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`customer_comments\` ADD CONSTRAINT \`FK_f44b6030adb3b9abd5f899c5d1e\` FOREIGN KEY (\`customerId\`) REFERENCES \`customers\`(\`id\`) ON DELETE CASCADE ON UPDATE NO ACTION`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`pin_hash\` \`pin_hash\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`last_seen_at\` \`last_seen_at\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`resetTokenExpiresAt\` \`resetTokenExpiresAt\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`resetToken\` \`resetToken\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`blocked_at\` \`blocked_at\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`rejected_at\` \`rejected_at\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`approved_at\` \`approved_at\` datetime NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`approval_token\` \`approval_token\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`profileImage\` \`profileImage\` longtext NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`designation\` \`designation\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`country\` \`country\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`gender\` \`gender\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`users\` CHANGE \`phone\` \`phone\` varchar(255) NULL DEFAULT 'NULL'`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`deliveryTimescaleDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`subConDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`specialToolingDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`testingDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`coatingType\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`capacityDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`customerReqDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`programmeDetails\``); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`contract_production_review\` DROP COLUMN \`routingDetails\``); } catch (err) { }
        try { await queryRunner.query(`CREATE UNIQUE INDEX \`IDX_user_machines_user_machine\` ON \`user_machines\` (\`user_id\`, \`machine_id\`)`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` ADD CONSTRAINT \`FK_user_machines_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE ON UPDATE RESTRICT`); } catch (err) { }
        try { await queryRunner.query(`ALTER TABLE \`user_machines\` ADD CONSTRAINT \`FK_user_machines_machine\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE ON UPDATE RESTRICT`); } catch (err) { }
    }

}
