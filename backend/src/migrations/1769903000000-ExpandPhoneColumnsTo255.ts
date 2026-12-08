import { MigrationInterface, QueryRunner } from "typeorm";

export class ExpandPhoneColumnsTo2551769903000000 implements MigrationInterface {
  name = "ExpandPhoneColumnsTo2551769903000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
        console.log(`SUCCESS: ${query.substring(0, 60)}...`);
      } catch (err: any) {
        console.log(`SKIPPED (Error: ${err.code || err}): ${query.substring(0, 60)}...`);
      }
    };

    await safeQuery("ALTER TABLE `customers` CHANGE `phoneNo` `phoneNo` varchar(255) NOT NULL");
    await safeQuery("ALTER TABLE `vendors` CHANGE `phoneNo` `phoneNo` varchar(255) NOT NULL");
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch {
        // noop
      }
    };

    await safeQuery("ALTER TABLE `vendors` CHANGE `phoneNo` `phoneNo` varchar(50) NOT NULL");
    await safeQuery("ALTER TABLE `customers` CHANGE `phoneNo` `phoneNo` varchar(50) NOT NULL");
  }
}
