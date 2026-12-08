import { AppDataSource } from "../config/data-source";

async function run() {
    try {
        await AppDataSource.initialize();
        console.log("Database connected.");

        await AppDataSource.query(`
      CREATE TABLE IF NOT EXISTS \`record_edit_history\` (
        \`id\` INT AUTO_INCREMENT PRIMARY KEY,
        \`record_type\` VARCHAR(50) NOT NULL,
        \`record_id\` INT NOT NULL,
        \`action\` VARCHAR(20) NOT NULL,
        \`updated_by\` VARCHAR(255) NULL,
        \`updated_by_user_id\` INT NULL,
        \`updated_at\` DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

        console.log("Table record_edit_history created successfully.");
    } catch (error) {
        console.error("Error creating table:", error);
    } finally {
        await AppDataSource.destroy();
    }
}

run();
