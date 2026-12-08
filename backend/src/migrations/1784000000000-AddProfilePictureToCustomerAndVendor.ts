import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddProfilePictureToCustomerAndVendor1784000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const customers = await queryRunner.getTable("customers");
    if (customers && !customers.findColumnByName("profilePicture")) {
      await queryRunner.addColumn(
        "customers",
        new TableColumn({ name: "profilePicture", type: "text", isNullable: true })
      );
    }

    const vendors = await queryRunner.getTable("vendors");
    if (vendors && !vendors.findColumnByName("profilePicture")) {
      await queryRunner.addColumn(
        "vendors",
        new TableColumn({ name: "profilePicture", type: "text", isNullable: true })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const customers = await queryRunner.getTable("customers");
    if (customers?.findColumnByName("profilePicture")) {
      await queryRunner.dropColumn("customers", "profilePicture");
    }

    const vendors = await queryRunner.getTable("vendors");
    if (vendors?.findColumnByName("profilePicture")) {
      await queryRunner.dropColumn("vendors", "profilePicture");
    }
  }
}
