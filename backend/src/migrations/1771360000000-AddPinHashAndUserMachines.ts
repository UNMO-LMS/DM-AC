import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPinHashAndUserMachines1771360000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 80)}... (${err.code || err})`);
      }
    };

    // Add pin_hash to users
    const usersTable = await queryRunner.getTable("users");
    const pinHashColumn = usersTable?.findColumnByName("pin_hash");
    if (!pinHashColumn) {
      await safeQuery(`
        ALTER TABLE \`users\` ADD \`pin_hash\` varchar(255) NULL
      `);
    }

    // Create user_machines table
    await safeQuery(`
      CREATE TABLE IF NOT EXISTS \`user_machines\` (
        \`id\` int NOT NULL AUTO_INCREMENT,
        \`user_id\` int NOT NULL,
        \`machine_id\` int NOT NULL,
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`IDX_user_machines_user_machine\` (\`user_id\`, \`machine_id\`),
        CONSTRAINT \`FK_user_machines_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
        CONSTRAINT \`FK_user_machines_machine\` FOREIGN KEY (\`machine_id\`) REFERENCES \`machines\`(\`id\`) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const safeQuery = async (query: string) => {
      try {
        await queryRunner.query(query);
      } catch (err: any) {
        console.log(`SKIPPED: ${query.substring(0, 80)}... (${err.code || err})`);
      }
    };
    await safeQuery("DROP TABLE IF EXISTS `user_machines`");
    await safeQuery("ALTER TABLE `users` DROP COLUMN `pin_hash`");
  }
}
