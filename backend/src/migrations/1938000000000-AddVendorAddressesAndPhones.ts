import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

/**
 * Adds multi-address and multi-phone JSON columns to `vendors`
 * so the Vendor Profile screen can store multiple billing/shipping addresses
 * (with Primary Billing / Primary Shipping flags) and Primary/Secondary phone numbers,
 * while syncing the primary selections to `billingAddress`, `shippingAddress`, and `phoneNo`.
 */
export class AddVendorAddressesAndPhones1938000000000 implements MigrationInterface {
  name = "AddVendorAddressesAndPhones1938000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("vendors");
    if (!table) return;

    if (!table.findColumnByName("saved_addresses")) {
      await queryRunner.addColumn(
        "vendors",
        new TableColumn({
          name: "saved_addresses",
          type: "text",
          isNullable: true,
        })
      );
    }

    if (!table.findColumnByName("phone_numbers")) {
      await queryRunner.addColumn(
        "vendors",
        new TableColumn({
          name: "phone_numbers",
          type: "text",
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable("vendors");
    if (!table) return;

    if (table.findColumnByName("phone_numbers")) {
      await queryRunner.dropColumn("vendors", "phone_numbers");
    }
    if (table.findColumnByName("saved_addresses")) {
      await queryRunner.dropColumn("vendors", "saved_addresses");
    }
  }
}
